import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { authenticateDeveloperApiRequest } from "@/lib/security/developerApiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/merchant/bookings
 * Paginated retrieval of incoming encrypted reservation/seat packets (`limit` capped at 50).
 */
export async function GET(req: NextRequest) {
  const auth = authenticateDeveloperApiRequest(req, "bookings:read");
  if (!auth.ok) return auth.response;

  const { key, store, rateHeaders, release } = auth.context;
  try {
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status");
    const stepFilter = searchParams.get("step");
    const pageParam = parseInt(searchParams.get("page") || "1", 10);
    const limitParam = parseInt(searchParams.get("limit") || "50", 10);
    const includeArchived = searchParams.get("archived") === "true";

    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, limitParam), 50) : 50;

    let appointments = includeArchived
      ? dbManager.getStoreArchivedAppointments(store.id, 100)
      : dbManager.getPendingAppointmentsForStore(store.id);

    if (statusFilter) {
      appointments = appointments.filter((a) => a.status === statusFilter.toUpperCase());
    }
    if (stepFilter) {
      appointments = appointments.filter((a) => a.verificationStep === stepFilter.toUpperCase());
    }

    const total = appointments.length;
    const offset = (page - 1) * limit;
    const paged = appointments.slice(offset, offset + limit);

    return NextResponse.json(
      {
        success: true,
        store: {
          id: store.id,
          name: store.name,
          category: store.category,
          reservationUnitLabel: store.reservationUnitLabel || "Table",
        },
        environment: key.environment,
        pagination: {
          page,
          limit,
          total,
          hasMore: offset + paged.length < total,
        },
        bookings: paged.map((item) => ({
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
    console.error("[GET /api/v1/merchant/bookings]", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: rateHeaders }
    );
  } finally {
    release();
  }
}

