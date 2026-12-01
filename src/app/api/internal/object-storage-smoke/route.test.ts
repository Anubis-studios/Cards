import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/github-actions-auth", () => ({
  isTrustedGitHubActionsRequest: vi.fn(),
}));
vi.mock("@/lib/storage", () => ({
  getStorage: vi.fn(),
}));

import { POST } from "./route";
import { isTrustedGitHubActionsRequest } from "@/lib/github-actions-auth";
import { getStorage } from "@/lib/storage";

const trusted = vi.mocked(isTrustedGitHubActionsRequest);
const storage = vi.mocked(getStorage);
const send = vi.fn();

vi.mock("@aws-sdk/client-s3", () => ({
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

function request() {
  return new Request("https://cards-marketplace-staging.onrender.com/api/internal/object-storage-smoke", { method: "POST" });
}

describe("internal object storage smoke test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    trusted.mockResolvedValue(true);
    send.mockReset();
    send.mockImplementation(async (command: { constructor: { name: string }; input: Record<string, unknown> }) => {
      if (command.constructor.name === "GetObjectCommand") {
        const put = send.mock.calls.find(([call]) => call.constructor.name === "PutObjectCommand")?.[0] as { input: { Body: string } } | undefined;
        return { Body: { transformToString: async () => put?.input.Body } };
      }
      return {};
    });
    storage.mockReturnValue({ client: { send }, bucket: "cards-marketplace-images" } as never);
  });

  it("requires a trusted GitHub Actions OIDC request", async () => {
    trusted.mockResolvedValue(false);
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(storage).not.toHaveBeenCalled();
  });

  it("writes, reads back, and deletes a temporary object", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, operations: ["put", "get", "delete"] });
    expect(send).toHaveBeenCalledTimes(3);
    const [put, get, del] = send.mock.calls.map(([command]) => command as { input: Record<string, unknown> });
    expect(put.constructor.name).toBe("PutObjectCommand");
    expect(get.constructor.name).toBe("GetObjectCommand");
    expect(del.constructor.name).toBe("DeleteObjectCommand");
    expect(put.input.Bucket).toBe("cards-marketplace-images");
    expect(put.input.Key).toMatch(/^internal-smoke\/[0-9a-f-]{36}\.txt$/);
    expect(get.input.Key).toBe(put.input.Key);
    expect(del.input.Key).toBe(put.input.Key);
  });

  it("removes the temporary object when read-after-write verification fails", async () => {
    send.mockImplementation(async (command: { constructor: { name: string } }) => {
      if (command.constructor.name === "GetObjectCommand") return { Body: { transformToString: async () => "wrong-content" } };
      return {};
    });
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(send).toHaveBeenCalledTimes(3);
    expect((send.mock.calls[2][0] as { constructor: { name: string } }).constructor.name).toBe("DeleteObjectCommand");
  });

  it("returns a configuration error without attempting storage operations", async () => {
    storage.mockImplementation(() => { throw new Error("missing"); });
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });
});
