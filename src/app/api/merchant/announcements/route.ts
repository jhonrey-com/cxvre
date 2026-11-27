import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyAdminAccess } from "@/lib/security/adminAuth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const announcements = dbManager.getActiveAnnouncements();
    return NextResponse.json({
      success: true,
      announcements,
    });
  } catch (error) {
    console.error("[API_MERCHANT_ANNOUNCEMENTS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to load platform announcements" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  // Only authorized administrators may publish platform announcements
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = await req.json();
    const { title, content, category } = body as {
      title?: string;
      content?: string;
      category?: "MAINTENANCE" | "SECURITY" | "COMPLIANCE" | "FEATURE" | "UPDATE";
    };

    if (!title?.trim() || !content?.trim()) {
      return NextResponse.json(
        { success: false, error: "Title and content are required" },
        { status: 400 }
      );
    }

    const ann = dbManager.createPlatformAnnouncement(
      title.trim(),
      content.trim(),
      category || "UPDATE"
    );

    dbManager.recordAuditLog(
      "PLATFORM_ANNOUNCEMENT_CREATED",
      ann.id,
      auth.clientIp,
      `Published announcement: ${ann.title}`
    );

    return NextResponse.json({
      success: true,
      announcement: ann,
    });
  } catch (error) {
    console.error("[API_MERCHANT_ANNOUNCEMENTS_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to create announcement" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Announcement id is required" },
        { status: 400 }
      );
    }

    const removed = dbManager.deactivatePlatformAnnouncement(id);
    if (!removed) {
      return NextResponse.json(
        { success: false, error: "Announcement not found" },
        { status: 404 }
      );
    }

    dbManager.recordAuditLog(
      "PLATFORM_ANNOUNCEMENT_ARCHIVED",
      id,
      auth.clientIp,
      `Deactivated merchant announcement ${id}`
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[API_MERCHANT_ANNOUNCEMENTS_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to archive announcement" },
      { status: 500 }
    );
  }
}
