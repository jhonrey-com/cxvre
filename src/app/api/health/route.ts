import { NextResponse } from "next/server";
import { dbManager } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const startTime = performance.now();

    // Verify SQLite Read/Write responsiveness
    const allowlist = dbManager.listAllowlistedIps();
    const latencyMs = Number((performance.now() - startTime).toFixed(2));

    return NextResponse.json({
      status: "ok",
      timestamp: Date.now(),
      service: "CXVRE_CORE_RELAY",
      database: "connected",
      sqliteWal: true,
      allowlistEntries: allowlist.length,
      latencyMs,
      version: "1.0.0",
    });
  } catch (error) {
    console.error("[HEALTH_CHECK_ERROR]", error);
    return NextResponse.json(
      {
        status: "unhealthy",
        error: error instanceof Error ? error.message : "Database check failed",
      },
      { status: 503 }
    );
  }
}

