import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { consumeAuthRateLimit } from "./auth-rate-limit";
import { prisma } from "./prisma";

const databaseSuite = process.env.RUN_DB_INTEGRATION_TESTS === "true" ? describe : describe.skip;

databaseSuite("PostgreSQL authentication rate-limit integration", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("atomically allows only the configured number of concurrent login attempts", async () => {
    const identifier = `ci-login-${randomUUID()}@example.test`;
    const results = await Promise.all(
      Array.from({ length: 15 }, () => consumeAuthRateLimit("login", identifier, 10, 15 * 60)),
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(10);
    expect(results.filter((result) => !result.allowed)).toHaveLength(5);
  });

  it("enforces registration limits independently from login limits", async () => {
    const identifier = `ci-register-${randomUUID()}@example.test`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => consumeAuthRateLimit("register", identifier, 3, 60 * 60)),
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(3);
    expect(results.filter((result) => !result.allowed)).toHaveLength(2);
  });
});
