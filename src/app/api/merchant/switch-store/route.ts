import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
  createMerchantSession,
  getSessionCookieOptions,
  isRequestHttps,
} from "@/lib/security/sessions";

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

    const currentStore = dbManager.getStoreById(session.storeId);
    if (!currentStore) {
      return NextResponse.json(
        { success: false, error: "Current store listing not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const targetStoreId = body.storeId || body.targetStoreId;

    if (!targetStoreId) {
      return NextResponse.json(
        { success: false, error: "Target store ID required" },
        { status: 400 }
      );
    }

    const targetStore = dbManager.getStoreById(targetStoreId);
    if (!targetStore) {
      return NextResponse.json(
        { success: false, error: "Target store listing not found" },
        { status: 404 }
      );
    }

    // Security check: Must belong to same ownerEmail, email, phone, or merchantAccountId
    const currentOwner = (currentStore.ownerEmail || currentStore.email).toLowerCase();
    const targetOwner = (targetStore.ownerEmail || targetStore.email).toLowerCase();
    const sameMerchantAccount =
      Boolean(currentStore.merchantAccountId) &&
      currentStore.merchantAccountId === targetStore.merchantAccountId;
    const samePhone =
      Boolean(currentStore.phone) && currentStore.phone === targetStore.phone;

    if (currentOwner !== targetOwner && !sameMerchantAccount && !samePhone) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You do not own this establishment branch" },
        { status: 403 }
      );
    }

    // Issue updated HttpOnly session cookie for target store
    const newSession = createMerchantSession(targetStore.id);
    dbManager.createSession(
      newSession.sessionId,
      targetStore.id,
      newSession.csrfToken,
      newSession.expiresAt
    );

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "MERCHANT_SWITCH_STORE",
      targetStore.id,
      clientIp,
      `Switched active store from ${currentStore.name} (${currentStore.id}) to ${targetStore.name} (${targetStore.id})`
    );

    const branches = dbManager.listStoresByOwner(targetStore.ownerEmail || targetStore.email);
    const vault = dbManager.getMerchantVaultRecord(targetStore.id);

    const response = NextResponse.json({
      success: true,
      storeId: targetStore.id,
      store: targetStore,
      vault: vault
        ? {
            encryptedPrivateKey: vault.encryptedPrivateKey,
            keySalt: vault.keySalt,
            keyIv: vault.keyIv,
            publicKeySpki: vault.publicKeySpki,
          }
        : undefined,
      branches: branches.map((b) => ({
        id: b.id,
        name: b.name,
        category: b.category,
        address: b.address,
        city: b.city,
        province: b.province,
        liveSeatingStatus: b.liveSeatingStatus,
        verificationStatus: b.verificationStatus,
      })),
      message: `Active store switched to ${targetStore.name}`,
    });

    response.cookies.set(
      MERCHANT_SESSION_COOKIE,
      newSession.token,
      getSessionCookieOptions(12 * 60 * 60, isRequestHttps(req))
    );

    return response;
  } catch (error) {
    console.error("[API_MERCHANT_SWITCH_STORE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

