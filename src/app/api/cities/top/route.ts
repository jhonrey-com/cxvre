import { NextResponse } from "next/server";
import { dbManager } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_FALLBACK_CITIES = [
  "Cebu City",
  "Makati",
  "Taguig",
  "Panglao",
  "Davao City",
  "Siargao",
];

/**
 * GET /api/cities/top
 * Returns the top 6 most searched Philippine cities in production, falling back gracefully
 * to major Philippine hubs when counts are initializing.
 */
export async function GET() {
  try {
    const isProd = process.env.NODE_ENV === "production";
    if (!isProd) {
      return NextResponse.json({
        success: true,
        source: "fallback",
        cities: DEFAULT_FALLBACK_CITIES.map((cityName) => ({ cityName, searchCount: 0 })),
      });
    }

    const stats = dbManager.getTopSearchedCities(6);
    if (stats.length < 6) {
      const existing = new Set(stats.map((s) => s.cityName.toLowerCase()));
      for (const fallback of DEFAULT_FALLBACK_CITIES) {
        if (stats.length >= 6) break;
        if (!existing.has(fallback.toLowerCase())) {
          stats.push({ cityName: fallback, searchCount: 0 });
        }
      }
    }

    return NextResponse.json({
      success: true,
      source: "dynamic",
      cities: stats.slice(0, 6),
    });
  } catch (error) {
    console.error("[GET /api/cities/top]", error);
    return NextResponse.json({
      success: true,
      source: "fallback",
      cities: DEFAULT_FALLBACK_CITIES.map((cityName) => ({ cityName, searchCount: 0 })),
    });
  }
}

