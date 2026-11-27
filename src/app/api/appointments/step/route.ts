import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";
import { VerificationStep } from "@/lib/schemas/appointment";
import { dispatchStoreWebhook } from "@/lib/webhook/dispatcher";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { appointmentId, step } = body;

    const validSteps: VerificationStep[] = ["ARRIVED", "CODE_VERIFIED", "SEATED", "COMPLETED"];
    if (!appointmentId || !validSteps.includes(step)) {
      return NextResponse.json(
        { success: false, error: "Valid appointmentId and step required." },
        { status: 400 }
      );
    }

    const success = dbManager.advanceReservationStep(appointmentId, session.storeId, step);
    if (!success) {
      return NextResponse.json(
        { success: false, error: "Could not advance reservation step." },
        { status: 404 }
      );
    }

    // Webhook notification
    dispatchStoreWebhook(session.storeId, "appointment.step_changed", {
      appointmentId,
      step,
      timestamp: Date.now(),
    }).catch((err) => console.warn("[Webhook] Step dispatch failed:", err));

    return NextResponse.json({
      success: true,
      appointmentId,
      step,
      message: `Reservation step advanced to ${step}.`,
    });
  } catch (error) {
    console.error("[API_APPOINTMENT_STEP_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

