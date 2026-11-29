import { Resend } from "resend";

let resend: Resend | null = null;

export async function sendDispatchEmail(input: { to: string; orderId: string; carrier: string; trackingNumber: string; trackingUrl: string }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  if (!resend) resend = new Resend(key);
  const result = await resend.emails.send({
    from,
    to: input.to,
    subject: `Your order ${input.orderId.slice(0, 8)} has been dispatched`,
    text: `Your marketplace order has been dispatched. Carrier: ${input.carrier}. Tracking number: ${input.trackingNumber}. Track your parcel: ${input.trackingUrl}`,
  });
  if (result.error) throw new Error(result.error.message);
  return true;
}
