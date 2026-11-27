import { StoreListing, STORE_CATEGORY_LABELS, getPhotoUrl } from "@/lib/schemas/store";

export function buildStoreJsonLd(store: StoreListing, baseUrl = "https://cxvre.com") {
  const categoryLabel = STORE_CATEGORY_LABELS[store.category] || "LocalBusiness";
  const firstPhoto = store.photos?.[0] ? getPhotoUrl(store.photos[0]) : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${baseUrl}/store/${store.id}`,
    name: store.name,
    description:
      store.description ||
      `${store.name} — ${categoryLabel} in ${store.city || "the Philippines"}. Reserve directly on CXVRE.`,
    url: `${baseUrl}/store/${store.id}`,
    telephone: store.phone,
    image: firstPhoto ? [firstPhoto] : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: store.address,
      addressLocality: store.city || undefined,
      addressRegion: store.province || undefined,
      addressCountry: "PH",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: store.latitude,
      longitude: store.longitude,
    },
    priceRange: store.priceLevel || undefined,
    openingHours: store.businessHours || undefined,
    aggregateRating: store.googleRating
      ? {
          "@type": "AggregateRating",
          ratingValue: store.googleRating,
          reviewCount: store.googleReviewsCount || 1,
        }
      : undefined,
  };
}

