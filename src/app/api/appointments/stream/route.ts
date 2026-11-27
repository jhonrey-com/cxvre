import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { dbManager } from "@/lib/db";
import { realtimeBus } from "@/lib/realtime/eventBus";
import { EphemeralAppointmentRecord } from "@/lib/schemas/appointment";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
} from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storeId = searchParams.get("storeId");

  if (!storeId) {
    return new Response("Missing storeId parameter", { status: 400 });
  }

  // Dual Authentication: Zero-Knowledge Merchant Session OR Scoped Bearer API Key (`bookings:read`)
  const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
  const session = verifyMerchantSession(sessionCookie);
  const authHeader = req.headers.get("authorization");

  let authorizedStoreId: string | null = session?.storeId ?? null;
  if (!authorizedStoreId && authHeader?.startsWith("Bearer ")) {
    const rawKey = authHeader.slice(7).trim();
    if (rawKey.startsWith("cxvre_test_") || rawKey.startsWith("cxvre_prod_")) {
      const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
      const verified = dbManager.verifyMerchantApiKey(keyHash);
      if (verified && verified.key.scopes.includes("bookings:read")) {
        authorizedStoreId = verified.store.id;
      }
    }
  }

  if (!authorizedStoreId) {
    return new Response("Unauthorized: Valid merchant session or bookings:read API key required", {
      status: 401,
    });
  }

  if (authorizedStoreId !== storeId) {
    return new Response("Forbidden: Cannot subscribe to another store's stream", {
      status: 403,
    });
  }

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();

      // Helper to send formatted SSE message
      const sendEvent = (event: string, data: unknown) => {
        const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };

      // 1. Initial Handshake & Flush any pending unacknowledged appointments
      sendEvent("connected", { storeId, timestamp: Date.now() });

      const pending = dbManager.getPendingAppointmentsForStore(storeId);
      for (const appt of pending) {
        sendEvent("appointment", appt);
      }

      // 2. Subscribe to realtime in-memory event bus
      const unsubscribeAppt = realtimeBus.subscribeAppointment(
        storeId,
        (appointment: EphemeralAppointmentRecord) => {
          sendEvent("appointment", appointment);
        }
      );

      const unsubscribeAck = realtimeBus.subscribeAcknowledgement(
        storeId,
        (appointmentId: string) => {
          sendEvent("ack", { appointmentId });
        }
      );

      // 3. Heartbeat ping every 25 seconds to keep connection alive through reverse proxies
      const intervalId = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          clearInterval(intervalId);
        }
      }, 25000);

      // 4. Handle connection close / client disconnect
      req.signal.addEventListener("abort", () => {
        clearInterval(intervalId);
        unsubscribeAppt();
        unsubscribeAck();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // Disables Nginx buffering for instantaneous SSE relay
    },
  });
}

