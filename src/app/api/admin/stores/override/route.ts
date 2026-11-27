import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminAccess } from "@/lib/security/adminAuth";
import { dbManager } from "@/lib/db";
import { LiveSeatingStatusEnum } from "@/lib/schemas/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AdminStoreOverrideSchema = z.object({
  storeId: z.string().min(1),
  sponsoredEarlyAccess: z.boolean().optional(),
  liveSeatingStatus: LiveSeatingStatusEnum.optional(),
  customSeatingNote: z.string().trim().max(200).nullable().optional(),
  clearPromos: z.boolean().optional(),
  clearVideoUrl: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = await req.json();
    const parsed = AdminStoreOverrideSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid store override payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const updated = dbManager.adminOverrideStore(parsed.data.storeId, {
      sponsoredEarlyAccess: parsed.data.sponsoredEarlyAccess,
      liveSeatingStatus: parsed.data.liveSeatingStatus,
      customSeatingNote: parsed.data.customSeatingNote,
      clearPromos: parsed.data.clearPromos,
      clearVideoUrl: parsed.data.clearVideoUrl,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Store not found" },
        { status: 404 }
      );
    }

    const appliedParts: string[] = [];
    if (parsed.data.sponsoredEarlyAccess !== undefined) {
      appliedParts.push(`spotlight=${parsed.data.sponsoredEarlyAccess}`);
    }
    if (parsed.data.liveSeatingStatus !== undefined) {
      appliedParts.push(`status=${parsed.data.liveSeatingStatus}`);
    }
    if (parsed.data.clearPromos) appliedParts.push("clearedPromos");
    if (parsed.data.clearVideoUrl) appliedParts.push("clearedVideoUrl");

    dbManager.recordAuditLog(
      "ADMIN_STORE_OVERRIDE",
      parsed.data.storeId,
      auth.clientIp,
      `Overrides: ${appliedParts.join(", ") || "updated"}`
    );

    return NextResponse.json({
      success: true,
      store: updated,
    });
  } catch (error) {
    console.error("[API_ADMIN_STORE_OVERRIDE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed applying store override" },
      { status: 500 }
    );
  }
}

