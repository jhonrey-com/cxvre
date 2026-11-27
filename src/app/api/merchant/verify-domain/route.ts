import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyMerchantSession } from "@/lib/security/sessions";
import { DomainVerificationSchema } from "@/lib/schemas/store";
import {
  generateDomainVerificationToken,
  verifyDomainViaDns,
  verifyDomainViaWellKnown,
} from "@/lib/security/domainVerification";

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
    const parsed = DomainVerificationSchema.safeParse({
      ...body,
      storeId: session.storeId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues?.[0]?.message || "Invalid domain verification payload" },
        { status: 400 }
      );
    }

    const { domain, method } = parsed.data;

    // Rate Limit: Max 3 attempts per hour per store
    const recentAttempts = dbManager.getRecentVerificationAttemptsCount(session.storeId, 60 * 60 * 1000);
    if (recentAttempts >= 3) {
      dbManager.recordDomainVerificationAttempt(session.storeId, domain, "RATE_LIMITED");
      return NextResponse.json(
        {
          success: false,
          error: "Verification rate limit exceeded. You may attempt up to 3 domain verifications per hour.",
        },
        { status: 429 }
      );
    }

    const expectedToken = generateDomainVerificationToken(session.storeId, domain);

    let result: { verified: boolean; error?: string };

    if (method === "DNS_TXT") {
      result = await verifyDomainViaDns(domain, expectedToken);
    } else {
      result = await verifyDomainViaWellKnown(domain, expectedToken);
    }

    dbManager.recordDomainVerificationAttempt(
      session.storeId,
      domain,
      result.verified ? "SUCCESS" : "FAILED"
    );

    if (result.verified) {
      dbManager.setStoreDomainVerified(session.storeId, domain);
      dbManager.recordAuditLog(
        "DOMAIN_VERIFIED",
        session.storeId,
        req.headers.get("x-real-ip") || "127.0.0.1",
        JSON.stringify({ domain, method })
      );

      return NextResponse.json({
        success: true,
        verified: true,
        domain,
        message: `Domain ${domain} successfully verified and linked!`,
      });
    }

    return NextResponse.json(
      {
        success: false,
        verified: false,
        domain,
        token: expectedToken,
        error: result.error || "Verification failed. Please ensure the token is published.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("[API_MERCHANT_VERIFY_DOMAIN_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
