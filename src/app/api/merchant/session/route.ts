import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { authenticated: false, error: "No active merchant session" },
        { status: 401 }
      );
    }

    const store = dbManager.getStoreById(session.storeId);
    if (!store) {
      return NextResponse.json(
        { authenticated: false, error: "Store not found" },
        { status: 404 }
      );
    }

    const ownerKey = store.ownerEmail || store.email;
    const branches = dbManager.listStoresByOwner(ownerKey);
    const merchantAccount = dbManager.getMerchantAccount(store.merchantAccountId || ownerKey);

    return NextResponse.json({
      authenticated: true,
      storeId: session.storeId,
      store,
      merchantAccount,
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
    });
  } catch (error) {
    console.error("[API_MERCHANT_SESSION_ERROR]", error);
    return NextResponse.json(
      { authenticated: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
