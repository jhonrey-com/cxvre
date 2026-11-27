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
    const { searchParams } = new URL(req.url);
    const status = (searchParams.get("status") as "PENDING" | "APPROVED" | "REJECTED" | null) || undefined;
    const reviews = dbManager.listStoreChangeReviews(status);

    return NextResponse.json({
      success: true,
      reviews,
    });
  } catch (error) {
    console.error("[API_ADMIN_CHANGE_REVIEWS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to list change reviews" },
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
    const { reviewId, action } = body as {
      reviewId?: string;
      action?: "APPROVE" | "REJECT";
    };

    if (!reviewId || !action || !["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json(
        { success: false, error: "Invalid review resolution payload" },
        { status: 400 }
      );
    }

    const reviewer = auth.session ? `Admin-${auth.session.sessionId.slice(0, 8)}` : `Admin-${auth.clientIp}`;
    const resolved = dbManager.resolveStoreChangeReview(reviewId, action, reviewer);

    if (resolved) {
      dbManager.recordAuditLog(
        `STORE_CHANGE_REVIEW_${action}`,
        reviewId,
        auth.clientIp,
        `Store change review ${action.toLowerCase()}d by ${reviewer}`
      );
    }

    return NextResponse.json({
      success: resolved,
      status: action === "APPROVE" ? "APPROVED" : "REJECTED",
    });
  } catch (error) {
    console.error("[API_ADMIN_CHANGE_REVIEWS_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to resolve change review" },
      { status: 500 }
    );
  }
}
