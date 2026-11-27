import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbManager } from "@/lib/db";
import { verifyAdminAccess } from "@/lib/security/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpsertPolicySchema = z.object({
  slug: z.enum(["privacy", "terms", "cookies", "safety"]),
  title: z.string().min(3).max(160),
  effectiveDate: z.string().min(4).max(64),
  sections: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        title: z.string().min(2).max(160),
        body: z.string().min(10).max(10000),
      })
    )
    .min(1)
    .max(30),
});

export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get("slug");
    if (slug) {
      const policy = dbManager.getSitePolicy(slug);
      return NextResponse.json({ success: true, policy });
    }
    const policies = dbManager.getAllSitePolicies();
    return NextResponse.json({ success: true, policies });
  } catch (error) {
    console.error("[GET /api/policies]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = await req.json();
    const parsed = UpsertPolicySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid policy payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const saved = dbManager.upsertSitePolicy(parsed.data);
    dbManager.recordAuditLog(
      "ADMIN_POLICY_PUBLISHED",
      parsed.data.slug,
      auth.clientIp || "127.0.0.1",
      `Effective Date: ${parsed.data.effectiveDate}`
    );

    return NextResponse.json({
      success: true,
      policy: saved,
    });
  } catch (error) {
    console.error("[POST /api/policies]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

