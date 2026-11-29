import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    dispatchEmailOutbox: { count: vi.fn() },
    supplierTransfers: { count: vi.fn() },
    orders: { count: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }));

import { GET } from "./route";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

const sessionMock = vi.mocked(getSession);
const emailCount = vi.mocked(prisma.dispatchEmailOutbox.count);
const transferCount = vi.mocked(prisma.supplierTransfers.count);
const orderCount = vi.mocked(prisma.orders.count);

describe("admin operations health summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects non-admin sessions without querying operational data", async () => {
    sessionMock.mockResolvedValue({ id: "buyer", role: "BUYER" } as never);
    const response = await GET();
    expect(response.status).toBe(403);
    expect(emailCount).not.toHaveBeenCalled();
    expect(transferCount).not.toHaveBeenCalled();
    expect(orderCount).not.toHaveBeenCalled();
  });

  it("returns aggregate queue and order counts without exposing records", async () => {
    sessionMock.mockResolvedValue({ id: "admin", role: "ADMIN" } as never);
    emailCount.mockImplementation(((args?: { where?: { status?: string } }) =>
      Promise.resolve(args?.where?.status === "FAILED" ? 2 : args?.where?.status === "DEAD" ? 1 : 0)) as never);
    transferCount.mockImplementation(((args?: { where?: { status?: string } }) =>
      Promise.resolve(args?.where?.status === "FAILED" ? 3 : args?.where?.status === "DEAD" ? 2 : args?.where?.status === "HOLD" ? 4 : 0)) as never);
    orderCount.mockImplementation(((args?: { where?: { status?: string } }) =>
      Promise.resolve(args?.where?.status === "PAID" ? 7 : args?.where?.status === "PAYMENT_PROCESSING" ? 1 : 0)) as never);

    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.dispatchEmailOutbox).toEqual({
      pending: 0, failed: 2, processing: 0, dead: 1, attentionRequired: 3,
    });
    expect(body.supplierTransfers).toEqual({
      pending: 0, failed: 3, processing: 0, held: 4, dead: 2, attentionRequired: 5,
    });
    expect(body.orders).toEqual({
      paymentProcessing: 1, paid: 7, partiallyRefunded: 0,
    });
    expect(body.generatedAt).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain("email@example.com");
  });
});
