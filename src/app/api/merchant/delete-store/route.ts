import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
  verifyAuthKey,
  getSessionCookieOptions,
  isRequestHttps,
} from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

/**
 * POST /api/merchant/delete-store
 * Permanently deletes the active store and all associated child records after
 * verifying BOTH the exact store name and the merchant master passphrase (`authKey`).
 */
export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const confirmStoreName = String(body.confirmStoreName || "").trim();
    const authKey = String(body.authKey || "").trim();

    if (!confirmStoreName || !authKey) {
      return NextResponse.json(
        { success: false, error: "Exact store name and master passphrase verification are required." },
        { status: 400 }
      );
    }

    const store = dbManager.getStoreById(session.storeId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store listing not found." },
        { status: 404 }
      );
    }

    if (confirmStoreName !== store.name.trim()) {
      return NextResponse.json(
        { success: false, error: "Confirmation text does not match the exact store name." },
        { status: 400 }
      );
    }

    const authRecord = dbManager.getStoreByIdentifier(store.ownerEmail || store.email);
    if (!authRecord || !authRecord.auth_hash || !authRecord.auth_salt) {
      return NextResponse.json(
        { success: false, error: "Unable to verify merchant credentials for this store." },
        { status: 403 }
      );
    }

    const isValid = verifyAuthKey(authKey, authRecord.auth_salt, authRecord.auth_hash);
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: "Incorrect master passphrase." },
        { status: 403 }
      );
    }

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "STORE_PERMANENTLY_DELETED",
      store.id,
      clientIp,
      JSON.stringify({ storeName: store.name, email: store.ownerEmail || store.email })
    );

    dbManager.deleteStorePermanently(store.id);

    const res = NextResponse.json({
      success: true,
      message: `${store.name} has been permanently deleted from CXVRE.`,
    });
    res.cookies.set(MERCHANT_SESSION_COOKIE, "", getSessionCookieOptions(0, isRequestHttps(req)));
    return res;
  } catch (error) {
    console.error("[POST /api/merchant/delete-store]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error while deleting store." },
      { status: 500 }
    );
  }
}
