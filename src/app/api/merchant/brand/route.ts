import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyMerchantSession } from "@/lib/security/sessions";
import { BrandGroupSchema } from "@/lib/schemas/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get("cxvre_merchant_session")?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const body = await req.json();

    if (body.action === "LINK_EXISTING" && body.brandId) {
      const existing = dbManager.getBrandGroup(body.brandId);
      if (!existing) {
        return NextResponse.json(
          { success: false, error: "Brand group not found" },
          { status: 404 }
        );
      }
      dbManager.linkStoreToBrand(session.storeId, body.brandId);
      return NextResponse.json({
        success: true,
        brand: dbManager.getBrandGroup(body.brandId),
      });
    }

    const parsed = BrandGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues?.[0]?.message || "Invalid brand input" },
        { status: 400 }
      );
    }

    const brand = dbManager.createBrandGroup(parsed.data);
    dbManager.linkStoreToBrand(session.storeId, brand.id);

    dbManager.recordAuditLog(
      "BRAND_GROUP_CREATED",
      brand.id,
      req.headers.get("x-real-ip") || "127.0.0.1",
      JSON.stringify({ name: brand.name, storeId: session.storeId })
    );

    return NextResponse.json({
      success: true,
      brand,
    });
  } catch (error) {
    console.error("[API_MERCHANT_BRAND_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
