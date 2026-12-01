import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/github-actions-auth", () => ({
  isTrustedGitHubActionsRequest: vi.fn(),
}));
vi.mock("@/lib/storage", () => ({
  getStorage: vi.fn(),
}));
vi.mock("@aws-sdk/client-s3", () => ({
  PutBucketCorsCommand: class PutBucketCorsCommand {
    constructor(public input: Record<string, unknown>) {}
  },
  PutObjectCommand: class PutObjectCommand {
    constructor(public input: Record<string, unknown>) {}
  },
  GetObjectCommand: class GetObjectCommand {
    constructor(public input: Record<string, unknown>) {}
  },
  DeleteObjectCommand: class DeleteObjectCommand {
    constructor(public input: Record<string, unknown>) {}
  },
}));
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: vi.fn(async () => "https://storage.example.test/signed-upload"),
}));

import { POST } from "./route";
import { isTrustedGitHubActionsRequest } from "@/lib/github-actions-auth";
import { getStorage } from "@/lib/storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const trusted = vi.mocked(isTrustedGitHubActionsRequest);
const storage = vi.mocked(getStorage);
const sign = vi.mocked(getSignedUrl);
const send = vi.fn();
const originalAppUrl = process.env.APP_URL;
let uploadedPayload: string | undefined;

function request() {
  return new Request("https://cards-marketplace-staging.onrender.com/api/internal/object-storage-smoke", { method: "POST" });
}

describe("internal object storage smoke test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uploadedPayload = undefined;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "OPTIONS") {
        return new Response(null, { status: 200, headers: {
          "access-control-allow-origin": "https://cards-marketplace-staging.onrender.com",
          "access-control-allow-methods": "PUT, GET, HEAD",
        } });
      }
      if (init?.method === "PUT") {
        uploadedPayload = String(init.body);
        return new Response(null, { status: 200 });
      }
      return new Response(uploadedPayload ?? "", { status: 200, headers: {
        "access-control-allow-origin": "https://cards-marketplace-staging.onrender.com",
      } });
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.APP_URL = "https://cards-marketplace-staging.onrender.com";
    trusted.mockResolvedValue(true);
    send.mockReset();
    send.mockImplementation(async (command: { constructor: { name: string }; input: Record<string, unknown> }) => {
      if (command.constructor.name === "GetObjectCommand") {
        return { Body: { transformToString: async () => uploadedPayload } };
      }
      return {};
    });
    storage.mockReturnValue({
      client: { send },
      bucket: "cards-marketplace-images",
      publicBase: "https://branch.storage.c-10.eu-central-1.aws.neon.tech/cards-marketplace-images",
    } as never);
    sign.mockResolvedValue("https://storage.example.test/signed-upload" as never);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = originalAppUrl;
  });

  it("requires a trusted GitHub Actions OIDC request", async () => {
    trusted.mockResolvedValue(false);
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(storage).not.toHaveBeenCalled();
  });

  it("configures CORS, tests preflight, presigned PUT, authenticated and public GET, then deletes", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      operations: ["configure-cors", "preflight", "presigned-put", "authenticated-get", "public-get", "delete"],
    });

    const commandNames = send.mock.calls.map(([command]) => (command as { constructor: { name: string } }).constructor.name);
    expect(commandNames).toEqual(["PutBucketCorsCommand", "GetObjectCommand", "DeleteObjectCommand"]);
    const cors = send.mock.calls[0][0] as { input: { CORSConfiguration: { CORSRules: Array<{ AllowedOrigins: string[]; AllowedMethods: string[] }> } } };
    expect(cors.input.CORSConfiguration.CORSRules[0].AllowedOrigins).toEqual(["https://cards-marketplace-staging.onrender.com"]);
    expect(cors.input.CORSConfiguration.CORSRules[0].AllowedMethods).toEqual(["PUT", "GET", "HEAD"]);

    expect(sign).toHaveBeenCalledOnce();
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls).toHaveLength(3);
    expect(calls[0][1]?.method).toBe("OPTIONS");
    expect(String(calls[1][0])).toBe("https://storage.example.test/signed-upload");
    expect(calls[1][1]).toMatchObject({ method: "PUT", headers: { "Content-Type": "text/plain", Origin: "https://cards-marketplace-staging.onrender.com" } });
    expect(String(calls[2][0])).toContain("/cards-marketplace-images/internal-smoke/");
  });

  it("deletes the temporary object when public read verification fails", async () => {
    vi.mocked(fetch).mockImplementation(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "OPTIONS") return new Response(null, { status: 200, headers: {
        "access-control-allow-origin": "https://cards-marketplace-staging.onrender.com",
        "access-control-allow-methods": "PUT, GET, HEAD",
      } });
      if (init?.method === "PUT") {
        uploadedPayload = String(init.body);
        return new Response(null, { status: 200 });
      }
      return new Response("wrong-content", { status: 200, headers: {
        "access-control-allow-origin": "https://cards-marketplace-staging.onrender.com",
      } });
    });
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect((send.mock.calls.at(-1)?.[0] as { constructor: { name: string } }).constructor.name).toBe("DeleteObjectCommand");
  });

  it("fails closed when APP_URL is missing or insecure", async () => {
    process.env.APP_URL = "http://localhost:3000";
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it("returns a configuration error without attempting storage operations", async () => {
    storage.mockImplementation(() => { throw new Error("missing"); });
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });
});
