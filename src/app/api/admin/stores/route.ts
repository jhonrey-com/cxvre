import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAccess } from "@/lib/security/adminAuth";
import { dbManager } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  // 1. Quad-Layer Zero-Trust Authorization Gate
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    // Stealth Drop Rule: Return 404 Not Found (never 401/403)
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    // 2. Fetch all stores across all statuses
    const stores = dbManager.listStores({
      includeDeactivated: true,
    });

    // 3. Fetch recent audit logs
    const auditLogs = dbManager.getRecentAuditLogs(150);

    // 4. Fetch dynamic IP allowlist
    const allowlistedIps = dbManager.listAllowlistedIps();

    // 5. Fetch Safe Harbor reports
    const reports = dbManager.listReports();

    return NextResponse.json({
      success: true,
      clientIp: auth.clientIp,
      failoverUsed: auth.failoverUsed,
      stores,
      reports,
      auditLogs,
      allowlistedIps,
    });
  } catch (error) {
    console.error("[API_ADMIN_STORES_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
