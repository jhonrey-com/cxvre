import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";
import { UpdateStoreSettingsSchema } from "@/lib/schemas/store";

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

    const body = await req.json();
    const parsed = UpdateStoreSettingsSchema.safeParse({
      ...body,
      storeId: session.storeId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation error",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = dbManager.updateStoreDetails(session.storeId, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Store not found or update failed" },
        { status: 404 }
      );
    }

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "STORE_SETTINGS_SAVED",
      session.storeId,
      clientIp,
      "Merchant updated settings & preferences"
    );

    return NextResponse.json({
      success: true,
      store: updated,
      message: "Store settings successfully updated.",
    });
  } catch (error) {
    console.error("[API_MERCHANT_SETTINGS_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

