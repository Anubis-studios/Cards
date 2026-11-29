import { NextResponse } from "next/server";
import { assertSameOrigin, destroySession } from "@/lib/auth";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  await destroySession();
  return NextResponse.json({ success: true });
}
