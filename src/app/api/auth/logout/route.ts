import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/auth";
import { getNeonAuth } from "@/lib/auth/server";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const { error } = await getNeonAuth().signOut();
  if (error) return NextResponse.json({ error: error.message || "Sign out failed" }, { status: 502 });
  return NextResponse.json({ success: true });
}
