import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyAdminAccess } from "@/lib/security/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = verifyAdminAccess(req);
    if (!auth.isAuthorized) {
      return NextResponse.json({ error: "Not Found" }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as
      | "PENDING_APPROVAL"
      | "APPROVED"
      | "REJECTED"
      | null;

    const categories = dbManager.listCustomCategories(statusParam || undefined);
    return NextResponse.json({ success: true, categories });
  } catch (error) {
    console.error("[API_ADMIN_CATEGORIES_GET_ERROR]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyAdminAccess(req);
    if (!auth.isAuthorized) {
      return NextResponse.json({ error: "Not Found" }, { status: 404 });
    }

    const body = await req.json();
    const { id, action } = body;

    if (!id || (action !== "APPROVE" && action !== "REJECT")) {
      return NextResponse.json(
        { error: "Missing category id or invalid action (APPROVE/REJECT)" },
        { status: 400 }
      );
    }

    const reviewer = auth.session ? `Admin-${auth.session.sessionId.slice(0, 8)}` : `Admin-${auth.clientIp}`;
    dbManager.resolveCustomCategory(id, action, reviewer);

    dbManager.recordAuditLog(
      action === "APPROVE" ? "CUSTOM_CATEGORY_APPROVED" : "CUSTOM_CATEGORY_REJECTED",
      id,
      auth.clientIp,
      `Custom category ${action.toLowerCase()}d by ${reviewer}`
    );

    return NextResponse.json({ success: true, message: `Category successfully ${action.toLowerCase()}d.` });
  } catch (error) {
    console.error("[API_ADMIN_CATEGORIES_POST_ERROR]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

