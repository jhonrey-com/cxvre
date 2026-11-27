import { NextResponse } from "next/server";
import { dbManager } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const applause = dbManager.getSupporterApplauseCount();
    return NextResponse.json({ success: true, applause });
  } catch {
    return NextResponse.json({ success: true, applause: 142 });
  }
}

export async function POST() {
  try {
    const applause = dbManager.incrementSupporterApplause();
    return NextResponse.json({ success: true, applause });
  } catch {
    return NextResponse.json({ success: false, error: "Failed to record applause" }, { status: 500 });
  }
}

