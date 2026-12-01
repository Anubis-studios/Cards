import { prisma } from "@/lib/prisma";

export type WorkerName = "dispatch-email-outbox" | "stripe-transfer-recovery" | "cleanup-orphaned-uploads";
export type WorkerResult = { processed: number; succeeded: number; deferred: number };

export async function startWorkerHeartbeat(worker: WorkerName) {
  const now = new Date();
  return prisma.workerHeartbeats.upsert({
    where: { worker },
    create: { worker, status: "RUNNING", started_at: now },
    update: { status: "RUNNING", started_at: now, completed_at: null, processed: 0, succeeded: 0, deferred: 0, last_error: null },
  });
}

export async function finishWorkerHeartbeat(worker: WorkerName, result: WorkerResult, status: "SUCCEEDED" | "FAILED" = "SUCCEEDED") {
  return prisma.workerHeartbeats.update({
    where: { worker },
    data: {
      status,
      completed_at: new Date(),
      processed: result.processed,
      succeeded: result.succeeded,
      deferred: result.deferred,
      last_error: status === "FAILED" ? "Worker execution failed; inspect protected server logs" : null,
    },
  });
}
