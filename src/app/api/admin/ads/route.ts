import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminAccess } from "@/lib/security/adminAuth";
import { dbManager } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateAdGovernanceSchema = z.object({
  adsEnabled: z.boolean().optional(),
  defaultCityCap: z.coerce.number().int().min(1).max(20).optional(),
  cityCaps: z.record(z.string().min(1), z.coerce.number().int().min(0).max(20)).optional(),
});

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const governance = dbManager.getAdGovernanceSettings();
    const earlyAccessMerchants = dbManager.getSponsoredEarlyAccessStores();

    return NextResponse.json({
      success: true,
      governance,
      earlyAccessMerchants,
    });
  } catch (error) {
    console.error("[GET /api/admin/ads]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = await req.json();
    const parsed = UpdateAdGovernanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ad governance settings", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const updated = dbManager.updateAdGovernanceSettings(parsed.data);
    dbManager.recordAuditLog(
      "ADMIN_AD_GOVERNANCE_UPDATED",
      "ad_governance",
      auth.clientIp || "127.0.0.1",
      JSON.stringify(updated)
    );

    return NextResponse.json({
      success: true,
      governance: updated,
    });
  } catch (error) {
    console.error("[POST /api/admin/ads]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
