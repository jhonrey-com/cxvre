import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { dbManager } from "@/lib/db";
import { verifyMerchantSession } from "@/lib/security/sessions";
import { dispatchStoreWebhook, isPrivateOrReservedIp } from "@/lib/webhook/dispatcher";

export const dynamic = "force-dynamic";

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

    const webhooks = dbManager.listMerchantWebhooks(session.storeId);
    return NextResponse.json({
      success: true,
      webhooks: webhooks.map((w) => ({
        id: w.id,
        targetUrl: w.targetUrl,
        events: w.events,
        isActive: w.isActive,
        createdAt: w.createdAt,
        updatedAt: w.updatedAt,
      })),
    });
  } catch (err) {
    console.error("[WEBHOOKS_GET_ERROR]", err);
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

    // Check for test action
    if (body.action === "test") {
      const targetUrl = String(body.targetUrl || "").trim();
      if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
        return NextResponse.json({ success: false, error: "Valid HTTP/HTTPS URL required" }, { status: 400 });
      }

      await dispatchStoreWebhook(session.storeId, "test.ping", {
        message: "Hello from CXVRE Webhook Test!",
        timestamp: Date.now(),
      });

      return NextResponse.json({ success: true, message: "Test webhook event dispatched." });
    }

    const targetUrl = String(body.targetUrl || "").trim();
    if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
      return NextResponse.json(
        { success: false, error: "Target URL must begin with http:// or https://" },
        { status: 400 }
      );
    }

    // SSRF Check in production
    if (process.env.NODE_ENV === "production") {
      try {
        const urlObj = new URL(targetUrl);
        if (isPrivateOrReservedIp(urlObj.hostname)) {
          return NextResponse.json(
            { success: false, error: "Private or internal IP addresses are not permitted as webhook endpoints." },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json({ success: false, error: "Invalid URL structure." }, { status: 400 });
      }
    }

    const events = Array.isArray(body.events) && body.events.length > 0 ? body.events : ["*"];
    const secretKey = "whsec_" + crypto.randomBytes(24).toString("hex");

    const webhook = dbManager.createMerchantWebhook({
      storeId: session.storeId,
      targetUrl,
      secretKey,
      events,
    });

    return NextResponse.json({
      success: true,
      webhook: {
        id: webhook.id,
        targetUrl: webhook.targetUrl,
        secretKey: webhook.secretKey, // Returned once so merchant can configure HMAC verification
        events: webhook.events,
        createdAt: webhook.createdAt,
      },
    });
  } catch (err) {
    console.error("[WEBHOOKS_POST_ERROR]", err);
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
    const webhookId = searchParams.get("id");

    if (!webhookId) {
      return NextResponse.json({ success: false, error: "Webhook ID required" }, { status: 400 });
    }

    dbManager.deleteMerchantWebhook(webhookId, session.storeId);
    return NextResponse.json({ success: true, message: "Webhook deleted" });
  } catch (err) {
    console.error("[WEBHOOKS_DELETE_ERROR]", err);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

