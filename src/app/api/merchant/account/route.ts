import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
  verifyAuthKey,
  hashAuthKeyWithScrypt,
  getSessionCookieOptions,
  isRequestHttps,
} from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

function resolveOwnedBranches(storeId: string) {
  const activeStore = dbManager.getStoreById(storeId);
  if (!activeStore) return null;

  const ownerKey =
    activeStore.merchantAccountId || activeStore.ownerEmail || activeStore.email;
  const branches = dbManager.listStoresByOwner(ownerKey);
  const effectiveBranches = branches.length > 0 ? branches : [activeStore];
  const account = dbManager.getMerchantAccount(ownerKey);
  const storeIds = effectiveBranches.map((b) => b.id);
  const activeSessionCount = dbManager.countActiveMerchantSessions(storeIds);

  return {
    activeStore,
    account,
    branches: effectiveBranches,
    activeSessionCount,
  };
}

export async function GET(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required." },
        { status: 401 }
      );
    }

    const resolved = resolveOwnedBranches(session.storeId);
    if (!resolved) {
      return NextResponse.json(
        { success: false, error: "Active store account not found." },
        { status: 404 }
      );
    }

    const vault = dbManager.getMerchantVaultRecord(resolved.activeStore.id);

    return NextResponse.json({
      success: true,
      activeStore: {
        id: resolved.activeStore.id,
        name: resolved.activeStore.name,
        email: resolved.activeStore.email,
        ownerEmail: resolved.activeStore.ownerEmail || resolved.activeStore.email,
        phone: resolved.activeStore.phone,
        publicKeySpki: resolved.activeStore.publicKeySpki,
      },
      account: resolved.account || {
        id: resolved.activeStore.merchantAccountId || resolved.activeStore.id,
        accountName: resolved.activeStore.brandName || resolved.activeStore.name,
        accountType: resolved.branches.length > 1 ? "UMBRELLA" : "SINGLE",
        ownerEmail: resolved.activeStore.ownerEmail || resolved.activeStore.email,
        phone: resolved.activeStore.phone,
      },
      branches: resolved.branches.map((b) => ({
        id: b.id,
        name: b.name,
        category: b.category,
        city: b.city,
        province: b.province,
        verificationStatus: b.verificationStatus,
        lifecycleStatus: b.lifecycleStatus || "ACTIVE",
        liveSeatingStatus: b.liveSeatingStatus || "AVAILABLE",
      })),
      activeSessionCount: resolved.activeSessionCount,
      vault: vault
        ? {
            encryptedPrivateKey: vault.encryptedPrivateKey,
            keySalt: vault.keySalt,
            keyIv: vault.keyIv,
            publicKeySpki: vault.publicKeySpki,
          }
        : null,
    });
  } catch (err) {
    console.error("[GET /api/merchant/account]", err);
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
        { success: false, error: "Unauthorized: Active merchant session required." },
        { status: 401 }
      );
    }

    const resolved = resolveOwnedBranches(session.storeId);
    if (!resolved) {
      return NextResponse.json(
        { success: false, error: "Store account not found." },
        { status: 404 }
      );
    }

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "UPDATE_PROFILE") {
      const accountName = String(body.accountName || "").trim().slice(0, 100);
      const ownerEmail = String(body.ownerEmail || resolved.activeStore.ownerEmail || resolved.activeStore.email)
        .trim()
        .toLowerCase();
      const phone = String(body.phone || resolved.activeStore.phone || "").trim().slice(0, 40);
      const accountType = body.accountType === "UMBRELLA" ? "UMBRELLA" : "SINGLE";

      if (!accountName || !ownerEmail.includes("@")) {
        return NextResponse.json(
          { success: false, error: "Valid organization name and master email are required." },
          { status: 400 }
        );
      }

      const updated = dbManager.upsertMerchantAccount({
        id: resolved.account?.id,
        accountName,
        accountType,
        ownerEmail,
        phone,
        storeId: resolved.activeStore.id,
      });

      return NextResponse.json({
        success: true,
        account: updated,
        message: "Parent organization profile saved.",
      });
    }

    if (action === "ROTATE_PASSPHRASE") {
      const currentAuthKey = String(body.currentAuthKey || "").trim();
      const newAuthKey = String(body.newAuthKey || "").trim();
      const wrappedPrivateKey = body.wrappedPrivateKey as
        | { encryptedPrivateKeyBlob?: string; salt?: string; iv?: string }
        | undefined;

      if (
        !currentAuthKey ||
        !newAuthKey ||
        !wrappedPrivateKey?.encryptedPrivateKeyBlob ||
        !wrappedPrivateKey?.salt ||
        !wrappedPrivateKey?.iv
      ) {
        return NextResponse.json(
          { success: false, error: "Missing key rotation credentials." },
          { status: 400 }
        );
      }

      const authRecord = dbManager.getStoreByIdentifier(
        resolved.activeStore.ownerEmail || resolved.activeStore.email
      );
      if (!authRecord || !authRecord.auth_hash || !authRecord.auth_salt) {
        return NextResponse.json(
          { success: false, error: "Vault record could not be verified." },
          { status: 403 }
        );
      }

      const isCurrentValid = verifyAuthKey(
        currentAuthKey,
        authRecord.auth_salt,
        authRecord.auth_hash
      );
      if (!isCurrentValid) {
        return NextResponse.json(
          { success: false, error: "Current master passphrase does not match." },
          { status: 403 }
        );
      }

      const nextScrypt = hashAuthKeyWithScrypt(newAuthKey);
      dbManager.rotateStoreVaultAndAuthKey(resolved.activeStore.id, {
        authHash: nextScrypt.authHash,
        authSalt: nextScrypt.authSalt,
        encryptedPrivateKey: wrappedPrivateKey.encryptedPrivateKeyBlob,
        keySalt: wrappedPrivateKey.salt,
        keyIv: wrappedPrivateKey.iv,
      });

      return NextResponse.json({
        success: true,
        message: "Master passphrase and encrypted private vault rotated successfully.",
      });
    }

    if (action === "SIGN_OUT_ALL") {
      const storeIds = resolved.branches.map((b) => b.id);
      const revoked = dbManager.revokeAllMerchantSessions(storeIds);
      const res = NextResponse.json({
        success: true,
        revokedCount: revoked,
        message: "All active merchant sessions signed out.",
      });
      res.cookies.set(MERCHANT_SESSION_COOKIE, "", getSessionCookieOptions(0, isRequestHttps(req)));
      return res;
    }

    return NextResponse.json(
      { success: false, error: "Unsupported merchant account action." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/merchant/account]", err);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
