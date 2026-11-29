import { beforeEach, describe, expect, it, vi } from "vitest";

const { createRemoteJWKSet, jwtVerify } = vi.hoisted(() => ({
  createRemoteJWKSet: vi.fn(() => ({ jwks: true })),
  jwtVerify: vi.fn(),
}));

vi.mock("jose", () => ({ createRemoteJWKSet, jwtVerify }));

import { isTrustedGitHubActionsRequest } from "./github-actions-auth";

function request(token = "signed-github-token") {
  return new Request("https://cards-marketplace-staging.onrender.com/api/internal/dispatch-email-outbox", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

const trustedClaims = {
  repository: "Anubis-studios/Cards",
  ref: "refs/heads/main",
  workflow_ref: "Anubis-studios/Cards/.github/workflows/dispatch-email-outbox.yml@refs/heads/main",
};

describe("GitHub Actions OIDC worker authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    jwtVerify.mockResolvedValue({ payload: trustedClaims });
  });

  it("accepts a correctly signed token from the scheduled main-branch workflow", async () => {
    expect(await isTrustedGitHubActionsRequest(request())).toBe(true);
    expect(jwtVerify).toHaveBeenCalledWith("signed-github-token", expect.anything(), {
      issuer: "https://token.actions.githubusercontent.com",
      audience: "cards-marketplace-staging",
    });
  });

  it("rejects tokens from other repositories", async () => {
    jwtVerify.mockResolvedValue({ payload: { ...trustedClaims, repository: "attacker/repo" } });
    expect(await isTrustedGitHubActionsRequest(request())).toBe(false);
  });

  it("accepts the dedicated Stripe recovery workflow on main", async () => {
    jwtVerify.mockResolvedValue({ payload: { ...trustedClaims, workflow_ref: "Anubis-studios/Cards/.github/workflows/stripe-transfer-recovery.yml@refs/heads/main" } });
    expect(await isTrustedGitHubActionsRequest(request())).toBe(true);
  });

  it("rejects tokens from non-main refs or unapproved workflows", async () => {
    jwtVerify.mockResolvedValue({ payload: { ...trustedClaims, ref: "refs/heads/feature" } });
    expect(await isTrustedGitHubActionsRequest(request())).toBe(false);
    jwtVerify.mockResolvedValue({ payload: { ...trustedClaims, workflow_ref: "Anubis-studios/Cards/.github/workflows/other.yml@refs/heads/main" } });
    expect(await isTrustedGitHubActionsRequest(request())).toBe(false);
  });

  it("rejects missing or invalid bearer tokens", async () => {
    expect(await isTrustedGitHubActionsRequest(request(""))).toBe(false);
    jwtVerify.mockRejectedValue(new Error("invalid signature"));
    expect(await isTrustedGitHubActionsRequest(request())).toBe(false);
  });
});
