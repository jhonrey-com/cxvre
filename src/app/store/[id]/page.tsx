import React, { Suspense } from "react";
import type { Metadata } from "next";
import { dbManager } from "@/lib/db";
import { STORE_CATEGORY_LABELS, getPhotoUrl } from "@/lib/schemas/store";
import { buildStoreJsonLd } from "@/lib/seo";
import { StoreProfileClient } from "@/components/StoreProfileClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const store = dbManager.getStoreById(params.id);
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://cxvre.com";

  if (!store) {
    return {
      title: "Establishment Not Found | CXVRE",
      description: "Browse local spots and reserve directly on CXVRE.",
    };
  }

  const categoryLabel = STORE_CATEGORY_LABELS[store.category] || "Local Spot";
  const locationText = [store.city, store.province].filter(Boolean).join(", ");
  const title = `${store.name}${locationText ? ` (${locationText})` : ""} | CXVRE`;
  const description =
    store.description ||
    `Discover ${store.name} — ${categoryLabel} at ${store.address}. Reserve directly with zero accounts or fees on CXVRE.`;
  const firstPhoto = store.photos?.[0] ? getPhotoUrl(store.photos[0]) : undefined;
  const canonicalUrl = `${baseUrl}/store/${store.id}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "website",
      images: firstPhoto ? [{ url: firstPhoto, alt: store.name }] : undefined,
    },
  };
}

export default function StoreProfilePage({ params }: PageProps) {
  const store = dbManager.getStoreById(params.id);
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://cxvre.com";

  return (
    <>
      {store && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildStoreJsonLd(store, baseUrl)),
          }}
        />
      )}
      <Suspense fallback={null}>
        <StoreProfileClient />
      </Suspense>
    </>
  );
}
