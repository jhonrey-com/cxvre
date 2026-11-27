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
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || undefined;
    const messages = dbManager.listSupportMessages(status);

    return NextResponse.json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error("[API_ADMIN_SUPPORT_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to list support messages" },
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
    const body = await req.json();
    const { messageId, replyText } = body as {
      messageId?: string;
      replyText?: string;
    };

    if (!messageId || !replyText?.trim()) {
      return NextResponse.json(
        { success: false, error: "Message ID and reply text are required" },
        { status: 400 }
      );
    }

    const replied = dbManager.replySupportMessage(messageId, replyText.trim());

    if (replied) {
      dbManager.recordAuditLog(
        "SUPPORT_MESSAGE_REPLIED",
        messageId,
        auth.clientIp,
        "Support ticket replied by admin"
      );
    }

    return NextResponse.json({
      success: replied,
    });
  } catch (error) {
    console.error("[API_ADMIN_SUPPORT_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to reply to support message" },
      { status: 500 }
    );
  }
}
