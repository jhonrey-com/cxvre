import crypto from "node:crypto";
import { dbManager } from "../db";

/**
 * Checks whether an IP or hostname is private/loopback/reserved to prevent SSRF.
 */
export function isPrivateOrReservedIp(host: string): boolean {
  const cleanHost = host.replace(/[\[\]]/g, "").trim().toLowerCase();

  if (
    cleanHost === "localhost" ||
    cleanHost === "127.0.0.1" ||
    cleanHost === "::1" ||
    cleanHost === "0.0.0.0"
  ) {
    return true;
  }

  // Check IPv4 Private Ranges
  // 10.0.0.0 - 10.255.255.255
  // 172.16.0.0 - 172.31.255.255
  // 192.168.0.0 - 192.168.255.255
  // 169.254.0.0 - 169.254.255.255 (Link-local)
  const ipv4Match = cleanHost.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const oct1 = parseInt(ipv4Match[1], 10);
    const oct2 = parseInt(ipv4Match[2], 10);

    if (oct1 === 10) return true;
    if (oct1 === 172 && oct2 >= 16 && oct2 <= 31) return true;
    if (oct1 === 192 && oct2 === 168) return true;
    if (oct1 === 169 && oct2 === 254) return true;
    if (oct1 === 127) return true;
    if (oct1 === 0) return true;
  }

  // IPv6 ULA (fc00::/7) or Link-local (fe80::/10)
  if (cleanHost.startsWith("fc") || cleanHost.startsWith("fd") || cleanHost.startsWith("fe80")) {
    return true;
  }

  return false;
}

/**
 * Dispatches an event payload to all active webhooks registered for a store.
 * Signatures are calculated using HMAC-SHA256.
 */
export async function dispatchStoreWebhook(
  storeId: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const webhooks = dbManager.getActiveStoreWebhooks(storeId);
    if (!webhooks || webhooks.length === 0) return;

    const matching = webhooks.filter((w) => w.events.includes("*") || w.events.includes(event));
    if (matching.length === 0) return;

    const timestamp = Date.now();
    const eventBody = JSON.stringify({
      id: "evt_" + timestamp + "_" + Math.random().toString(36).slice(2, 7),
      event,
      storeId,
      createdAt: timestamp,
      data: payload,
    });

    const isDev = process.env.NODE_ENV !== "production";

    for (const webhook of matching) {
      try {
        const url = new URL(webhook.targetUrl);

        // SSRF Guard: always block private/loopback IPs unless explicitly opted in for local testing
        if (process.env.ALLOW_LOCAL_WEBHOOKS !== "true" && isPrivateOrReservedIp(url.hostname)) {
          dbManager.recordAuditLog(
            "WEBHOOK_SSRF_BLOCKED",
            storeId,
            "127.0.0.1",
            `Blocked private/reserved webhook host: ${url.hostname}`
          );
          continue;
        }

        const signature = crypto
          .createHmac("sha256", webhook.secretKey)
          .update(eventBody)
          .digest("hex");

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);

        fetch(webhook.targetUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CXVRE-Event": event,
            "X-CXVRE-Timestamp": String(timestamp),
            "X-CXVRE-Signature": signature,
            "User-Agent": "CXVRE-Webhook-Relay/1.0",
          },
          body: eventBody,
          signal: controller.signal,
        })
          .then((res) => {
            clearTimeout(timeout);
            if (!res.ok) {
              console.warn(`[Webhook] Target ${webhook.targetUrl} responded with status ${res.status}`);
            }
          })
          .catch((err) => {
            clearTimeout(timeout);
            console.warn(`[Webhook] Delivery failed to ${webhook.targetUrl}:`, err.message);
          });
      } catch (err) {
        console.warn(`[Webhook] Failed processing target:`, err);
      }
    }
  } catch (err) {
    console.error("[WebhookDispatcher] Error dispatching webhook:", err);
  }
}

