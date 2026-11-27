import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbManager } from "@/lib/db";
import { sha256Hex } from "@/lib/crypto/e2ee";

export const dynamic = "force-dynamic";

const ReportSchema = z.object({
  storeId: z.string().trim().min(1, "Store ID is required"),
  reporterName: z.string().trim().min(2, "Name required").max(100),
  reporterEmail: z.string().trim().email("Valid email required").toLowerCase(),
  reason: z.enum([
    "DOES_NOT_EXIST",
    "FRAUD_MISREPRESENTATION",
    "INAPPROPRIATE_CONTENT",
    "OTHER",
  ]),
  details: z.string().trim().max(1000).optional().default(""),
  images: z.array(z.string()).max(3).optional().default([]),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ReportSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid report submission",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Check store exists
    const store = dbManager.getStoreById(data.storeId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store listing not found" },
        { status: 404 }
      );
    }

    const reportId = `rep_${(await sha256Hex(`${data.storeId}:${Date.now()}:${Math.random()}`)).substring(0, 16)}`;

    const report = dbManager.createReport({
      id: reportId,
      storeId: data.storeId,
      reporterName: data.reporterName,
      reporterEmail: data.reporterEmail,
      reason: data.reason,
      details: data.details,
      images: data.images,
    });

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "LISTING_REPORTED_SAFE_HARBOR",
      data.storeId,
      clientIp,
      `Reported by: ${data.reporterEmail} - Reason: ${data.reason}`
    );

    return NextResponse.json({
      success: true,
      reportId: report.id,
      message:
        "Report logged under RA 11967 Safe Harbor framework. Administrator notified for review.",
    });
  } catch (error) {
    console.error("[API_REPORT_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

