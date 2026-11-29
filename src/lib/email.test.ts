import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendDispatchEmail } from "./email";

const input = {
  to: "buyer@example.test",
  orderId: "order-12345678",
  carrier: "Royal Mail",
  trackingNumber: "TRACK123",
  trackingUrl: "https://tracking.example.test/TRACK123",
};

describe("dispatch transactional email", () => {
  beforeEach(() => {
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false when no transactional email provider is configured", async () => {
    await expect(sendDispatchEmail(input)).resolves.toBe(false);
  });

  it("sends through Brevo using the verified sender and server-side API key", async () => {
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_FROM = "Cards Marketplace <no-reply@example.test>";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendDispatchEmail(input)).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledWith("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": "test-brevo-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "Cards Marketplace", email: "no-reply@example.test" },
        to: [{ email: "buyer@example.test" }],
        subject: "Your order order-12 has been dispatched",
        textContent: "Your marketplace order has been dispatched. Carrier: Royal Mail. Tracking number: TRACK123. Track your parcel: https://tracking.example.test/TRACK123",
      }),
    });
  });

  it("fails without exposing the provider response or secret when Brevo rejects a send", async () => {
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_FROM = "no-reply@example.test";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));

    await expect(sendDispatchEmail(input)).rejects.toThrow("HTTP 401");
  });
});
