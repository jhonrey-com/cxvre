import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required" },
        { status: 401 }
      );
    }

    const store = dbManager.getStoreById(session.storeId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store listing not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const categoryName = (body.categoryName || "").trim();

    if (!categoryName || categoryName.length < 2 || categoryName.length > 50) {
      return NextResponse.json(
        { success: false, error: "Category name must be between 2 and 50 characters" },
        { status: 400 }
      );
    }

    const created = dbManager.submitCustomCategory(categoryName, store.id, store.name);

    return NextResponse.json({
      success: true,
      category: created,
      message: "Custom category submitted for moderation review.",
    });
  } catch (error) {
    console.error("[API_MERCHANT_CATEGORIES_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

