import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { dbManager, type DeveloperApiScope } from "@/lib/db";
import { verifyMerchantSession } from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

const VALID_SCOPES: DeveloperApiScope[] = ["bookings:read", "availability:write", "catalog:read"];

export async function GET(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get("cxvre_merchant_session")?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const keys = dbManager.listMerchantApiKeys(session.storeId);
    return NextResponse.json({
      success: true,
      keys: keys.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        environment: k.environment,
        requestsPerMinute: k.requestsPerMinute,
        dailyQuota: k.dailyQuota,
        scopes: k.scopes,
        ipAllowlist: k.ipAllowlist,
        expiresAt: k.expiresAt,
        createdAt: k.createdAt,
        lastUsedAt: k.lastUsedAt,
        isActive: k.isActive,
      })),
    });
  } catch (err) {
    console.error("[API_KEYS_GET_ERROR]", err);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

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
    const name = String(body.name || "Default Key").slice(0, 50).trim();
    const environment: "test" | "live" = body.environment === "live" ? "live" : "test";

    const rawRpm = Number(body.requestsPerMinute);
    const requestsPerMinute = Number.isFinite(rawRpm)
      ? Math.max(1, Math.min(30, Math.round(rawRpm)))
      : environment === "live"
        ? 30
        : 10;

    const rawQuota = Number(body.dailyQuota);
    const dailyQuota = Number.isFinite(rawQuota)
      ? Math.max(50, Math.min(100000, Math.round(rawQuota)))
      : 5000;

    const requestedScopes: DeveloperApiScope[] = Array.isArray(body.scopes)
      ? (body.scopes as string[]).filter((s): s is DeveloperApiScope =>
          (VALID_SCOPES as string[]).includes(s)
        )
      : ["bookings:read", "availability:write", "catalog:read"];

    const ipAllowlist: string[] = Array.isArray(body.ipAllowlist)
      ? body.ipAllowlist.map((ip: unknown) => String(ip).trim()).filter(Boolean).slice(0, 20)
      : typeof body.ipAllowlist === "string"
        ? body.ipAllowlist.split(/[,\n]+/).map((s: string) => s.trim()).filter(Boolean).slice(0, 20)
        : [];

    const expiresInDays = Number(body.expiresInDays);
    const expiresAt =
      Number.isFinite(expiresInDays) && expiresInDays > 0
        ? Date.now() + expiresInDays * 24 * 60 * 60 * 1000
        : null;

    // Generate high-entropy API key
    const prefix = environment === "live" ? "cxvre_prod_" : "cxvre_test_";
    const randomEntropy = crypto.randomBytes(24).toString("base64url");
    const rawApiKey = `${prefix}${randomEntropy}`;

    // SHA-256 hash for storage
    const keyHash = crypto.createHash("sha256").update(rawApiKey).digest("hex");
    const keyPrefix = rawApiKey.slice(0, 16) + "...";

    const created = dbManager.createMerchantApiKey({
      storeId: session.storeId,
      name,
      keyPrefix,
      keyHash,
      environment,
      requestsPerMinute,
      dailyQuota,
      scopes: requestedScopes.length > 0 ? requestedScopes : ["bookings:read"],
      ipAllowlist,
      expiresAt,
    });

    return NextResponse.json({
      success: true,
      apiKey: {
        id: created.id,
        name: created.name,
        keyPrefix: created.keyPrefix,
        environment: created.environment,
        requestsPerMinute: created.requestsPerMinute,
        dailyQuota: created.dailyQuota,
        scopes: created.scopes,
        ipAllowlist: created.ipAllowlist,
        expiresAt: created.expiresAt,
        createdAt: created.createdAt,
        rawApiKey, // ONLY RETURNED ONCE!
      },
    });
  } catch (err) {
    console.error("[API_KEYS_POST_ERROR]", err);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get("cxvre_merchant_session")?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const keyId = searchParams.get("id");

    if (!keyId) {
      return NextResponse.json({ success: false, error: "API Key ID required" }, { status: 400 });
    }

    dbManager.revokeMerchantApiKey(keyId, session.storeId);
    return NextResponse.json({ success: true, message: "API key revoked" });
  } catch (err) {
    console.error("[API_KEYS_DELETE_ERROR]", err);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
