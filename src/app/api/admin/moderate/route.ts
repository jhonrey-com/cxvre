import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAccess } from "@/lib/security/adminAuth";
import { AdminModerationActionSchema } from "@/lib/schemas/admin";
import { dbManager } from "@/lib/db";
import {
  createHmacSha256Signature,
  constantTimeEquals,
} from "@/lib/crypto/e2ee";
import { StoreVerificationStatus } from "@/lib/schemas/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // 1. Quad-Layer Zero-Trust Authorization Gate
  const auth = verifyAdminAccess(req);
  if (!auth.isAuthorized) {
    // Stealth Drop Rule: Return 404 Not Found (never 401/403)
    return new NextResponse(null, { status: 404, statusText: "Not Found" });
  }

  try {
    const body = await req.json();

    // 2. Validate Request Body
    const parsed = AdminModerationActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid moderation request",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { storeId, action, reason, timestamp, signature } = parsed.data;

    // 3. Verify HMAC-SHA256 Signature (Layer 3) or Admin Session CSRF
    // Prevents unauthorized or replayed administrative mutations
    const csrfHeader = req.headers.get("x-csrf-token");
    const isSessionCsrfValid =
      auth.session &&
      csrfHeader &&
      constantTimeEquals(csrfHeader.trim(), auth.session.csrfToken.trim());

    if (!isSessionCsrfValid) {
      const secret =
        process.env.ADMIN_MUTATION_SECRET || "cxvre_master_mutation_secret_2025_local_key";
      const messageToVerify = `${storeId}:${action}:${timestamp}`;
      const expectedSignature = await createHmacSha256Signature(messageToVerify, secret);

      if (!constantTimeEquals(signature, expectedSignature)) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid cryptographic mutation signature or CSRF token. Action rejected.",
          },
          { status: 403 }
        );
      }
    }

    // 4. Map Action to Status
    let newStatus: StoreVerificationStatus;
    if (action === "APPROVE") {
      newStatus = "VERIFIED";
    } else if (action === "DEACTIVATE") {
      newStatus = "DEACTIVATED";
    } else {
      newStatus = "PENDING_REVIEW";
    }

    // 5. Update Status in SQLite with audit reason
    const updated = dbManager.updateStoreStatus(storeId, newStatus, reason);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Store not found or update failed" },
        { status: 404 }
      );
    }

    // 6. Record Tamper-Evident Audit Log
    dbManager.recordAuditLog(
      `STORE_${action}`,
      storeId,
      auth.clientIp,
      `Status changed to ${newStatus}. Reason: ${reason || "Manual OSINT verification"}`
    );

    return NextResponse.json({
      success: true,
      storeId,
      newStatus,
      message: `Store status successfully updated to ${newStatus}`,
    });
  } catch (error) {
    console.error("[API_ADMIN_MODERATE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

