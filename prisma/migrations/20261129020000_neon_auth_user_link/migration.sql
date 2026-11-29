-- Link application authorization roles to verified Neon Auth identities.
-- Nullable during rollout so existing seeded marketplace users remain valid.
ALTER TABLE "Users" ADD COLUMN "auth_user_id" TEXT;
CREATE UNIQUE INDEX "Users_auth_user_id_key" ON "Users"("auth_user_id");
