import { NextRequest, NextResponse } from "next/server";
import { resolveAdminActor, verifyAdminAccess } from "@/lib/security/adminAuth";
import {
  dbManager,
  type AdminMenuVisibilityMode,
  type AdminRole,
  type AdminStaffPermissions,
} from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_ROLES: AdminRole[] = ["SUPER_ADMIN", "OPS_LEAD", "MODERATOR", "IT_SUPPORT"];

function canManageStaff(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return { authorized: false as const, stealth: true as const };
  }
  const actor = resolveAdminActor(auth);
  if (!actor.isOwner && actor.actorRole !== "SUPER_ADMIN") {
    return { authorized: false as const, stealth: false as const, auth, actor };
  }
  return { authorized: true as const, auth, actor };
}

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const staff = dbManager.listAdminStaff();
    return NextResponse.json({
      success: true,
      staff,
    });
  } catch (error) {
    console.error("[API_ADMIN_STAFF_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to list staff" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const gate = canManageStaff(req);
  if (!gate.authorized) {
    if (gate.stealth) {
      return new NextResponse(null, { status: 404, statusText: "Not Found" });
    }
    return NextResponse.json(
      { success: false, error: "Only Super Admins may provision staff members." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      role?: AdminRole;
      permissions?: AdminStaffPermissions;
      menuVisibilityMode?: AdminMenuVisibilityMode;
    };

    if (!body.name?.trim() || !body.email?.trim()) {
      return NextResponse.json(
        { success: false, error: "Name and valid email are required" },
        { status: 400 }
      );
    }

    const role: AdminRole =
      body.role && VALID_ROLES.includes(body.role) ? body.role : "MODERATOR";

    const { staff, rawKey } = dbManager.createAdminStaff(
      body.name.trim(),
      body.email.trim(),
      role,
      {
        permissions: body.permissions,
        menuVisibilityMode: body.menuVisibilityMode === "HIDE" ? "HIDE" : "GRAY_OUT",
      }
    );

    dbManager.recordAuditLog(
      "ADMIN_STAFF_CREATED",
      staff.id,
      gate.auth.clientIp,
      `Created admin staff ${staff.name} (${staff.email}) with role ${staff.role}`
    );

    return NextResponse.json({
      success: true,
      staff,
      rawKey,
    });
  } catch (error) {
    console.error("[API_ADMIN_STAFF_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to create staff member" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const gate = canManageStaff(req);
  if (!gate.authorized) {
    if (gate.stealth) {
      return new NextResponse(null, { status: 404, statusText: "Not Found" });
    }
    return NextResponse.json(
      { success: false, error: "Only Super Admins may modify staff RBAC." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      staffId?: string;
      isActive?: boolean;
      role?: AdminRole;
      permissions?: AdminStaffPermissions;
      menuVisibilityMode?: AdminMenuVisibilityMode;
    };

    if (!body.staffId) {
      return NextResponse.json(
        { success: false, error: "Staff ID is required" },
        { status: 400 }
      );
    }

    const updated = dbManager.updateAdminStaffConfig(body.staffId, {
      isActive: typeof body.isActive === "boolean" ? body.isActive : undefined,
      role: body.role && VALID_ROLES.includes(body.role) ? body.role : undefined,
      permissions: body.permissions,
      menuVisibilityMode:
        body.menuVisibilityMode === "HIDE" || body.menuVisibilityMode === "GRAY_OUT"
          ? body.menuVisibilityMode
          : undefined,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Staff record not found" },
        { status: 404 }
      );
    }

    dbManager.recordAuditLog(
      "ADMIN_STAFF_RBAC_UPDATED",
      body.staffId,
      gate.auth.clientIp,
      `Updated RBAC for ${updated.name} (role=${updated.role}, active=${updated.isActive}, mode=${updated.menuVisibilityMode})`
    );

    return NextResponse.json({ success: true, staff: updated });
  } catch (error) {
    console.error("[API_ADMIN_STAFF_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update staff configuration" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const gate = canManageStaff(req);
  if (!gate.authorized) {
    if (gate.stealth) {
      return new NextResponse(null, { status: 404, statusText: "Not Found" });
    }
    return NextResponse.json(
      { success: false, error: "Only Super Admins may delete staff accounts." },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const staffId = searchParams.get("id");

    if (!staffId) {
      return NextResponse.json(
        { success: false, error: "Staff ID required" },
        { status: 400 }
      );
    }

    dbManager.deleteAdminStaff(staffId);

    dbManager.recordAuditLog(
      "ADMIN_STAFF_DELETED",
      staffId,
      gate.auth.clientIp,
      `Admin staff deleted: ${staffId}`
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[API_ADMIN_STAFF_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete staff member" },
      { status: 500 }
    );
  }
}
