import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbManager } from "@/lib/db";

export const dynamic = "force-dynamic";

const RecoSchema = z.object({
  storeId: z.string().trim().min(1, "Store ID is required"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RecoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid store ID" },
        { status: 400 }
      );
    }

    const { storeId } = parsed.data;
    const store = dbManager.getStoreById(storeId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store not found" },
        { status: 404 }
      );
    }

    const newCount = dbManager.incrementRecoCount(storeId);

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "STORE_RECOMMENDED",
      storeId,
      clientIp,
      `Recommendation count incremented to ${newCount}`
    );

    return NextResponse.json({
      success: true,
      recoCount: newCount,
    });
  } catch (error) {
    console.error("[API_STORE_RECO_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

