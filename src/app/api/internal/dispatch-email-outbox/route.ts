import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendDispatchEmail } from "@/lib/email";
import { isTrustedGitHubActionsRequest } from "@/lib/github-actions-auth";
import { finishWorkerHeartbeat, startWorkerHeartbeat } from "@/lib/worker-heartbeat";

export const runtime = "nodejs";
const MAX_ATTEMPTS = 12;
const BATCH_SIZE = 10;


export async function POST(request: Request) {
  if (!await isTrustedGitHubActionsRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await startWorkerHeartbeat("dispatch-email-outbox");
  let sent = 0;
  let deferred = 0;
  try {
  for (let i = 0; i < BATCH_SIZE; i += 1) {
    const now = new Date();
    const candidate = await prisma.dispatchEmailOutbox.findFirst({
      where: {
        status: { in: ["PENDING", "FAILED", "PROCESSING"] },
        attempts: { lt: MAX_ATTEMPTS },
        next_attempt_at: { lte: now },
        OR: [{ locked_until: null }, { locked_until: { lte: now } }],
      },
      orderBy: [{ next_attempt_at: "asc" }, { created_at: "asc" }],
    });
    if (!candidate) break;

    const lease = new Date(now.getTime() + 10 * 60 * 1000);
    const claimed = await prisma.dispatchEmailOutbox.updateMany({
      where: {
        id: candidate.id,
        status: { in: ["PENDING", "FAILED", "PROCESSING"] },
        attempts: { lt: MAX_ATTEMPTS },
        next_attempt_at: { lte: now },
        OR: [{ locked_until: null }, { locked_until: { lte: now } }],
      },
      data: { status: "PROCESSING", locked_until: lease, attempts: { increment: 1 } },
    });
    if (!claimed.count) continue;

    try {
      const job = await prisma.dispatchEmailOutbox.findUnique({
        where: { id: candidate.id },
        include: { fulfilment: { include: { order: { include: { buyer: { select: { email: true } } } } } } },
      });
      if (!job) throw new Error("Outbox record not found");
      const fulfilment = job.fulfilment;
      if (fulfilment.status !== "DISPATCHED" || !fulfilment.carrier || !fulfilment.tracking_number || !fulfilment.tracking_url) {
        throw new Error("Dispatch details are incomplete");
      }
      const delivered = await sendDispatchEmail({
        to: fulfilment.order.buyer.email,
        orderId: fulfilment.order_id,
        carrier: fulfilment.carrier,
        trackingNumber: fulfilment.tracking_number,
        trackingUrl: fulfilment.tracking_url,
      });
      if (!delivered) throw new Error("Transactional email provider is not configured");
      await prisma.dispatchEmailOutbox.update({
        where: { id: candidate.id },
        data: { status: "SENT", sent_at: new Date(), locked_until: null, last_error: null },
      });
      sent += 1;
    } catch (error) {
      const attempts = candidate.attempts + 1;
      const exhausted = attempts >= MAX_ATTEMPTS;
      const delayMinutes = Math.min(2 ** Math.min(attempts, 8), 360);
      await prisma.dispatchEmailOutbox.update({
        where: { id: candidate.id },
        data: {
          status: exhausted ? "DEAD" : "FAILED",
          next_attempt_at: new Date(Date.now() + delayMinutes * 60 * 1000),
          locked_until: null,
          last_error: error instanceof Error ? error.message.slice(0, 240) : "Unknown email delivery error",
        },
      });
      deferred += 1;
    }
  }

  const result = { processed: sent + deferred, succeeded: sent, deferred };
  await finishWorkerHeartbeat("dispatch-email-outbox", result);
  return NextResponse.json({ processed: sent + deferred, sent, deferred });
  } catch {
    await finishWorkerHeartbeat("dispatch-email-outbox", { processed: sent + deferred, succeeded: sent, deferred }, "FAILED").catch(() => undefined);
    return NextResponse.json({ error: "Worker execution failed" }, { status: 500 });
  }
}
