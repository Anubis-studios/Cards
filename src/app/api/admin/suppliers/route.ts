import { UserRole } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== UserRole.ADMIN) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  const suppliers = await prisma.suppliers.findMany({
    include: { user: { select: { email: true } }, _count: { select: { offers: true, fulfilment_orders: true } } },
    orderBy: { created_at: "desc" },
  });
  return NextResponse.json({ suppliers });
}
