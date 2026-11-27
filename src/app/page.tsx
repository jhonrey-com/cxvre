import { dbManager } from "@/lib/db";
import { LandingClient } from "@/components/LandingClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function ConsumerDiscoveryPage() {
  const result = dbManager.listStoresPaginated({ limit: 12, offset: 0 });

  return (
    <LandingClient
      initialStores={result.stores}
      initialTotal={result.total}
      initialHasMore={result.hasMore}
    />
  );
}
