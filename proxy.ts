import type { NextFetchEvent, NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  return getNeonAuth().middleware({ loginUrl: "/login" })(request, event);
}

export const config = {
  matcher: ["/account/:path*", "/supplier/:path*", "/admin/:path*", "/checkout/:path*"],
};
