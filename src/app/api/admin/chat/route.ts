import { NextRequest, NextResponse } from "next/server";
import { dbManager, type AdminChatRetention } from "@/lib/db";
import { resolveAdminActor, verifyAdminAccess } from "@/lib/security/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_RETENTION: AdminChatRetention[] = ["24h", "7d", "30d", "disabled"];

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const actor = resolveAdminActor(auth);
  const { searchParams } = new URL(req.url);
  const channel = searchParams.get("channel") || undefined;
  const caseId = searchParams.get("caseId") || undefined;
  const dmWith = searchParams.get("dmWith") || undefined;

  const messages = dbManager.listAdminChatMessages({
    channel: dmWith || caseId ? undefined : channel || "#general-ops",
    caseId,
    dmActorA: dmWith ? actor.actorId : undefined,
    dmActorB: dmWith || undefined,
    limit: 120,
  });

  return NextResponse.json({
    success: true,
    messages,
    retention: dbManager.getAdminChatRetention(),
    actor,
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const actor = resolveAdminActor(auth);
    const body = (await req.json()) as {
      channel?: string;
      recipientId?: string;
      caseId?: string;
      mentions?: string[];
      message?: string;
      action?: "PURGE_EXPIRED";
    };

    if (body.action === "PURGE_EXPIRED") {
      const purgedCount = dbManager.purgeExpiredAdminChat();
      return NextResponse.json({ success: true, purgedCount });
    }

    if (!body.message?.trim()) {
      return NextResponse.json(
        { success: false, error: "Message text cannot be empty." },
        { status: 400 }
      );
    }

    const parsedMentions = Array.from(
      new Set([
        ...(body.mentions || []),
        ...Array.from(body.message.matchAll(/@([a-zA-Z0-9_.-]+)/g)).map((m) => m[1]),
      ])
    );

    const record = dbManager.createAdminChatMessage({
      channel: body.recipientId ? "dm" : body.caseId ? "case-thread" : body.channel || "#general-ops",
      senderId: actor.actorId,
      senderName: actor.actorName,
      senderRole: actor.actorRole,
      recipientId: body.recipientId,
      caseId: body.caseId,
      mentions: parsedMentions.length > 0 ? parsedMentions : undefined,
      message: body.message.trim(),
    });

    return NextResponse.json({ success: true, message: record });
  } catch (error) {
    console.error("[API_ADMIN_CHAT_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to post chat message." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const actor = resolveAdminActor(auth);
  if (!actor.isOwner && actor.actorRole !== "SUPER_ADMIN") {
    return NextResponse.json(
      { success: false, error: "Only Platform Owner or Super Admin can change retention policy." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as { retention?: AdminChatRetention };
    if (!body.retention || !ALLOWED_RETENTION.includes(body.retention)) {
      return NextResponse.json(
        { success: false, error: "Invalid retention policy." },
        { status: 400 }
      );
    }

    dbManager.setAdminChatRetention(body.retention);
    const purgedCount = dbManager.purgeExpiredAdminChat();

    dbManager.recordAuditLog(
      "ADMIN_CHAT_RETENTION_UPDATED",
      actor.actorId,
      auth.clientIp,
      `${actor.actorName} updated admin chat retention to ${body.retention} (purged ${purgedCount} messages)`
    );

    return NextResponse.json({
      success: true,
      retention: body.retention,
      purgedCount,
    });
  } catch (error) {
    console.error("[API_ADMIN_CHAT_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update retention setting." },
      { status: 500 }
    );
  }
}

