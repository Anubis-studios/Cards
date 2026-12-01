import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    orders: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    supplierTransfers: { findUnique: vi.fn(), upsert: vi.fn() },
    stripeWebhookEvents: { findUnique: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/stripe", () => ({ getStripe: vi.fn() }));

import { POST } from "./route";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";

const db = prisma as unknown as {
  orders: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  supplierTransfers: { findUnique: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn> };
  stripeWebhookEvents: { findUnique: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
};
const constructEvent = vi.fn();
const createTransfer = vi.fn();
const stripeMock = {
  webhooks: { constructEvent },
  transfers: { create: createTransfer },
  paymentIntents: { retrieve: vi.fn() },
  refunds: { create: vi.fn() },
};

const paymentEvent = {
  id: "evt_test_success",
  type: "payment_intent.succeeded",
  data: {
    object: {
      metadata: { orderId: "order-test-1" },
      latest_charge: "ch_test_1",
    },
  },
};

const order = {
  id: "order-test-1",
  status: "PAYMENT_PROCESSING",
  shipping_pence: 300,
  order_items: [
    {
      quantity: 1,
      unit_price_pence: 1000,
      supplier_unit_price_pence: 700,
      offer: {
        supplier: {
          id: "supplier-a",
          stripe_account_id: "acct_test_a",
          stripe_transfers_enabled: true,
          payout_hold: false,
        },
      },
    },
    {
      quantity: 1,
      unit_price_pence: 2000,
      supplier_unit_price_pence: 1500,
      offer: {
        supplier: {
          id: "supplier-b",
          stripe_account_id: "acct_test_b",
          stripe_transfers_enabled: true,
          payout_hold: false,
        },
      },
    },
  ],
};

function webhookRequest() {
  return new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": "test-signature" },
    body: "{}",
  });
}

describe("Stripe webhook settlement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_only";
    delete process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
    vi.mocked(getStripe).mockReturnValue(stripeMock as never);
    constructEvent.mockReturnValue(paymentEvent as never);
    db.stripeWebhookEvents.findUnique.mockResolvedValue(null);
    db.orders.findUnique.mockResolvedValue(order);
    db.orders.update.mockResolvedValue({});
    db.supplierTransfers.findUnique.mockResolvedValue(null);
    db.supplierTransfers.upsert.mockResolvedValue({});
    db.stripeWebhookEvents.create.mockResolvedValue({});
    createTransfer.mockResolvedValue({ id: "tr_test_created" });
  });

  it("creates one correctly allocated transfer per supplier for a multi-supplier order", async () => {
    const response = await POST(webhookRequest());

    expect(response.status).toBe(200);
    expect(db.orders.update).toHaveBeenCalledWith({
      where: { id: "order-test-1" },
      data: { status: "PAID" },
    });
    expect(createTransfer).toHaveBeenCalledTimes(2);

    const transferCalls = createTransfer.mock.calls.map(([input]) => input);
    expect(transferCalls.map((input) => input.amount)).toEqual([800, 1700]);
    expect(transferCalls.map((input) => input.destination)).toEqual(["acct_test_a", "acct_test_b"]);
    expect(transferCalls.every((input) => input.source_transaction === "ch_test_1")).toBe(true);
    expect(db.supplierTransfers.upsert).toHaveBeenCalledTimes(2);
    expect(db.stripeWebhookEvents.create).toHaveBeenCalledWith({
      data: { event_id: "evt_test_success", event_type: "payment_intent.succeeded" },
    });
  });

  it("returns a retryable failure and does not mark the event processed when a supplier transfer fails", async () => {
    createTransfer.mockRejectedValueOnce(new Error("temporary Stripe transfer failure"));

    const response = await POST(webhookRequest());

    expect(response.status).toBe(500);
    expect(db.supplierTransfers.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ supplier_id: "supplier-a", status: "FAILED" }),
      update: expect.objectContaining({ status: "FAILED" }),
    }));
    expect(db.stripeWebhookEvents.create).not.toHaveBeenCalled();
  });

  it("does not acknowledge settlement when a supplier is not transfer-enabled", async () => {
    const restrictedOrder = {
      ...order,
      order_items: order.order_items.map((item, index) => index === 0
        ? { ...item, offer: { supplier: { ...item.offer.supplier, stripe_transfers_enabled: false } } }
        : item),
    };
    db.orders.findUnique.mockResolvedValue(restrictedOrder);

    const response = await POST(webhookRequest());

    expect(response.status).toBe(500);
    expect(createTransfer).not.toHaveBeenCalled();
    expect(db.stripeWebhookEvents.create).not.toHaveBeenCalled();
  });

  it("does not settle or transfer a webhook event already recorded", async () => {
    db.stripeWebhookEvents.findUnique.mockResolvedValue({ event_id: "evt_test_success" });

    const response = await POST(webhookRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ received: true, duplicate: true });
    expect(db.orders.findUnique).not.toHaveBeenCalled();
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it("accepts a Connect webhook signed with the separate Connect endpoint secret", async () => {
    process.env.STRIPE_CONNECT_WEBHOOK_SECRET = "whsec_connect_test_only";
    constructEvent.mockImplementation((_body, _signature, secret) => {
      if (secret !== "whsec_connect_test_only") throw new Error("signature does not match this endpoint");
      return paymentEvent as never;
    });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(200);
    expect(constructEvent).toHaveBeenNthCalledWith(1, "{}", "test-signature", "whsec_test_only");
    expect(constructEvent).toHaveBeenNthCalledWith(2, "{}", "test-signature", "whsec_connect_test_only");
  });

  it("rejects an invalid Stripe signature before touching order records", async () => {
    constructEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(400);
    expect(db.stripeWebhookEvents.findUnique).not.toHaveBeenCalled();
    expect(db.orders.findUnique).not.toHaveBeenCalled();
  });
});
