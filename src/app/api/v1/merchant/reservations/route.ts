import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { authenticateDeveloperApiRequest } from "@/lib/security/developerApiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/merchant/reservations
 * Scoped (`bookings:read`), rate-guarded feed of store reservations.
 */
export async function GET(req: NextRequest) {
  const auth = authenticateDeveloperApiRequest(req, "bookings:read");
  if (!auth.ok) return auth.response;

  const { key, store, rateHeaders, release } = auth.context;
  try {
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status");
    const stepFilter = searchParams.get("step");
    const limitParam = parseInt(searchParams.get("limit") || "50", 10);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, limitParam), 100) : 50;
    const includeArchived = searchParams.get("archived") === "true";

    let appointments = includeArchived
      ? dbManager.getStoreArchivedAppointments(store.id, 30)
      : dbManager.getPendingAppointmentsForStore(store.id);

    if (statusFilter) {
      appointments = appointments.filter((a) => a.status === statusFilter.toUpperCase());
    }

    if (stepFilter) {
      appointments = appointments.filter((a) => a.verificationStep === stepFilter.toUpperCase());
    }

    const sliced = appointments.slice(0, limit);

    return NextResponse.json(
      {
        success: true,
        store: {
          id: store.id,
          name: store.name,
          category: store.category,
        },
        environment: key.environment,
        count: sliced.length,
        reservations: sliced.map((item) => ({
          id: item.id,
          status: item.status,
          verificationStep: item.verificationStep,
          isAcknowledged: item.isAcknowledged,
          partySize: item.partySize,
          notes: item.notes,
          merchantNotes: item.merchantNotes,
          rescheduledDate: item.rescheduledDate,
          rescheduledTime: item.rescheduledTime,
          createdAt: item.createdAt,
          expiresAt: item.expiresAt,
          consentHash: item.consentHash,
          encryptedEnvelope: {
            encryptedData: item.encryptedData,
            encryptedKey: item.encryptedKey,
            iv: item.iv,
          },
        })),
      },
      { status: 200, headers: rateHeaders }
    );
  } catch (error) {
    console.error("[GET /api/v1/merchant/reservations]", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: rateHeaders }
    );
  } finally {
    release();
  }
}
