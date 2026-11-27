import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAccess } from "@/lib/security/adminAuth";
import { dbManager } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const stats = dbManager.getTelemetryStats();
    const cityStats = dbManager.listCitySearchStats();
    return NextResponse.json({
      success: true,
      stats,
      cityStats,
    });
  } catch (error) {
    console.error("[API_ADMIN_TELEMETRY_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch telemetry stats" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: "pin" | "reset";
      cityName?: string;
      isPinned?: boolean;
    };

    const city = body.cityName?.trim();
    if (!city) {
      return NextResponse.json(
        { success: false, error: "cityName is required" },
        { status: 400 }
      );
    }

    if (body.action === "reset") {
      dbManager.resetCitySearchStat(city);
      dbManager.recordAuditLog(
        "CITY_SEARCH_STAT_RESET",
        city,
        auth.clientIp,
        `Reset search counter for ${city}`
      );
    } else {
      const nextPinned = body.isPinned !== undefined ? Boolean(body.isPinned) : true;
      dbManager.pinCitySearchStat(city, nextPinned);
      dbManager.recordAuditLog(
        "CITY_SEARCH_STAT_PINNED",
        city,
        auth.clientIp,
        `${nextPinned ? "Pinned" : "Unpinned"} ${city} in discovery city chips`
      );
    }

    return NextResponse.json({
      success: true,
      cityStats: dbManager.listCitySearchStats(),
    });
  } catch (error) {
    console.error("[API_ADMIN_TELEMETRY_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update city telemetry" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const city = req.nextUrl.searchParams.get("city")?.trim();
    if (!city) {
      return NextResponse.json(
        { success: false, error: "city query parameter is required" },
        { status: 400 }
      );
    }

    dbManager.resetCitySearchStat(city);
    dbManager.recordAuditLog(
      "CITY_SEARCH_STAT_RESET",
      city,
      auth.clientIp,
      `Cleared search stats for ${city}`
    );

    return NextResponse.json({
      success: true,
      cityStats: dbManager.listCitySearchStats(),
    });
  } catch (error) {
    console.error("[API_ADMIN_TELEMETRY_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to clear city search stats" },
      { status: 500 }
    );
  }
}

