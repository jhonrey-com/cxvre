import { NextRequest, NextResponse } from "next/server";
import { MerchantRegistrationSchema } from "@/lib/schemas/store";
import { dbManager } from "@/lib/db";
import { sha256Hex } from "@/lib/crypto/e2ee";
import {
  hashAuthKeyWithScrypt,
  createMerchantSession,
  verifyMerchantSession,
  MERCHANT_SESSION_COOKIE,
  getSessionCookieOptions,
  isRequestHttps,
} from "@/lib/security/sessions";
import { verifyAntiBotSubmission } from "@/lib/security/antiBot";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Check if an authenticated merchant is adding a linked branch
    const existingSessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const existingSession = verifyMerchantSession(existingSessionCookie);
    if (!existingSession) {
      const antiBot = verifyAntiBotSubmission({
        req,
        scope: "register",
        honeypotValue: body?._hpWebsite,
        powHeaderOrValue: typeof body?._pow === "string" ? body._pow : null,
        fallbackToken: typeof body?._fallbackToken === "string" ? body._fallbackToken : null,
        fallbackAnswer: typeof body?._fallbackAnswer === "string" ? body._fallbackAnswer : null,
      });
      if (!antiBot.ok) return antiBot.response;
    }
    const parentStore = existingSession
      ? dbManager.getStoreById(existingSession.storeId)
      : null;

    // 1. Zod Validation
    const parsed = MerchantRegistrationSchema.safeParse(body);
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

    const data = parsed.data;

    // 2. Generate Deterministic/Unique Store ID
    const randomHex = Math.random().toString(36).substring(2, 10);
    const idSeed = `${data.name}:${data.phone}:${Date.now()}:${randomHex}`;
    const idHash = await sha256Hex(idSeed);
    const storeId = `store_${idHash.substring(0, 16)}`;

    // 3. Compute Auth Hash if client-derived authKey provided
    let authHash: string | undefined;
    let authSalt: string | undefined;
    if (data.authKey) {
      const hashed = hashAuthKeyWithScrypt(data.authKey);
      authHash = hashed.authHash;
      authSalt = hashed.authSalt;
    }

    // 4. Create Store Record with Instant Provisional Status ('PENDING_REVIEW')
    const store = dbManager.createStore({
      id: storeId,
      name: data.name,
      category: data.category,
      categoryTags: data.categoryTags,
      logoUrl: data.logoUrl,
      description: data.description,
      address: data.address,
      barangay: data.barangay,
      city: data.city,
      province: data.province,
      priceLevel: data.priceLevel,
      businessHours: data.businessHours,
      latitude: data.latitude,
      longitude: data.longitude,
      mapsUrl: data.mapsUrl,
      phone: data.phone,
      email: data.email,
      publicKeySpki: data.publicKeySpki,
      encryptedPrivateKey: data.encryptedPrivateKey,
      keySalt: data.keySalt,
      keyIv: data.keyIv,
      authHash,
      authSalt,
      brandId: data.brandId || parentStore?.brandId,
      ownerEmail: parentStore ? parentStore.ownerEmail || parentStore.email : data.email,
      merchantAccountId: parentStore?.merchantAccountId,
      attestationConsented: data.attestationConsented,
    });

    // 5. Record Audit Log
    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "MERCHANT_ONBOARDED_PROVISIONAL",
      store.id,
      clientIp,
      `Store: ${store.name} (${store.category}) - Instant Provisional Status Activated`
    );

    // 6. Create Session and issue HttpOnly cookie
    const session = createMerchantSession(store.id);
    dbManager.createSession(
      session.sessionId,
      store.id,
      session.csrfToken,
      session.expiresAt
    );

    const response = NextResponse.json({
      success: true,
      message: "Store onboarded successfully with provisional live status.",
      store,
      csrfToken: session.csrfToken,
    });

    response.cookies.set(
      MERCHANT_SESSION_COOKIE,
      session.token,
      getSessionCookieOptions(12 * 60 * 60, isRequestHttps(req))
    );

    return response;
  } catch (error) {
    console.error("[API_MERCHANT_REGISTER_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Internal server error occurred during merchant registration.",
      },
      { status: 500 }
    );
  }
}
