import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import {
  MERCHANT_SESSION_COOKIE,
  verifyMerchantSession,
} from "@/lib/security/sessions";
import { UpdateStoreSettingsSchema } from "@/lib/schemas/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let storeId = searchParams.get("id");
    const includeVault =
      searchParams.get("vault") === "1" ||
      searchParams.get("includeVault") === "1";
    const includeArchived = searchParams.get("archived") === "1";

    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    // If storeId is omitted, automatically resolve from the secure session cookie
    if (!storeId && session) {
      storeId = session.storeId;
    }

    if (!storeId) {
      return NextResponse.json(
        { success: false, error: "Missing store id parameter and no active session found" },
        { status: 400 }
      );
    }

    if (includeVault) {
      if (!session) {
        return NextResponse.json(
          { success: false, error: "Authentication required to access store vault." },
          { status: 401 }
        );
      }

      if (session.storeId !== storeId) {
        return NextResponse.json(
          { success: false, error: "Forbidden: You are not authorized to view this store's vault." },
          { status: 403 }
        );
      }

      const vaultRecord = dbManager.getMerchantVaultRecord(storeId);
      if (!vaultRecord) {
        return NextResponse.json(
          { success: false, error: "Store vault record not found" },
          { status: 404 }
        );
      }

      let archivedAppointments = undefined;
      if (includeArchived) {
        archivedAppointments = dbManager.getStoreArchivedAppointments(storeId, 30);
      }

      return NextResponse.json({
        success: true,
        store: vaultRecord,
        vault: {
          encryptedPrivateKey: vaultRecord.encryptedPrivateKey,
          keySalt: vaultRecord.keySalt,
          keyIv: vaultRecord.keyIv,
          publicKeySpki: vaultRecord.publicKeySpki,
        },
        archivedAppointments,
      });
    }

    const store = dbManager.getStoreById(storeId);
    if (!store) {
      return NextResponse.json(
        { success: false, error: "Store not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      store,
    });
  } catch (error) {
    console.error("[API_MERCHANT_STORE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = UpdateStoreSettingsSchema.safeParse({
      ...body,
      storeId: session.storeId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation error",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = dbManager.updateStoreDetails(session.storeId, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Store not found or update failed" },
        { status: 404 }
      );
    }

    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    dbManager.recordAuditLog(
      "STORE_PROFILE_UPDATED",
      session.storeId,
      clientIp,
      `Store profile updated by merchant`
    );

    return NextResponse.json({
      success: true,
      store: updated,
      message: "Store profile successfully updated.",
    });
  } catch (error) {
    console.error("[API_MERCHANT_STORE_UPDATE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
