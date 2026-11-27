import { NextRequest, NextResponse } from "next/server";
import { MerchantLoginSchema } from "@/lib/schemas/store";
import { dbManager } from "@/lib/db";
import {
  verifyAuthKey,
  createMerchantSession,
  MERCHANT_SESSION_COOKIE,
  getSessionCookieOptions,
  isRequestHttps,
} from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "127.0.0.1";

    const body = await req.json();
    const parsed = MerchantLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { identifier, authKey } = parsed.data;

    // 1. Check Rate-Limiting & Lockout
    const lockout = dbManager.checkLoginLockout(identifier, clientIp);
    if (lockout.isLocked) {
      const waitMinutes = Math.ceil(((lockout.lockedUntil || Date.now()) - Date.now()) / 60000);
      return NextResponse.json(
        {
          success: false,
          error: `Too many failed login attempts. Account temporarily locked. Please try again in ${Math.max(1, waitMinutes)} minute(s).`,
          lockedUntil: lockout.lockedUntil,
        },
        { status: 429 }
      );
    }

    // 2. Fetch Store by Identifier (Phone or Email)
    const store = dbManager.getStoreByIdentifier(identifier);
    if (!store || !store.auth_hash || !store.auth_salt) {
      const attempt = dbManager.recordLoginAttempt(identifier, clientIp, false);
      return NextResponse.json(
        {
          success: false,
          error: "Invalid login credentials. Please check your phone/email and passphrase.",
          remainingAttempts: attempt.remainingAttempts,
        },
        { status: 401 }
      );
    }

    // 3. Verify Client-Derived authKey using scryptSync & timingSafeEqual
    const isValid = verifyAuthKey(authKey, store.auth_hash, store.auth_salt);
    if (!isValid) {
      const attempt = dbManager.recordLoginAttempt(identifier, clientIp, false);
      const isNowLocked = attempt.isLocked;
      return NextResponse.json(
        {
          success: false,
          error: isNowLocked
            ? "Too many failed attempts. Account locked for 15 minutes."
            : `Invalid login credentials. (${attempt.remainingAttempts} attempt(s) remaining)`,
          remainingAttempts: attempt.remainingAttempts,
          lockedUntil: attempt.lockedUntil,
        },
        { status: isNowLocked ? 429 : 401 }
      );
    }

    // 4. Reset Failed Attempts on Success
    dbManager.recordLoginAttempt(identifier, clientIp, true);

    // 5. Create Hardened Session
    const session = createMerchantSession(store.id);
    dbManager.createSession(
      session.sessionId,
      store.id,
      session.csrfToken,
      session.expiresAt
    );

    // 6. Audit Log
    dbManager.recordAuditLog(
      "MERCHANT_LOGIN_SUCCESS",
      store.id,
      clientIp,
      `Merchant logged in: ${store.name} (${store.id})`
    );

    const response = NextResponse.json({
      success: true,
      message: "Authentication successful.",
      store: {
        id: store.id,
        name: store.name,
        category: store.category,
        verificationStatus: store.verification_status,
      },
      vault: {
        encryptedPrivateKey: store.encrypted_private_key,
        keySalt: store.key_salt,
        keyIv: store.key_iv,
        publicKeySpki: store.public_key,
      },
      csrfToken: session.csrfToken,
    });

    response.cookies.set(
      MERCHANT_SESSION_COOKIE,
      session.token,
      getSessionCookieOptions(12 * 60 * 60, isRequestHttps(req))
    );

    return response;
  } catch (error) {
    console.error("[API_MERCHANT_LOGIN_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error occurred during login." },
      { status: 500 }
    );
  }
}

