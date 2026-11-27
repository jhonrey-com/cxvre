import { NextRequest, NextResponse } from "next/server";
import { CustomerManageAppointmentSchema } from "@/lib/schemas/appointment";
import { dbManager } from "@/lib/db";
import { emailDispatcher } from "@/lib/email/dispatcher";
import { dispatchStoreWebhook } from "@/lib/webhook/dispatcher";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ref = searchParams.get("ref");

    if (!ref || ref.trim().length < 4) {
      return NextResponse.json(
        { success: false, error: "Valid reservation reference code required." },
        { status: 400 }
      );
    }

    const appointment = dbManager.getAppointmentByRef(ref.trim());
    if (!appointment) {
      return NextResponse.json(
        { success: false, error: "No reservation found with that reference code." },
        { status: 404 }
      );
    }

    const store = dbManager.getStoreById(appointment.storeId);

    return NextResponse.json({
      success: true,
      reservation: {
        id: appointment.id,
        storeId: appointment.storeId,
        storeName: store?.name || "Local Establishment",
        storeAddress: store?.address || "",
        storePhone: store?.phone || "",
        status: appointment.status || "PENDING",
        verificationStep: appointment.verificationStep || "ARRIVED",
        rescheduledDate: appointment.rescheduledDate,
        rescheduledTime: appointment.rescheduledTime,
        partySize: appointment.partySize,
        notes: appointment.notes,
        merchantNotes: appointment.merchantNotes,
        createdAt: appointment.createdAt,
        expiresAt: appointment.expiresAt,
        reserveeEncryptedData: appointment.reserveeEncryptedData,
        reserveeIv: appointment.reserveeIv,
        reserveeSalt: appointment.reserveeSalt,
        hasPaymentReceipt: Boolean(appointment.paymentReceiptData),
        paymentVerified: Boolean(appointment.paymentVerified),
      },
    });
  } catch (error) {
    console.error("[API_APPOINTMENT_LOOKUP_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CustomerManageAppointmentSchema.safeParse(body);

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

    const { referenceCode, action, cancellationReason, requestedDate, requestedTime, partySize, notes } =
      parsed.data;

    const appointment = dbManager.getAppointmentByRef(referenceCode);
    if (!appointment) {
      return NextResponse.json(
        { success: false, error: "Reservation not found." },
        { status: 404 }
      );
    }

    const store = dbManager.getStoreById(appointment.storeId);

    if (action === "CANCEL") {
      dbManager.cancelAppointment(referenceCode, cancellationReason || "Cancelled by customer");

      dispatchStoreWebhook(appointment.storeId, "appointment.cancelled", {
        appointmentId: referenceCode,
        storeId: appointment.storeId,
        status: "CANCELLED",
        cancellationReason: cancellationReason || "Cancelled by customer",
      }).catch((err) => console.warn("[Webhook] Cancel dispatch failed:", err));

      if (appointment.customerEmail && store) {
        emailDispatcher.sendStatusUpdate({
          to: appointment.customerEmail,
          storeName: store.name,
          referenceCode,
          status: "CANCELLED",
          merchantNotes: cancellationReason,
        }).catch((err) => console.warn("[EmailDispatcher] cancellation update failed:", err));
      }

      return NextResponse.json({
        success: true,
        message: "Your reservation has been cancelled.",
        status: "CANCELLED",
      });
    }

    if (action === "UPDATE_DETAILS") {
      dbManager.customerUpdateAppointment(referenceCode, {
        partySize,
        notes,
        requestedDate,
        requestedTime,
      });

      dispatchStoreWebhook(appointment.storeId, "appointment.updated", {
        appointmentId: referenceCode,
        storeId: appointment.storeId,
        partySize,
        notes,
        requestedDate,
        requestedTime,
      }).catch((err) => console.warn("[Webhook] Update dispatch failed:", err));

      if (appointment.customerEmail && store) {
        emailDispatcher.sendStatusUpdate({
          to: appointment.customerEmail,
          storeName: store.name,
          referenceCode,
          status: "RESCHEDULED",
          rescheduledDate: requestedDate,
          rescheduledTime: requestedTime,
          merchantNotes: notes,
        }).catch((err) => console.warn("[EmailDispatcher] update status failed:", err));
      }

      return NextResponse.json({
        success: true,
        message: "Reservation details updated.",
      });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[API_APPOINTMENT_MANAGE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

