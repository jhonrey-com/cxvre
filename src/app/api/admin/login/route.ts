import { NextRequest, NextResponse } from "next/server";
import { dbManager, type AdminStaffPermissions } from "@/lib/db";
import { constantTimeEquals } from "@/lib/crypto/e2ee";
import { verifyTotpCode, verifyAndConsumeBackupCode } from "@/lib/crypto/totp";
import {
  createAdminSession,
  ADMIN_SESSION_COOKIE,
  getSessionCookieOptions,
  isRequestHttps,
  type AdminSessionActorOptions,
} from "@/lib/security/sessions";
import {
  getClientIp,
  resolveAdminActor,
  verifyAdminAccess,
} from "@/lib/security/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const actor = resolveAdminActor(auth);
  return NextResponse.json({
    authenticated: true,
    actor,
    expiresAt: auth.session?.expiresAt ?? null,
    failoverUsed: auth.failoverUsed,
  });
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const body = (await req.json()) as {
      masterSecret?: string;
      staffKey?: string;
      recoveryToken?: string;
      totpCode?: string;
      backupCode?: string;
    };

    const candidateSecret = (body.masterSecret || body.staffKey || "").trim();
    const recoveryToken = (body.recoveryToken || "").trim();

    if (!candidateSecret && !recoveryToken) {
      return NextResponse.json(
        {
          success: false,
          error: "Master unlock key, staff key, or emergency recovery token required.",
        },
        { status: 400 }
      );
    }

    // Layer 1: Zero-Trust IP Allowlist & CGNAT Failover
    let isIpAuthorized = dbManager.isIpAllowlisted(clientIp);
    const expectedRecovery = process.env.ADMIN_RECOVERY_SECRET;
    if (
      !isIpAuthorized &&
      recoveryToken &&
      expectedRecovery &&
      constantTimeEquals(recoveryToken, expectedRecovery.trim())
    ) {
      isIpAuthorized = true;
    }

    if (!isIpAuthorized) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const expectedMaster =
      process.env.ADMIN_MUTATION_SECRET || "cxvre_master_mutation_secret_2025_local_key";

    const isMasterValid =
      Boolean(candidateSecret) && constantTimeEquals(candidateSecret, expectedMaster.trim());

    const isRecoveryValid =
      Boolean(recoveryToken) &&
      Boolean(expectedRecovery) &&
      constantTimeEquals(recoveryToken, expectedRecovery!.trim());

    const staffAuth =
      !isMasterValid && !isRecoveryValid && candidateSecret
        ? dbManager.getAdminStaffAuthByKey(candidateSecret)
        : null;

    if (!isMasterValid && !isRecoveryValid && !staffAuth) {
      dbManager.recordAuditLog(
        "ADMIN_UNLOCK_FAILED",
        "ADMIN_GATE",
        clientIp,
        "Invalid master or staff key attempt"
      );
      return NextResponse.json(
        { success: false, error: "Invalid unlock credentials." },
        { status: 401 }
      );
    }

    // Layer 2: RFC 6238 TOTP 2FA / Single-Use Backup Code Enforcement
    const submittedTotp = (body.totpCode || "").trim();
    const submittedBackup = (body.backupCode || "").trim();

    if (isMasterValid && !isRecoveryValid) {
      const ownerTotp = dbManager.getOwnerTotpConfig();
      if (ownerTotp.enabled && ownerTotp.secret) {
        let passed = false;
        if (submittedTotp && verifyTotpCode(ownerTotp.secret, submittedTotp)) {
          passed = true;
        } else if (submittedBackup) {
          const consumed = verifyAndConsumeBackupCode(submittedBackup, ownerTotp.backupCodes);
          if (consumed.matched) {
            passed = true;
            dbManager.saveOwnerTotpConfig({
              enabled: true,
              secret: ownerTotp.secret,
              backupCodes: consumed.remainingHashes,
            });
          }
        }
        if (!passed) {
          return NextResponse.json(
            {
              success: false,
              requiresTotp: true,
              error:
                submittedTotp || submittedBackup
                  ? "Invalid 2FA authenticator or backup code."
                  : "Enter your 6-digit 2FA authenticator or single-use backup code.",
            },
            { status: 401 }
          );
        }
      }
    } else if (staffAuth) {
      if (staffAuth.staff.totpEnabled && staffAuth.totpSecret) {
        let passed = false;
        if (submittedTotp && verifyTotpCode(staffAuth.totpSecret, submittedTotp)) {
          passed = true;
        } else if (submittedBackup) {
          const consumed = verifyAndConsumeBackupCode(submittedBackup, staffAuth.backupCodes);
          if (consumed.matched) {
            passed = true;
            dbManager.saveStaffTotpConfig(staffAuth.staff.id, {
              enabled: true,
              secret: staffAuth.totpSecret,
              backupCodes: consumed.remainingHashes,
            });
          }
        }
        if (!passed) {
          return NextResponse.json(
            {
              success: false,
              requiresTotp: true,
              error:
                submittedTotp || submittedBackup
                  ? "Invalid 2FA authenticator or backup code."
                  : "Enter your 6-digit 2FA authenticator or single-use backup code.",
            },
            { status: 401 }
          );
        }
      }
      dbManager.markAdminStaffLogin(staffAuth.staff.id);
    }

    const ownerPermissions: AdminStaffPermissions = dbManager.getDefaultPermissionsForRole("SUPER_ADMIN");
    const actorOptions: AdminSessionActorOptions = staffAuth
      ? {
          actorId: staffAuth.staff.id,
          actorName: staffAuth.staff.name,
          actorRole: staffAuth.staff.role,
          permissions: staffAuth.staff.permissions,
          menuVisibilityMode: staffAuth.staff.menuVisibilityMode,
        }
      : {
          actorId: "owner",
          actorName: "Platform Owner",
          actorRole: "SUPER_ADMIN",
          permissions: ownerPermissions,
          menuVisibilityMode: "GRAY_OUT",
        };

    const session = createAdminSession(clientIp, actorOptions);

    dbManager.recordAuditLog(
      "ADMIN_SESSION_UNLOCKED",
      session.sessionId,
      clientIp,
      `${actorOptions.actorName} (${actorOptions.actorRole}) unlocked console from ${clientIp}`
    );

    const response = NextResponse.json({
      success: true,
      message: "Moderation console unlocked.",
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      actor: {
        actorId: actorOptions.actorId,
        actorName: actorOptions.actorName,
        actorRole: actorOptions.actorRole,
        isOwner: actorOptions.actorId === "owner",
        permissions: actorOptions.permissions,
        menuVisibilityMode: actorOptions.menuVisibilityMode,
      },
    });

    response.cookies.set(
      ADMIN_SESSION_COOKIE,
      session.token,
      getSessionCookieOptions(2 * 60 * 60, isRequestHttps(req))
    );

    return response;
  } catch (error) {
    console.error("[API_ADMIN_LOGIN_ERROR]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
