import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbManager } from "@/lib/db";
import { FEEDBACK_IMAGE_LIMITS, validateImageDataUrl } from "@/lib/security/imageValidation";
import { verifyAntiBotSubmission } from "@/lib/security/antiBot";

export const dynamic = "force-dynamic";

const FeedbackSchema = z.object({
  feedbackType: z.enum([
    "FEATURE_REQUEST",
    "CHANGE_RECOMMENDATION",
    "BUG_REPORT",
    "GENERAL_APPRECIATION",
  ]),
  subject: z.string().trim().min(3, "Please enter a brief subject.").max(140),
  description: z.string().trim().min(10, "Please share a bit more detail.").max(3000),
  affectedPage: z.string().trim().max(180).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(120)
    .optional()
    .or(z.literal("")),
  attachments: z
    .array(z.string().trim().max(4_500_000))
    .max(3, "You can attach up to 3 screenshots.")
    .optional()
    .default([]),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const antiBot = verifyAntiBotSubmission({
      req,
      scope: "feedback",
      honeypotValue: body?._hpWebsite,
      powHeaderOrValue: typeof body?._pow === "string" ? body._pow : null,
      fallbackToken: typeof body?._fallbackToken === "string" ? body._fallbackToken : null,
      fallbackAnswer: typeof body?._fallbackAnswer === "string" ? body._fallbackAnswer : null,
    });
    if (!antiBot.ok) return antiBot.response;

    const parsed = FeedbackSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Please complete required fields.",
        },
        { status: 400 }
      );
    }

    const validatedAttachments: string[] = [];
    let totalBytes = 0;
    for (const rawAttachment of parsed.data.attachments) {
      if (!rawAttachment) continue;
      const result = validateImageDataUrl(rawAttachment, FEEDBACK_IMAGE_LIMITS);
      if (!result.valid || !result.dataUrl || !result.byteLength) {
        return NextResponse.json(
          {
            success: false,
            error: result.error || "Invalid feedback screenshot attachment.",
          },
          { status: 400 }
        );
      }
      totalBytes += result.byteLength;
      if (totalBytes > 9 * 1024 * 1024) {
        return NextResponse.json(
          {
            success: false,
            error: "Combined screenshot size exceeds the 9MB total limit.",
          },
          { status: 400 }
        );
      }
      validatedAttachments.push(result.dataUrl);
    }

    const record = dbManager.createPlatformFeedback({
      feedbackType: parsed.data.feedbackType,
      subject: parsed.data.subject,
      description: parsed.data.description,
      affectedPage: parsed.data.affectedPage || undefined,
      email: parsed.data.email || undefined,
      attachments: validatedAttachments,
    });

    // Also route Bug Reports / Change Recommendations straight into Admin Case Queues
    if (
      parsed.data.feedbackType === "BUG_REPORT" ||
      parsed.data.feedbackType === "CHANGE_RECOMMENDATION"
    ) {
      dbManager.createAdminCase({
        queueType: "FEEDBACK_BUG",
        subject: `[Feedback] ${parsed.data.subject}`,
        summary: `${parsed.data.description}${parsed.data.affectedPage ? ` (Page: ${parsed.data.affectedPage})` : ""}`,
        department: parsed.data.feedbackType === "BUG_REPORT" ? "IT_SUPPORT" : "MODERATION",
        priority: parsed.data.feedbackType === "BUG_REPORT" ? "HIGH" : "NORMAL",
        createdBy: parsed.data.email || "public-feedback",
      });
    }

    return NextResponse.json(
      {
        success: true,
        feedbackId: record.id,
        hasEmail: Boolean(record.email),
        message: "Thank you for helping improve CXVRE.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/feedback]", err);
    return NextResponse.json(
      { success: false, error: "Could not save feedback right now." },
      { status: 500 }
    );
  }
}
