import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { realtimeBus } from "@/lib/realtime/eventBus";
import { emailDispatcher } from "@/lib/email/dispatcher";
import { z } from "zod";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
} from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

const AckSchema = z.object({
  appointmentId: z.string().trim().min(1, "Appointment ID required"),
  storeId: z.string().trim().min(1, "Store ID required"),
  action: z.enum(["COMPLETE", "RESCHEDULE", "CANCEL", "VERIFY_PAYMENT"]).optional().default("COMPLETE"),
  newDate: z.string().optional(),
  newTime: z.string().optional(),
  notes: z.string().optional(),
  paymentVerified: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = AckSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid acknowledgement payload" },
        { status: 400 }
      );
    }

    const { appointmentId, storeId, action, newDate, newTime, notes, paymentVerified } = parsed.data;

    // Strict Zero-Knowledge Session Authentication
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required" },
        { status: 401 }
      );
    }

    if (session.storeId !== storeId) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Cannot acknowledge another store's appointment" },
        { status: 403 }
      );
    }

    const store = dbManager.getStoreById(storeId);
    const existing = dbManager.getAppointmentByRef(appointmentId);

    if (action === "VERIFY_PAYMENT") {
      const nextVerified = paymentVerified !== undefined ? paymentVerified : !existing?.paymentVerified;
      const updated = dbManager.setAppointmentPaymentVerified(appointmentId, storeId, nextVerified);
      return NextResponse.json({
        success: updated,
        paymentVerified: nextVerified,
        message: nextVerified ? "Payment marked as verified." : "Payment verification cleared.",
      });
    }

    if (action === "RESCHEDULE") {
      dbManager.rescheduleAppointment(appointmentId, storeId, newDate || "", newTime || "", notes);
      realtimeBus.publishAcknowledgement(storeId, appointmentId);

      if (existing?.customerEmail && store) {
        emailDispatcher.sendStatusUpdate({
          to: existing.customerEmail,
          storeName: store.name,
          referenceCode: appointmentId,
          status: "RESCHEDULED",
          rescheduledDate: newDate,
          rescheduledTime: newTime,
          merchantNotes: notes,
        }).catch((err) => console.warn("[EmailDispatcher] Reschedule notify failed:", err));
      }

      return NextResponse.json({
        success: true,
        status: "RESCHEDULED",
        message: "Appointment successfully rescheduled.",
      });
    }

    if (action === "CANCEL") {
      dbManager.updateAppointmentStatus(appointmentId, storeId, "CANCELLED", notes);
      realtimeBus.publishAcknowledgement(storeId, appointmentId);

      if (existing?.customerEmail && store) {
        emailDispatcher.sendStatusUpdate({
          to: existing.customerEmail,
          storeName: store.name,
          referenceCode: appointmentId,
          status: "CANCELLED",
          merchantNotes: notes,
        }).catch((err) => console.warn("[EmailDispatcher] Cancel notify failed:", err));
      }

      return NextResponse.json({
        success: true,
        status: "CANCELLED",
        message: "Appointment cancelled.",
      });
    }

    // Default: Mark as Completed
    const acknowledged = dbManager.acknowledgeAppointment(appointmentId, storeId);
    realtimeBus.publishAcknowledgement(storeId, appointmentId);

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "APPOINTMENT_ACKNOWLEDGED_COMPLETED",
      appointmentId,
      clientIp,
      `Store: ${storeId} completed visit for appointment`
    );

    return NextResponse.json({
      success: true,
      acknowledged,
      message: "Visit marked as completed.",
    });
  } catch (error) {
    console.error("[API_APPOINTMENT_ACK_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

