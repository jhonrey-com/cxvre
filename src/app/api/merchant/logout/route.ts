import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
} from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    if (sessionCookie) {
      const payload = verifyMerchantSession(sessionCookie);
      if (payload) {
        dbManager.deleteSession(payload.sessionId);
        dbManager.recordAuditLog(
          "MERCHANT_LOGOUT",
          payload.storeId,
          req.headers.get("x-real-ip") || "127.0.0.1",
          `Session terminated: ${payload.sessionId}`
        );
      }
    }

    const response = NextResponse.json({
      success: true,
      message: "Logged out successfully.",
    });

    response.cookies.set(MERCHANT_SESSION_COOKIE, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
    });

    return response;
  } catch (error) {
    console.error("[API_MERCHANT_LOGOUT_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}

