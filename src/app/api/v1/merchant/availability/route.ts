import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbManager } from "@/lib/db";
import { LiveSeatingStatusEnum } from "@/lib/schemas/store";
import { authenticateDeveloperApiRequest } from "@/lib/security/developerApiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AvailabilityPatchSchema = z.object({
  liveSeatingStatus: LiveSeatingStatusEnum,
  customSeatingNote: z.string().trim().max(200).optional(),
  reservationUnitLabel: z.string().trim().max(60).optional(),
});

/**
 * PATCH /api/v1/merchant/availability
 * Programmatic endpoint for merchant POS terminals or websites to update live seat/slot availability.
 */
export async function PATCH(req: NextRequest) {
  const auth = authenticateDeveloperApiRequest(req, "availability:write");
  if (!auth.ok) return auth.response;

  const { store, rateHeaders, release } = auth.context;
  try {
    const rawBody = await req.text();
    if (rawBody.length > 4096) {
      return NextResponse.json(
        { error: "Payload Too Large", message: "Request body cannot exceed 4KB." },
        { status: 413, headers: rateHeaders }
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Bad Request", message: "Valid JSON payload required." },
        { status: 400, headers: rateHeaders }
      );
    }

    const parsed = AvailabilityPatchSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation Error", issues: parsed.error.issues },
        { status: 400, headers: rateHeaders }
      );
    }

    const updated = dbManager.updateStoreDetails(store.id, {
      liveSeatingStatus: parsed.data.liveSeatingStatus,
      customSeatingNote: parsed.data.customSeatingNote,
      reservationUnitLabel: parsed.data.reservationUnitLabel,
    });

    return NextResponse.json(
      {
        success: true,
        store: {
          id: store.id,
          name: store.name,
          liveSeatingStatus: updated?.liveSeatingStatus ?? parsed.data.liveSeatingStatus,
          customSeatingNote: updated?.customSeatingNote ?? parsed.data.customSeatingNote,
          reservationUnitLabel: updated?.reservationUnitLabel ?? store.reservationUnitLabel ?? "Table",
          updatedAt: Date.now(),
        },
      },
      { status: 200, headers: rateHeaders }
    );
  } catch (error) {
    console.error("[PATCH /api/v1/merchant/availability]", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: rateHeaders }
    );
  } finally {
    release();
  }
}

