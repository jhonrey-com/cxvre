import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { normalizeSeatingStatus } from "@/lib/schemas/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/merchant/badge?storeId=...&format=json|svg
 * Lightweight public Embeddable Availability Badge endpoint for merchant external sites.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storeId = searchParams.get("storeId")?.trim();
  const format = searchParams.get("format")?.toLowerCase() === "svg" ? "svg" : "json";

  if (!storeId) {
    return NextResponse.json({ error: "Missing storeId parameter" }, { status: 400 });
  }

  const store = dbManager.getStoreById(storeId);
  if (!store || store.verificationStatus === "DEACTIVATED") {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  const status = store.lifecycleStatus === "PERMANENTLY_CLOSED"
    ? "PERMANENTLY_CLOSED"
    : normalizeSeatingStatus(store.liveSeatingStatus);
  const labelMap: Record<string, { text: string; dot: string }> = {
    AVAILABLE: { text: "Available", dot: "#10b981" },
    LIMITED: { text: "Limited", dot: "#f59e0b" },
    BUSY: { text: "Busy", dot: "#f97316" },
    FULL: { text: "Full", dot: "#ef4444" },
    PERMANENTLY_CLOSED: { text: "Permanently Closed", dot: "#dc2626" },
  };
  const info = labelMap[status] || labelMap.AVAILABLE;

  if (format === "svg") {
    const safeName = store.name.replace(/[<>&"']/g, "").slice(0, 28);
    const width = Math.max(210, 120 + safeName.length * 7);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="32" role="img" aria-label="${safeName} - ${info.text}">
  <rect width="${width}" height="32" rx="16" fill="#1c1917"/>
  <circle cx="16" cy="16" r="4.5" fill="${info.dot}"/>
  <text x="28" y="20" fill="#faf8f5" font-family="system-ui,sans-serif" font-size="11.5" font-weight="600">${safeName} · ${info.text}</text>
</svg>`;
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=30, s-maxage=30",
      },
    });
  }

  return NextResponse.json(
    {
      storeId: store.id,
      name: store.name,
      status,
      label: info.text,
      reservationUnitLabel: store.reservationUnitLabel || "Table",
      updatedAt: store.updatedAt,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=30, s-maxage=30",
      },
    }
  );
}

