import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { resolveAdminActor, verifyAdminAccess } from "@/lib/security/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const actor = resolveAdminActor(auth);
  const activeShift = dbManager.getActiveStaffShift(actor.actorId);
  const shifts = dbManager.listStaffShifts(60);

  return NextResponse.json({
    success: true,
    activeShift,
    shifts,
    actor,
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const actor = resolveAdminActor(auth);
    const body = (await req.json()) as { action?: "CLOCK_IN" | "CLOCK_OUT"; notes?: string };

    if (body.action === "CLOCK_IN") {
      const shift = dbManager.clockInStaff(
        actor.actorId,
        actor.actorName,
        actor.actorRole,
        body.notes
      );
      dbManager.recordAuditLog(
        "ADMIN_SHIFT_CLOCK_IN",
        shift.id,
        auth.clientIp,
        `${actor.actorName} (${actor.actorRole}) clocked in`
      );
      return NextResponse.json({
        success: true,
        activeShift: shift,
        shifts: dbManager.listStaffShifts(60),
      });
    }

    if (body.action === "CLOCK_OUT") {
      const shift = dbManager.clockOutStaff(actor.actorId, body.notes);
      dbManager.recordAuditLog(
        "ADMIN_SHIFT_CLOCK_OUT",
        shift?.id || actor.actorId,
        auth.clientIp,
        `${actor.actorName} (${actor.actorRole}) clocked out`
      );
      return NextResponse.json({
        success: true,
        activeShift: null,
        lastShift: shift,
        shifts: dbManager.listStaffShifts(60),
      });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action. Use CLOCK_IN or CLOCK_OUT." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[API_ADMIN_SHIFTS_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to record shift status." },
      { status: 500 }
    );
  }
}

