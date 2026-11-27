import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyMerchantSession, MERCHANT_SESSION_COOKIE } from "@/lib/security/sessions";
import { StorePromotionSchema } from "@/lib/schemas/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const storeId = searchParams.get("storeId") || session.storeId;
    const promotions = dbManager.listStorePromotions(storeId, true);

    return NextResponse.json({
      success: true,
      promotions,
    });
  } catch (error) {
    console.error("[API_MERCHANT_PROMO_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = StorePromotionSchema.safeParse({
      ...body,
      storeId: body.storeId || session.storeId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues?.[0]?.message || "Invalid promotion input" },
        { status: 400 }
      );
    }

    const promo = dbManager.createPromotion(parsed.data);

    dbManager.recordAuditLog(
      "PROMO_CREATED",
      promo.id,
      req.headers.get("x-real-ip") || "127.0.0.1",
      JSON.stringify({
        storeId: promo.storeId,
        title: promo.title,
        promoCode: promo.promoCode,
        discountType: promo.discountType,
      })
    );

    const promotions = dbManager.listStorePromotions(promo.storeId, true);

    return NextResponse.json({
      success: true,
      promo,
      promotions,
    });
  } catch (error) {
    console.error("[API_MERCHANT_PROMO_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { promoId, isActive, ...updates } = body;

    if (!promoId) {
      return NextResponse.json(
        { success: false, error: "Promotion ID is required" },
        { status: 400 }
      );
    }

    if (typeof isActive === "boolean" && Object.keys(updates).length === 0) {
      dbManager.togglePromotionStatus(promoId, session.storeId, isActive);
    } else {
      dbManager.updatePromotion(promoId, session.storeId, updates);
      if (typeof isActive === "boolean") {
        dbManager.togglePromotionStatus(promoId, session.storeId, isActive);
      }
    }

    const promotions = dbManager.listStorePromotions(session.storeId, true);
    return NextResponse.json({
      success: true,
      promotions,
    });
  } catch (error) {
    console.error("[API_MERCHANT_PROMO_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const promoId = searchParams.get("id");

    if (!promoId) {
      return NextResponse.json(
        { success: false, error: "Promotion ID required" },
        { status: 400 }
      );
    }

    dbManager.deletePromotion(promoId, session.storeId);
    const promotions = dbManager.listStorePromotions(session.storeId, true);

    return NextResponse.json({
      success: true,
      promotions,
    });
  } catch (error) {
    console.error("[API_MERCHANT_PROMO_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
