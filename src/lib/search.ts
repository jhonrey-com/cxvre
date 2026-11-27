/**
 * CXVRE Omni-Search Resolver
 * Zero-latency local & normalized omni-search evaluation.
 * Evaluates queries against store name, multi-categories, address, barangay, city, province, amenities & keywords.
 */

import { StoreListing, STORE_CATEGORY_LABELS, normalizeSeatingStatus } from "./schemas/store";

export interface GeoCoords {
  lat: number;
  lng: number;
}

/**
 * Computes great-circle Haversine distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Computes a composite Relevance & Proximity Score (privacy-preserving, zero tracking):
 * - Exact/fuzzy match weight across Name, Category, Amenities, City/Barangay
 * - Haversine distance decay when GPS coordinates are provided
 * - Live availability boost (AVAILABLE / LIMITED rank higher than BUSY / FULL)
 */
export function computeCompositeScore(
  store: StoreListing,
  query: string,
  userCoords?: GeoCoords
): number {
  let score = 0;
  const q = normalizeSearchString(query);

  if (q) {
    const name = normalizeSearchString(store.name);
    const category = normalizeSearchString(
      `${store.category} ${STORE_CATEGORY_LABELS[store.category] || ""}`
    );
    const location = normalizeSearchString(
      `${store.city || ""} ${store.barangay || ""} ${store.province || ""}`
    );
    const amenities = normalizeSearchString((store.amenities || []).join(" "));

    if (name === q) score += 100;
    else if (name.startsWith(q)) score += 70;
    else if (name.includes(q)) score += 45;

    if (category.includes(q)) score += 35;
    if (location.includes(q)) score += 25;
    if (amenities.includes(q)) score += 20;
  }

  // Live availability boost
  const seatingStatus = normalizeSeatingStatus(store.liveSeatingStatus);
  if (seatingStatus === "AVAILABLE") score += 25;
  else if (seatingStatus === "LIMITED") score += 12;
  else if (seatingStatus === "FULL") score -= 25;

  // Haversine proximity decay (up to +50 points for places within 1km)
  if (userCoords && Number.isFinite(store.latitude) && Number.isFinite(store.longitude)) {
    const distKm =
      typeof store.distanceKm === "number"
        ? store.distanceKm
        : haversineDistanceKm(userCoords, { lat: store.latitude, lng: store.longitude });
    score += 50 / (1 + distKm * 0.35);
  }

  return score;
}

/**
 * Normalizes text by trimming, lowercasing, and removing diacritics.
 */
export function normalizeSearchString(text: string): string {
  if (!text) return "";
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Checks if a store matches the omni-search query across all attributes.
 */
export function matchStoreOmni(store: StoreListing, query: string): boolean {
  const normalizedQuery = normalizeSearchString(query);
  if (!normalizedQuery) return true;

  // Split query into terms for multi-keyword matching (AND logic between terms)
  const searchTerms = normalizedQuery.split(/\s+/).filter(Boolean);

  // Compile composite search haystack for the establishment
  const haystackParts = [
    store.name,
    store.category,
    STORE_CATEGORY_LABELS[store.category] || "",
    store.reservationUnitLabel || "",
    store.description || "",
    store.address,
    store.barangay || "",
    store.city || "",
    store.province || "",
    store.priceLevel || "",
    store.brandName || "",
    ...(store.amenities || []),
    ...(store.categoryTags || []),
    ...(store.activePromotion ? [store.activePromotion.title, store.activePromotion.promoCode || ""] : []),
  ];

  const compositeHaystack = normalizeSearchString(haystackParts.join(" "));

  // Every token in the search query must match somewhere in the composite haystack
  return searchTerms.every((term) => compositeHaystack.includes(term));
}

/**
 * Filters and ranks stores based on composite Relevance & Proximity Score.
 */
export function filterStoresOmni(
  stores: StoreListing[],
  query: string,
  userCoords?: GeoCoords
): StoreListing[] {
  const normalizedQuery = normalizeSearchString(query);
  if (!normalizedQuery && !userCoords) return stores;

  const matches = normalizedQuery
    ? stores.filter((store) => matchStoreOmni(store, query))
    : [...stores];

  return matches.sort(
    (a, b) => computeCompositeScore(b, query, userCoords) - computeCompositeScore(a, query, userCoords)
  );
}

