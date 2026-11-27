import { NextRequest, NextResponse } from "next/server";
import {
  dbManager,
  type AdminCaseDepartment,
  type AdminCaseQueueType,
  type AdminCaseStatus,
} from "@/lib/db";
import { resolveAdminActor, verifyAdminAccess } from "@/lib/security/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const { searchParams } = new URL(req.url);
  const queueType = searchParams.get("queueType") as AdminCaseQueueType | null;
  const status = searchParams.get("status") as AdminCaseStatus | null;
  const department = searchParams.get("department") as AdminCaseDepartment | null;
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Math.min(200, Math.max(1, Number(limitParam) || 100)) : 100;

  const cases = dbManager.listAdminCases({
    queueType: queueType || undefined,
    status: status || undefined,
    department: department || undefined,
    limit,
  });

  return NextResponse.json({
    success: true,
    cases,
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
      queueType?: AdminCaseQueueType;
      subject?: string;
      summary?: string;
      department?: AdminCaseDepartment;
      priority?: "NORMAL" | "HIGH" | "URGENT";
      relatedStoreId?: string;
      errorCode?: string;
      assignedTo?: string;
    };

    if (!body.subject?.trim() || !body.summary?.trim()) {
      return NextResponse.json(
        { success: false, error: "Case subject and summary are required." },
        { status: 400 }
      );
    }

    const queueType: AdminCaseQueueType = body.queueType || "IT_ERROR";
    const department: AdminCaseDepartment =
      body.department || (queueType === "IT_ERROR" ? "IT_SUPPORT" : "MODERATION");

    const created = dbManager.createAdminCase({
      queueType,
      subject: body.subject.trim(),
      summary: body.summary.trim(),
      department,
      priority: body.priority || (queueType === "IT_ERROR" ? "HIGH" : "NORMAL"),
      relatedStoreId: body.relatedStoreId,
      errorCode: body.errorCode,
      assignedTo: body.assignedTo,
      createdBy: actor.actorName,
    });

    // Notify IT department channel automatically on IT escalations
    if (department === "IT_SUPPORT" || queueType === "IT_ERROR") {
      dbManager.createAdminChatMessage({
        channel: "#it-alerts",
        senderId: actor.actorId,
        senderName: actor.actorName,
        senderRole: actor.actorRole,
        caseId: created.id,
        message: `[ESCALATED ${created.priority}] ${created.errorCode ? `${created.errorCode} — ` : ""}${created.subject}`,
      });
    }

    dbManager.recordAuditLog(
      "ADMIN_CASE_CREATED",
      created.id,
      auth.clientIp,
      `${actor.actorName} created ${queueType} case (${department}): ${created.subject}`
    );

    return NextResponse.json({ success: true, caseRecord: created });
  } catch (error) {
    console.error("[API_ADMIN_CASES_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to create case." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const actor = resolveAdminActor(auth);
    const body = (await req.json()) as {
      id?: string;
      status?: AdminCaseStatus;
      department?: AdminCaseDepartment;
      priority?: "NORMAL" | "HIGH" | "URGENT";
      assignedTo?: string;
      resolutionNotes?: string;
    };

    if (!body.id) {
      return NextResponse.json(
        { success: false, error: "Case ID is required." },
        { status: 400 }
      );
    }

    const updated = dbManager.updateAdminCase(body.id, {
      status: body.status,
      department: body.department,
      priority: body.priority,
      assignedTo: body.assignedTo,
      resolutionNotes: body.resolutionNotes,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Case not found." },
        { status: 404 }
      );
    }

    dbManager.recordAuditLog(
      "ADMIN_CASE_UPDATED",
      updated.id,
      auth.clientIp,
      `${actor.actorName} updated case ${updated.id} -> ${updated.status} (${updated.department})`
    );

    return NextResponse.json({ success: true, caseRecord: updated });
  } catch (error) {
    console.error("[API_ADMIN_CASES_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update case." },
      { status: 500 }
    );
  }
}

