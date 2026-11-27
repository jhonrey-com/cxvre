import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { resolveAdminActor, verifyAdminAccess } from "@/lib/security/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const feedback = dbManager.listPlatformFeedback(100);
  return NextResponse.json({ success: true, feedback });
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
      status?: "OPEN" | "TRIAGED" | "RESOLVED";
      createCase?: boolean;
    };

    if (!body.id || !body.status) {
      return NextResponse.json(
        { success: false, error: "Feedback ID and status are required." },
        { status: 400 }
      );
    }

    const ok = dbManager.updatePlatformFeedbackStatus(body.id, body.status);
    if (!ok) {
      return NextResponse.json(
        { success: false, error: "Feedback entry not found." },
        { status: 404 }
      );
    }

    let createdCaseId: string | undefined;
    if (body.createCase) {
      const target = dbManager.listPlatformFeedback(200).find((f) => f.id === body.id);
      if (target) {
        const created = dbManager.createAdminCase({
          queueType: "FEEDBACK_BUG",
          subject: `[Feedback] ${target.subject}`,
          summary: `${target.description}${target.affectedPage ? ` (Page: ${target.affectedPage})` : ""}`,
          department: target.feedbackType === "BUG_REPORT" ? "IT_SUPPORT" : "MODERATION",
          priority: target.feedbackType === "BUG_REPORT" ? "HIGH" : "NORMAL",
          createdBy: actor.actorName,
        });
        createdCaseId = created.id;
      }
    }

    return NextResponse.json({
      success: true,
      status: body.status,
      createdCaseId,
    });
  } catch (error) {
    console.error("[API_ADMIN_FEEDBACK_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to triage feedback entry." },
      { status: 500 }
    );
  }
}

