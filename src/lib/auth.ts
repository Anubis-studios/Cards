import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getNeonAuth } from "@/lib/auth/server";

export type SessionUser = { id: string; email: string; role: UserRole };

/**
 * Neon Auth owns credentials and sessions. The marketplace Users row remains
 * authoritative for BUYER/SUPPLIER/ADMIN authorization and all business FKs.
 * Only verified Neon identities are linked to marketplace accounts.
 */
export async function getSession(): Promise<SessionUser | null> {
  try {
    const { data, error } = await getNeonAuth().getSession();
    const identity = data?.user;
    if (error || !identity?.id || !identity.email || !identity.emailVerified) return null;

    const linked = await prisma.users.findUnique({
      where: { auth_user_id: identity.id },
      select: { id: true, email: true, role: true },
    });
    if (linked) {
      if (linked.email.toLowerCase() !== identity.email.toLowerCase()) return null;
      return linked;
    }

    const normalizedEmail = identity.email.toLowerCase();
    const existing = await prisma.users.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, role: true, auth_user_id: true },
    });

    if (existing?.auth_user_id && existing.auth_user_id !== identity.id) return null;

    const marketplaceUser = existing
      ? await prisma.users.update({
          where: { id: existing.id },
          data: { auth_user_id: identity.id },
          select: { id: true, email: true, role: true },
        })
      : await prisma.users.create({
          data: { email: normalizedEmail, auth_user_id: identity.id, role: UserRole.BUYER },
          select: { id: true, email: true, role: true },
        });

    return marketplaceUser;
  } catch {
    // A missing Auth configuration or an upstream Auth failure is fail-closed.
    return null;
  }
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
