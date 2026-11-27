import { NextRequest, NextResponse } from "next/server";
import { authenticateDeveloperApiRequest } from "@/lib/security/developerApiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/merchant/catalog
 * Read-only structured or visual catalog feed gated by `catalog:read`.
 */
export async function GET(req: NextRequest) {
  const auth = authenticateDeveloperApiRequest(req, "catalog:read");
  if (!auth.ok) return auth.response;

  const { store, rateHeaders, release } = auth.context;
  try {
    return NextResponse.json(
      {
        success: true,
        store: {
          id: store.id,
          name: store.name,
          category: store.category,
          liveSeatingStatus: store.liveSeatingStatus || "AVAILABLE",
          customSeatingNote: store.customSeatingNote,
          reservationUnitLabel: store.reservationUnitLabel || "Table",
        },
        catalog: {
          enabled: store.catalogEnabled ?? true,
          title: store.catalogTitle || "Menu & Services",
          mode: store.menuMode || "STRUCTURED",
          status: store.menuStatus || "PUBLISHED",
          sections: store.menuSections || [],
          visualImages: store.visualMenuImages || [],
        },
      },
      { status: 200, headers: rateHeaders }
    );
  } finally {
    release();
  }
}

