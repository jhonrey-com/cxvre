import { NextRequest, NextResponse } from "next/server";
import { createPoWChallenge } from "@/lib/security/antiBot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/security/challenge
 * Issues a cookie-free, tracker-free signed SHA-256 Proof-of-Work challenge.
 */
export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get("scope") || "general";
  const challenge = createPoWChallenge(scope);
  return NextResponse.json(
    {
      success: true,
      token: challenge.token,
      nonce: challenge.nonce,
      difficulty: challenge.difficulty,
      issuedAt: challenge.issuedAt,
      expiresAt: challenge.expiresAt,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
