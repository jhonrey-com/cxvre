import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    const body = await req.json();
    const { storeId, accountName, accountType } = body;

    const targetStoreId = storeId || session?.storeId;
    if (!targetStoreId) {
      return NextResponse.json(
        { success: false, error: "Store ID is required to complete onboarding" },
        { status: 400 }
      );
    }

    const store = dbManager.getStoreById(targetStoreId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store record not found" },
        { status: 404 }
      );
    }

    const resolvedType: "SINGLE" | "UMBRELLA" =
      accountType === "UMBRELLA" ? "UMBRELLA" : "SINGLE";
    const resolvedName =
      resolvedType === "SINGLE"
        ? (accountName || store.name).trim()
        : (accountName || `${store.name} Hospitality Group`).trim();

    if (resolvedName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Merchant or Umbrella Account Name must be at least 2 characters" },
        { status: 400 }
      );
    }

    const merchantAccount = dbManager.upsertMerchantAccount({
      accountName: resolvedName,
      accountType: resolvedType,
      ownerEmail: store.ownerEmail || store.email,
      phone: store.phone,
      storeId: store.id,
    });

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "MERCHANT_ACCOUNT_CONFIGURED",
      store.id,
      clientIp,
      `Configured ${resolvedType} organization: "${resolvedName}" (${merchantAccount.id})`
    );

    return NextResponse.json({
      success: true,
      merchantAccount,
      store: dbManager.getStoreById(store.id),
    });
  } catch (error) {
    console.error("[API_MERCHANT_ONBOARDING_COMPLETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

