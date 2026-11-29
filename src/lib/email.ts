import { Resend } from "resend";

let resend: Resend | null = null;

function parseSender(from: string): { email: string; name?: string } {
  const match = /^(.+?)\s*<([^<>]+)>$/.exec(from.trim());
  if (!match) return { email: from.trim() };
  return { name: match[1].trim(), email: match[2].trim() };
}

export async function sendDispatchEmail(input: { to: string; orderId: string; carrier: string; trackingNumber: string; trackingUrl: string }) {
  const from = process.env.EMAIL_FROM;
  if (!from) return false;

  const subject = `Your order ${input.orderId.slice(0, 8)} has been dispatched`;
  const text = `Your marketplace order has been dispatched. Carrier: ${input.carrier}. Tracking number: ${input.trackingNumber}. Track your parcel: ${input.trackingUrl}`;
  const brevoKey = process.env.BREVO_API_KEY;

  if (brevoKey) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": brevoKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: parseSender(from),
        to: [{ email: input.to }],
        subject,
        textContent: text,
      }),
    });

    if (!response.ok) {
      throw new Error(`Transactional email provider rejected the message (HTTP ${response.status}).`);
    }
    return true;
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return false;
  if (!resend) resend = new Resend(resendKey);
  const result = await resend.emails.send({
    from,
    to: input.to,
    subject,
    text,
  });
  if (result.error) throw new Error(result.error.message);
  return true;
}
