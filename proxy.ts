import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Pemeriksaan optimistik: hanya memeriksa keberadaan cookie sesi Better Auth.
// Penegakan sesi dan otorisasi sesungguhnya selalu dilakukan di DAL (lib/dal.ts).
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/masuk", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/shop/tambah"],
};
