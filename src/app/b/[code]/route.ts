import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> | { code: string } }
) {
  const resolvedParams = await Promise.resolve(context.params);
  const rawCode = (resolvedParams.code || "").trim();
  const host = (req.headers.get("host") || "").toLowerCase();
  const isBookSubdomain = host.startsWith("book.");
  const targetOrigin = isBookSubdomain ? "https://cxvre.com" : req.nextUrl.origin;

  if (!rawCode) {
    return NextResponse.redirect(new URL("/", targetOrigin), { status: 302 });
  }

  const store = dbManager.getStoreByBookingCode(rawCode);
  if (!store) {
    return NextResponse.redirect(new URL("/?not_found=booking-link", targetOrigin), { status: 302 });
  }

  const destination = new URL(`/store/${store.id}?book=1`, targetOrigin);
  const response = NextResponse.redirect(destination, { status: 302 });
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}
