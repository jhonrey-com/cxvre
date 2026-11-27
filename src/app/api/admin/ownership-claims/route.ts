import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyAdminAccess } from "@/lib/security/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = verifyAdminAccess(req);
    if (!auth.isAuthorized) {
      return NextResponse.json(
        { success: false, error: "Not Found" },
        { status: 404 }
      );
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as "PENDING" | "APPROVED" | "REJECTED" | null;
    const claims = dbManager.listOwnershipClaims(statusParam || undefined);

    return NextResponse.json({
      success: true,
      claims,
    });
  } catch (error) {
    console.error("[API_ADMIN_OWNERSHIP_CLAIMS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyAdminAccess(req);
    if (!auth.isAuthorized) {
      return NextResponse.json(
        { success: false, error: "Not Found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { id, action, reason } = body;

    if (!id || (action !== "APPROVE" && action !== "REJECT")) {
      return NextResponse.json(
        { success: false, error: "Valid claim ID and action (APPROVE | REJECT) required" },
        { status: 400 }
      );
    }

    const ok = dbManager.resolveOwnershipClaim(
      id,
      action,
      auth.clientIp,
      reason ? String(reason).trim() : undefined
    );

    dbManager.recordAuditLog(
      `ADMIN_OWNERSHIP_CLAIM_${action}`,
      id,
      auth.clientIp,
      reason ? `Reason: ${reason}` : `Ownership claim ${action.toLowerCase()}d`
    );

    return NextResponse.json({
      success: ok,
      claims: dbManager.listOwnershipClaims(),
    });
  } catch (error) {
    console.error("[API_ADMIN_OWNERSHIP_CLAIMS_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

