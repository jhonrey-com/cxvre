import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAccess } from "@/lib/security/adminAuth";
import { dbManager } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const ips = dbManager.listAllowlistedIps();
    return NextResponse.json({
      success: true,
      clientIp: auth.clientIp,
      ips,
    });
  } catch (error) {
    console.error("[API_ADMIN_ALLOWLIST_IP_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  // 1. Quad-Layer Zero-Trust Authorization Gate
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    // Stealth Drop Rule: Return 404 Not Found (never 401/403)
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const targetIp = (body.ip || auth.clientIp).trim();
    const label = (body.label || `Dynamic Admin ISP (${auth.failoverUsed || "Direct"})`).trim();

    if (!targetIp) {
      return NextResponse.json(
        { success: false, error: "Target IP address is required" },
        { status: 400 }
      );
    }

    // 2. Add or relabel inside SQLite Allowlist Table
    dbManager.addAllowlistedIp(targetIp, label);

    // 3. Record Audit Log
    dbManager.recordAuditLog(
      "ADMIN_IP_ALLOWLIST_UPDATED",
      targetIp,
      auth.clientIp,
      `Label: ${label} - Authorized via ${auth.failoverUsed || "Direct"}`
    );

    return NextResponse.json({
      success: true,
      authorizedIp: targetIp,
      label,
      ips: dbManager.listAllowlistedIps(),
      message: `IP ${targetIp} saved to active allowlist.`,
    });
  } catch (error) {
    console.error("[API_ADMIN_ALLOWLIST_IP_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const ip = req.nextUrl.searchParams.get("ip")?.trim();
    if (!ip) {
      return NextResponse.json(
        { success: false, error: "IP query parameter is required" },
        { status: 400 }
      );
    }

    const removed = dbManager.removeAllowlistedIp(ip);
    if (!removed) {
      return NextResponse.json(
        { success: false, error: "Allowlist entry not found" },
        { status: 404 }
      );
    }

    dbManager.recordAuditLog(
      "ADMIN_IP_REVOKED",
      ip,
      auth.clientIp,
      `Revoked IP allowlist entry: ${ip}`
    );

    return NextResponse.json({
      success: true,
      revokedIp: ip,
      ips: dbManager.listAllowlistedIps(),
    });
  } catch (error) {
    console.error("[API_ADMIN_ALLOWLIST_IP_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

