import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://token.actions.githubusercontent.com";
const audience = "cards-marketplace-staging";
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks`));

export async function isTrustedGitHubActionsRequest(request: Request): Promise<boolean> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!token) return false;

  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience });
    const trustedWorkflows = new Set([
      "Anubis-studios/Cards/.github/workflows/dispatch-email-outbox.yml@refs/heads/main",
      "Anubis-studios/Cards/.github/workflows/stripe-transfer-recovery.yml@refs/heads/main",
      "Anubis-studios/Cards/.github/workflows/object-storage-smoke.yml@refs/heads/main",
      "Anubis-studios/Cards/.github/workflows/cleanup-orphaned-uploads.yml@refs/heads/main",
    ]);
    return payload.repository === "Anubis-studios/Cards"
      && payload.ref === "refs/heads/main"
      && typeof payload.workflow_ref === "string"
      && trustedWorkflows.has(payload.workflow_ref);
  } catch {
    return false;
  }
}
