import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ status: "ok", service: "cards-marketplace", timestamp: new Date().toISOString() });
}
