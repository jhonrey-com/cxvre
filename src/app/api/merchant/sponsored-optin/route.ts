import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbManager } from "@/lib/db";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
} from "@/lib/security/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OptInSchema = z.object({
  storeId: z.string().min(1),
  optedIn: z.boolean(),
});

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = OptInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid request payload" },
        { status: 400 }
      );
    }

    if (session.storeId !== parsed.data.storeId) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const updated = dbManager.setStoreSponsoredEarlyAccess(
      parsed.data.storeId,
      parsed.data.optedIn
    );

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Store not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      storeId: parsed.data.storeId,
      sponsoredEarlyAccess: parsed.data.optedIn,
    });
  } catch (error) {
    console.error("[POST /api/merchant/sponsored-optin]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

