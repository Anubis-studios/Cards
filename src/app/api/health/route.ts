import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    status: "ok",
    service: "cards-marketplace",
    commit: process.env.RENDER_GIT_COMMIT ?? null,
    timestamp: new Date().toISOString(),
  });
}
