import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { resolveAdminActor, verifyAdminAccess } from "@/lib/security/adminAuth";
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpSecret,
  verifyAndConsumeBackupCode,
  verifyTotpCode,
} from "@/lib/crypto/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const actor = resolveAdminActor(auth);

  if (actor.isOwner) {
    const cfg = dbManager.getOwnerTotpConfig();
    return NextResponse.json({
      success: true,
      enabled: cfg.enabled,
      backupCodesRemaining: cfg.backupCodes.length,
      actor,
    });
  }

  const staffMember = dbManager.listAdminStaff().find((s) => s.id === actor.actorId);
  return NextResponse.json({
    success: true,
    enabled: Boolean(staffMember?.totpEnabled),
    backupCodesRemaining: staffMember?.hasBackupCodes ? 8 : 0,
    actor,
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  const actor = resolveAdminActor(auth);
  const secret = generateTotpSecret();
  const accountName = actor.isOwner
    ? "owner@cxvre.com"
    : `${actor.actorName.toLowerCase().replace(/\s+/g, ".")}@cxvre.com`;

  const otpauthUri = buildOtpAuthUri({
    secret,
    accountName,
    issuer: "CXVRE Admin",
  });

  return NextResponse.json({
    success: true,
    secret,
    otpauthUri,
    accountName,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const actor = resolveAdminActor(auth);
    const body = (await req.json()) as { secret?: string; totpCode?: string };
    const secret = (body.secret || "").trim().toUpperCase();
    const totpCode = (body.totpCode || "").trim();

    if (!secret || !totpCode) {
      return NextResponse.json(
        { success: false, error: "Secret and 6-digit authenticator code are required." },
        { status: 400 }
      );
    }

    if (!verifyTotpCode(secret, totpCode)) {
      return NextResponse.json(
        { success: false, error: "Invalid 6-digit authenticator code. Check device clock." },
        { status: 400 }
      );
    }

    const { plainCodes, hashedCodes } = generateBackupCodes(8);

    if (actor.isOwner) {
      dbManager.saveOwnerTotpConfig({
        enabled: true,
        secret,
        backupCodes: hashedCodes,
      });
    } else {
      const ok = dbManager.saveStaffTotpConfig(actor.actorId, {
        enabled: true,
        secret,
        backupCodes: hashedCodes,
      });
      if (!ok) {
        return NextResponse.json(
          { success: false, error: "Staff profile not found." },
          { status: 404 }
        );
      }
    }

    dbManager.recordAuditLog(
      "ADMIN_TOTP_ENROLLED",
      actor.actorId,
      auth.clientIp,
      `${actor.actorName} enabled RFC 6238 TOTP 2FA`
    );

    return NextResponse.json({
      success: true,
      enabled: true,
      backupCodes: plainCodes,
    });
  } catch (error) {
    console.error("[API_ADMIN_TOTP_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to activate 2FA." },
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
    const actor = resolveAdminActor(auth);
    const body = (await req.json().catch(() => ({}))) as {
      totpCode?: string;
      backupCode?: string;
      targetStaffId?: string;
    };

    if (body.targetStaffId && (actor.isOwner || actor.actorRole === "SUPER_ADMIN")) {
      dbManager.saveStaffTotpConfig(body.targetStaffId, {
        enabled: false,
        secret: undefined,
        backupCodes: [],
      });
      dbManager.recordAuditLog(
        "ADMIN_STAFF_TOTP_RESET",
        body.targetStaffId,
        auth.clientIp,
        `${actor.actorName} reset 2FA for staff ${body.targetStaffId}`
      );
      return NextResponse.json({ success: true, enabled: false });
    }

    if (actor.isOwner) {
      const cfg = dbManager.getOwnerTotpConfig();
      if (cfg.enabled && cfg.secret) {
        const validTotp = body.totpCode && verifyTotpCode(cfg.secret, body.totpCode);
        const validBackup =
          body.backupCode && verifyAndConsumeBackupCode(body.backupCode, cfg.backupCodes).matched;
        if (!validTotp && !validBackup) {
          return NextResponse.json(
            { success: false, error: "Enter a valid 6-digit code or backup code to disable 2FA." },
            { status: 400 }
          );
        }
      }
      dbManager.saveOwnerTotpConfig({ enabled: false, secret: undefined, backupCodes: [] });
    } else {
      const cfg = dbManager
        .listAdminStaff()
        .find((s) => s.id === actor.actorId);
      if (cfg?.totpEnabled && !body.totpCode && !body.backupCode) {
        return NextResponse.json(
          { success: false, error: "Verification code required to disable 2FA." },
          { status: 400 }
        );
      }
      dbManager.saveStaffTotpConfig(actor.actorId, {
        enabled: false,
        secret: undefined,
        backupCodes: [],
      });
    }

    dbManager.recordAuditLog(
      "ADMIN_TOTP_DISABLED",
      actor.actorId,
      auth.clientIp,
      `${actor.actorName} disabled 2FA`
    );

    return NextResponse.json({ success: true, enabled: false });
  } catch (error) {
    console.error("[API_ADMIN_TOTP_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to disable 2FA." },
      { status: 500 }
    );
  }
}

