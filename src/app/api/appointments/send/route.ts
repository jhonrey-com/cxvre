import { NextRequest, NextResponse } from "next/server";
import {
  EncryptedAppointmentSubmissionSchema,
  generate16CharReservationCode,
} from "@/lib/schemas/appointment";
import { dbManager } from "@/lib/db";
import { realtimeBus } from "@/lib/realtime/eventBus";
import { emailDispatcher } from "@/lib/email/dispatcher";
import { dispatchStoreWebhook } from "@/lib/webhook/dispatcher";
import { verifyAntiBotSubmission } from "@/lib/security/antiBot";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const antiBot = verifyAntiBotSubmission({
      req,
      scope: "booking",
      storeId: typeof body?.storeId === "string" ? body.storeId : undefined,
      honeypotValue: body?._hpWebsite,
      powHeaderOrValue: typeof body?._pow === "string" ? body._pow : null,
      fallbackToken: typeof body?._fallbackToken === "string" ? body._fallbackToken : null,
      fallbackAnswer: typeof body?._fallbackAnswer === "string" ? body._fallbackAnswer : null,
    });
    if (!antiBot.ok) return antiBot.response;

    // 1. Zod Validation
    const parsed = EncryptedAppointmentSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // 2. Verify Store Exists & Active
    const store = dbManager.getStoreById(data.storeId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store not found" },
        { status: 404 }
      );
    }

    if (store.verificationStatus === "DEACTIVATED") {
      return NextResponse.json(
        {
          success: false,
          error: "This store listing has been deactivated and cannot receive bookings.",
        },
        { status: 403 }
      );
    }

    const feeRequired =
      Boolean(store.reservationFeeEnabled) &&
      (store.reservationFeeAmount ?? 0) > 0 &&
      Boolean(store.reservationFeeQrUrl);

    if (feeRequired && !data.paymentReceiptData) {
      return NextResponse.json(
        {
          success: false,
          error: "Please attach a payment screenshot before submitting this reservation.",
        },
        { status: 400 }
      );
    }

    // 3. Generate or use high-entropy 16-character alphanumeric Reservation Code (CXV-XXXX-XXXX-XXXX)
    const appointmentId =
      data.reservationCode && /^CXV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(data.reservationCode)
        ? data.reservationCode.toUpperCase()
        : generate16CharReservationCode();

    // 4. Store in encrypted reservation buffer (with dual merchant & customer envelope)
    const ephemeralRecord = dbManager.insertEphemeralAppointment({
      id: appointmentId,
      storeId: data.storeId,
      encryptedData: data.encryptedData,
      encryptedKey: data.encryptedKey,
      iv: data.iv,
      consentHash: data.consentHash,
      consentTimestamp: data.consentTimestamp,
      partySize: data.partySize,
      notes: data.notes,
      customerEmail: data.customerEmail,
      ttlHours: 72,
      reserveeEncryptedData: data.reserveeEncryptedData,
      reserveeIv: data.reserveeIv,
      reserveeSalt: data.reserveeSalt,
      verificationStep: "ARRIVED",
      paymentReceiptData: data.paymentReceiptData || undefined,
    });

    // 5. Broadcast in real-time to active merchant dashboard sessions
    realtimeBus.publishAppointment(data.storeId, ephemeralRecord);

    // 6. Dispatch Webhook to Merchant's configured endpoint
    dispatchStoreWebhook(data.storeId, "appointment.created", {
      appointmentId: ephemeralRecord.id,
      storeId: ephemeralRecord.storeId,
      status: ephemeralRecord.status,
      verificationStep: ephemeralRecord.verificationStep,
      partySize: ephemeralRecord.partySize,
      notes: ephemeralRecord.notes,
      createdAt: ephemeralRecord.createdAt,
      expiresAt: ephemeralRecord.expiresAt,
    }).catch((err) => console.warn("[Webhook] Dispatch failed:", err));

    // 7. Optional Autonomous Email Dispatch (Zero plaintext store/server storage)
    if (data.customerEmail) {
      emailDispatcher.sendReservationConfirmation({
        to: data.customerEmail,
        storeName: store.name,
        referenceCode: appointmentId,
        requestedDate: data.requestedDate || new Date().toISOString().split("T")[0],
        requestedTime: data.requestedTime || "18:00",
        partySize: data.partySize || 1,
        address: store.address,
        notes: data.notes,
      }).catch((err) => console.warn("[EmailDispatcher] Reservation confirmation failed:", err));
    }

    // 8. Record Audit Log (Notice: Zero customer PII is logged)
    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "APPOINTMENT_TRANSMITTED_ENCRYPTED",
      ephemeralRecord.id,
      clientIp,
      `Store: ${store.name} (${store.id}) - ConsentHash: ${data.consentHash.substring(0, 12)}...`
    );

    return NextResponse.json({
      success: true,
      appointmentId: ephemeralRecord.id,
      reservationCode: ephemeralRecord.id,
      consentHash: ephemeralRecord.consentHash,
      message: "Encrypted appointment transmitted directly to store dashboard.",
    });
  } catch (error) {
    console.error("[API_APPOINTMENT_SEND_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

