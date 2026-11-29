import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst, updateMany, findUnique, update, sendDispatchEmail } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  sendDispatchEmail: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    dispatchEmailOutbox: { findFirst, updateMany, findUnique, update },
  },
}));

vi.mock("@/lib/email", () => ({ sendDispatchEmail }));

import { POST } from "./route";

function request(secret = "test-cron-secret-value-that-is-at-least-32-bytes-long") {
  return new Request("http://localhost/api/internal/dispatch-email-outbox", {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
}

describe("dispatch email outbox worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-cron-secret-value-that-is-at-least-32-bytes-long";
    findFirst.mockResolvedValue(null);
    updateMany.mockResolvedValue({ count: 1 });
    findUnique.mockResolvedValue({
      fulfilment: {
        status: "DISPATCHED",
        carrier: "Royal Mail",
        tracking_number: "TRACK1234",
        tracking_url: "https://tracking.example.test/TRACK1234",
        order_id: "order-1",
        order: { buyer: { email: "buyer@example.test" } },
      },
    });
    update.mockResolvedValue({});
    sendDispatchEmail.mockResolvedValue(true);
  });

  it("rejects requests without the worker secret", async () => {
    const response = await POST(request("wrong-secret"));
    expect(response.status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("returns an empty result when there are no pending jobs", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ processed: 0, sent: 0, deferred: 0 });
  });

  it("claims and marks a successfully delivered notification as sent", async () => {
    findFirst.mockResolvedValueOnce({ id: "job-1", attempts: 0 }).mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(sendDispatchEmail).toHaveBeenCalledWith({
      to: "buyer@example.test",
      orderId: "order-1",
      carrier: "Royal Mail",
      trackingNumber: "TRACK1234",
      trackingUrl: "https://tracking.example.test/TRACK1234",
    });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "job-1" },
      data: expect.objectContaining({ status: "SENT" }),
    }));
  });

  it("schedules a retry when the email provider is unavailable", async () => {
    findFirst.mockResolvedValueOnce({ id: "job-2", attempts: 0 }).mockResolvedValue(null);
    sendDispatchEmail.mockResolvedValue(false);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "job-2" },
      data: expect.objectContaining({ status: "FAILED", locked_until: null }),
    }));
  });
});
