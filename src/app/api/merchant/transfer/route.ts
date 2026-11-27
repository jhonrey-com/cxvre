import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { MERCHANT_SESSION_COOKIE, verifyMerchantSession } from "@/lib/security/sessions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get(MERCHANT_SESSION_COOKIE)?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Active merchant session required" },
        { status: 401 }
      );
    }

    const currentStore = dbManager.getStoreById(session.storeId);
    const currentStoreRow = dbManager.getStoreByIdentifier(session.storeId);
    if (!currentStore || !currentStoreRow) {
      return NextResponse.json(
        { success: false, error: "Active store not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const { action } = body;
    const clientIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    // Path 1A: Current owner generates a 24h single-use Ownership Transfer Token
    if (action === "GENERATE_TOKEN") {
      const targetId = body.storeId || currentStore.id;
      const tokenRecord = dbManager.generateStoreTransferToken(
        targetId,
        currentStore.ownerEmail || currentStore.email
      );

      dbManager.recordAuditLog(
        "OWNERSHIP_TRANSFER_TOKEN_GENERATED",
        targetId,
        clientIp,
        `Generated 24h transfer token ${tokenRecord.token} for ${currentStore.name}`
      );

      return NextResponse.json({
        success: true,
        transferToken: tokenRecord.token,
        expiresAt: tokenRecord.expiresAt,
        storeName: currentStore.name,
      });
    }

    // Path 1B: Receiving merchant enters Ownership Transfer Token to claim & link store
    if (action === "REDEEM_TOKEN") {
      const { token } = body;
      if (!token || typeof token !== "string") {
        return NextResponse.json(
          { success: false, error: "Transfer token is required" },
          { status: 400 }
        );
      }

      const result = dbManager.redeemStoreTransferToken(token, currentStoreRow);
      if (!result.success || !result.transferredStore) {
        return NextResponse.json(
          { success: false, error: result.error || "Failed to redeem transfer token" },
          { status: 400 }
        );
      }

      dbManager.recordAuditLog(
        "OWNERSHIP_TRANSFER_COMPLETED",
        result.transferredStore.id,
        clientIp,
        `Store "${result.transferredStore.name}" relinked to ${currentStore.ownerEmail || currentStore.email} via mutual transfer token`
      );

      const branches = dbManager.listStoresByOwner(
        currentStore.ownerEmail || currentStore.email
      );

      return NextResponse.json({
        success: true,
        transferredStore: result.transferredStore,
        branches,
        message: `${result.transferredStore.name} is now linked to your merchant account!`,
      });
    }

    // Path 2: Submit Proof-of-Ownership Claim for Admin Review
    if (action === "SUBMIT_CLAIM") {
      const { targetStoreQuery, proofNotes, domainVerified } = body;
      if (!targetStoreQuery || !proofNotes || String(proofNotes).trim().length < 5) {
        return NextResponse.json(
          {
            success: false,
            error: "Target store ID/name and detailed proof-of-ownership notes are required",
          },
          { status: 400 }
        );
      }

      const matchedTarget = dbManager.getStoreByIdentifier(String(targetStoreQuery).trim());
      const resolvedStoreId = matchedTarget ? matchedTarget.id : String(targetStoreQuery).trim();
      const resolvedStoreName = matchedTarget ? matchedTarget.name : String(targetStoreQuery).trim();

      const claim = dbManager.createOwnershipClaim({
        storeId: resolvedStoreId,
        storeName: resolvedStoreName,
        claimantMerchantId: currentStore.merchantAccountId || currentStore.id,
        claimantEmail: currentStore.ownerEmail || currentStore.email,
        proofNotes: String(proofNotes).trim(),
        domainVerified: domainVerified ? String(domainVerified).trim() : currentStore.verifiedDomain,
      });

      dbManager.recordAuditLog(
        "OWNERSHIP_CLAIM_SUBMITTED",
        resolvedStoreId,
        clientIp,
        `Ownership claim (${claim.id}) submitted by ${currentStore.ownerEmail || currentStore.email} for "${resolvedStoreName}"`
      );

      return NextResponse.json({
        success: true,
        claim,
        message: "Ownership claim queued for Admin Console verification.",
      });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported transfer action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[API_MERCHANT_TRANSFER_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

