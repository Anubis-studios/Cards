import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://token.actions.githubusercontent.com";
const audience = "cards-marketplace-staging";
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks`));

export async function isTrustedGitHubActionsRequest(request: Request): Promise<boolean> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return false;

  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience });
    return payload.repository === "Anubis-studios/Cards"
      && payload.ref === "refs/heads/main"
      && payload.workflow_ref === "Anubis-studios/Cards/.github/workflows/dispatch-email-outbox.yml@refs/heads/main";
  } catch {
    return false;
  }
}
