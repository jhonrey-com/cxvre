import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { verifyMerchantSession } from "@/lib/security/sessions";
import {
  StorePhotosUpdateSchema,
  StoreAmenitiesSchema,
  StoreReviewsUpdateSchema,
} from "@/lib/schemas/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const sessionCookie = req.cookies.get("cxvre_merchant_session")?.value;
    const session = verifyMerchantSession(sessionCookie);

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Merchant session required" },
        { status: 401 }
      );
    }

    const body = await req.json();

    // 1. Photos update
    if (body.photos !== undefined) {
      const parsedPhotos = StorePhotosUpdateSchema.safeParse({
        storeId: session.storeId,
        photos: body.photos,
      });
      if (!parsedPhotos.success) {
        return NextResponse.json(
          { success: false, error: parsedPhotos.error.issues?.[0]?.message || "Invalid photos format" },
          { status: 400 }
        );
      }
      dbManager.updateStoreMedia(session.storeId, parsedPhotos.data.photos);
    }

    // 2. Amenities update
    if (body.amenities !== undefined) {
      const parsedAmenities = StoreAmenitiesSchema.safeParse({
        storeId: session.storeId,
        amenities: body.amenities,
      });
      if (!parsedAmenities.success) {
        return NextResponse.json(
          { success: false, error: parsedAmenities.error.issues?.[0]?.message || "Invalid amenities format" },
          { status: 400 }
        );
      }
      dbManager.updateStoreAmenities(session.storeId, parsedAmenities.data.amenities);
    }

    // 3. Reviews update
    if (body.reviews !== undefined || body.googleRating !== undefined || body.googlePlaceId !== undefined) {
      const parsedReviews = StoreReviewsUpdateSchema.safeParse({
        storeId: session.storeId,
        googlePlaceId: body.googlePlaceId,
        googleRating: body.googleRating,
        googleReviewsCount: body.googleReviewsCount,
        reviews: body.reviews,
      });
      if (!parsedReviews.success) {
        return NextResponse.json(
          { success: false, error: parsedReviews.error.issues?.[0]?.message || "Invalid reviews format" },
          { status: 400 }
        );
      }
      dbManager.updateStoreReviews(parsedReviews.data);
    }

    dbManager.recordAuditLog(
      "STORE_MEDIA_UPDATED",
      session.storeId,
      req.headers.get("x-real-ip") || "127.0.0.1",
      "Photos/Amenities/Reviews updated"
    );

    const updated = dbManager.getStoreById(session.storeId);

    return NextResponse.json({
      success: true,
      store: updated,
    });
  } catch (error) {
    console.error("[API_MERCHANT_MEDIA_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
