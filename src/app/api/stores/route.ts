import { NextRequest, NextResponse } from "next/server";
import { dbManager } from "@/lib/db";
import { StoreCategory, StoreCategoryEnum } from "@/lib/schemas/store";
import { computeCompositeScore } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryParam = searchParams.get("category");
    const categoriesParam = searchParams.get("categories");
    const priceLevelsParam = searchParams.get("priceLevels");
    const sortByParam = searchParams.get("sortBy") as
      | "distance"
      | "price_asc"
      | "price_desc"
      | "rating"
      | "newest"
      | null;
    const provinceParam = searchParams.get("province") || undefined;
    const cityParam = searchParams.get("city") || undefined;
    const barangayParam = searchParams.get("barangay") || undefined;
    const searchQuery = searchParams.get("q") || undefined;
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");
    const brandIdParam = searchParams.get("brandId") || undefined;
    const limitParam = searchParams.get("limit");
    const offsetParam = searchParams.get("offset");

    let category: StoreCategory | undefined = undefined;
    if (categoryParam && categoryParam !== "ALL") {
      const parsedCat = StoreCategoryEnum.safeParse(categoryParam);
      if (parsedCat.success) {
        category = parsedCat.data;
      }
    }

    const categories: string[] = [];
    if (categoriesParam && categoriesParam.trim().length > 0) {
      categoriesParam
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
        .forEach((c) => {
          if (c !== "ALL") categories.push(c);
        });
    }
    if (category && !categories.includes(category)) {
      categories.push(category);
    }

    const priceLevels: string[] = [];
    if (priceLevelsParam && priceLevelsParam.trim().length > 0) {
      priceLevelsParam
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
        .forEach((p) => priceLevels.push(p));
    }

    const userLat = latParam ? parseFloat(latParam) : undefined;
    const userLng = lngParam ? parseFloat(lngParam) : undefined;

    // Default limit is 12 (10-15 range requirement), max 50
    const rawLimit = limitParam ? parseInt(limitParam, 10) : 12;
    const limit = Math.max(1, Math.min(isNaN(rawLimit) ? 12 : rawLimit, 50));
    const rawOffset = offsetParam ? parseInt(offsetParam, 10) : 0;
    const offset = Math.max(0, isNaN(rawOffset) ? 0 : rawOffset);

    // Anonymized aggregate city search counter (zero user IPs or PII)
    if (cityParam && cityParam.trim() && cityParam.toUpperCase() !== "ALL") {
      try {
        dbManager.incrementCitySearchCount(cityParam);
      } catch {
        // non-fatal telemetry
      }
    }

    const result = dbManager.listStoresPaginated({
      category,
      categories: categories.length > 0 ? categories : undefined,
      priceLevels: priceLevels.length > 0 ? priceLevels : undefined,
      province: provinceParam,
      city: cityParam,
      barangay: barangayParam,
      searchQuery,
      brandId: brandIdParam,
      userLat: !isNaN(userLat || NaN) ? userLat : undefined,
      userLng: !isNaN(userLng || NaN) ? userLng : undefined,
      sortBy: sortByParam || undefined,
      includeDeactivated: false, // Consumers never see deactivated listings
      limit,
      offset,
    });

    // Apply composite Relevance & Proximity Score when searching or Near Me is active without explicit price/newest override
    let rankedStores = result.stores;
    const hasCoords = typeof userLat === "number" && !isNaN(userLat) && typeof userLng === "number" && !isNaN(userLng);
    if ((searchQuery || hasCoords) && (!sortByParam || sortByParam === "distance")) {
      rankedStores = [...result.stores].sort(
        (a, b) =>
          computeCompositeScore(b, searchQuery || "", hasCoords ? { lat: userLat, lng: userLng } : undefined) -
          computeCompositeScore(a, searchQuery || "", hasCoords ? { lat: userLat, lng: userLng } : undefined)
      );
    }

    return NextResponse.json({
      success: true,
      count: rankedStores.length,
      total: result.total,
      hasMore: result.hasMore,
      offset: result.offset,
      limit: result.limit,
      stores: rankedStores,
    });
  } catch (error) {
    console.error("[API_STORES_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
