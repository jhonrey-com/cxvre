import { NextRequest, NextResponse } from "next/server";

/**
 * Next.js Edge Runtime Domain Demuxing & Host Isolation Middleware
 * STRICT RULE: Zero imports of node:sqlite or Node native binaries.
 * Isolates the public cxvre.com application from the optional dedicated moderation host.
 */
export function middleware(req: NextRequest) {
  const host = req.headers.get("host") || "";
  const hostname = host.split(":")[0].toLowerCase();
  const pathname = req.nextUrl.pathname;

  const adminDomain = (process.env.NEXT_PUBLIC_ADMIN_DOMAIN || "").trim().toLowerCase();
  const secretHash = (
    process.env.ADMIN_ROUTE_HASH ||
    process.env.ADMIN_SECRET_HASH_PATH ||
    ""
  ).trim();

  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.startsWith("192.168.") ||
    hostname.startsWith("10.") ||
    hostname.startsWith("172.") ||
    hostname.endsWith(".loca.lt");
  const isDedicatedAdminHost =
    Boolean(adminDomain) && (hostname === adminDomain || hostname.endsWith(`.${adminDomain}`));
  const isBookSubdomain = hostname === "book.cxvre.com" || hostname.startsWith("book.");

  // 0. Short booking link host routing (https://book.cxvre.com/<code> or /r/<code>)
  if (isBookSubdomain) {
    const cleanPath = pathname.replace(/^\/+|\/+$/g, "");
    if (!cleanPath) {
      return NextResponse.redirect(new URL("https://cxvre.com/"), { status: 302 });
    }
    const shortCode = cleanPath.startsWith("r/") ? cleanPath.slice(2) : cleanPath;
    if (!shortCode || shortCode.includes("/") || shortCode.startsWith("api")) {
      return NextResponse.redirect(new URL("https://cxvre.com/"), { status: 302 });
    }
    const rewriteUrl = req.nextUrl.clone();
    rewriteUrl.pathname = `/b/${encodeURIComponent(shortCode)}`;
    return NextResponse.rewrite(rewriteUrl);
  }
  const isAdminRoute =
    (Boolean(secretHash) &&
      (pathname === `/${secretHash}` || pathname.startsWith(`/${secretHash}/`))) ||
    pathname.startsWith("/api/admin");

  const isProduction = process.env.NODE_ENV === "production";

  // 1. Host Isolation in Production:
  // When a dedicated moderation host is configured, drop admin routes arriving on public hosts.
  if (isProduction && isAdminRoute && adminDomain && !isDedicatedAdminHost && !isLocal) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  // 2. Dedicated Moderation Host Stealth Dropping:
  // On the dedicated moderation host, ONLY the secret hash route and /api/admin/* routes exist.
  if (isDedicatedAdminHost && !isAdminRoute) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  // 3. Forward Client IP for downstream Node.js Route Handlers
  const clientIp =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "127.0.0.1";

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-forwarded-client-ip", clientIp);

  // 4. Set Strict Security Headers
  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files & favicon
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
