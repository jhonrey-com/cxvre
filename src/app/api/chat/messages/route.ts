import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PostChatMessageSchema = z.object({
  reservationCode: z.string().min(6).max(32),
  storeId: z.string().min(1).max(128),
  senderRole: z.enum(["CUSTOMER", "MERCHANT"]),
  ciphertext: z.string().min(1).max(16384),
  iv: z.string().min(8).max(256),
});

export async function GET(req: NextRequest) {
  try {
    const code = req.nextUrl.searchParams.get("code") || "";
    const sinceParam = req.nextUrl.searchParams.get("since") || "0";
    const since = Math.max(0, Number(sinceParam) || 0);

    if (!code.trim()) {
      return NextResponse.json(
        { success: false, error: "Missing reservation code" },
        { status: 400 }
      );
    }

    const messages = dbManager.getChatMessages(code, since);
    return NextResponse.json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error("[GET /api/chat/messages]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PostChatMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid chat message payload", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { reservationCode, storeId, senderRole, ciphertext, iv } = parsed.data;

    if (senderRole === "MERCHANT") {
      const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
      const session = verifyMerchantSession(sessionCookie);
      if (!session || session.storeId !== storeId) {
        return NextResponse.json(
          { success: false, error: "Unauthorized merchant chat sender" },
          { status: 401 }
        );
      }
    }

    const message = dbManager.saveChatMessage({
      id: `msg_${crypto.randomUUID()}`,
      reservationCode,
      storeId,
      senderRole,
      ciphertext,
      iv,
    });

    return NextResponse.json({
      success: true,
      message,
    });
  } catch (error) {
    console.error("[POST /api/chat/messages]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

