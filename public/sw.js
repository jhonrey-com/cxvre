// CXVRE Production Service Worker — Static Asset & Public Discovery Cache
const CACHE_NAME = "cxvre-static-v1";
const PUBLIC_CACHE_ALLOWLIST = [
  "/api/cities/top",
  "/api/stores?limit=12",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache private admin, merchant, booking, or SSE endpoints
  if (
    url.pathname.startsWith("/api/admin") ||
    url.pathname.startsWith("/api/merchant") ||
    url.pathname.startsWith("/api/v1/") ||
    url.pathname.startsWith("/api/appointments") ||
    url.pathname.startsWith("/api/chat")
  ) {
    return;
  }

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(svg|png|jpg|jpeg|webp|woff2)$/i.test(url.pathname);

  const isPublicBootstrapApi = PUBLIC_CACHE_ALLOWLIST.some((prefix) =>
    (url.pathname + url.search).startsWith(prefix)
  );

  if (isStaticAsset) {
    // Stale-while-revalidate for static assets & thumbnails
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  if (isPublicBootstrapApi) {
    // Network-first with cached fallback for public discovery bootstrap JSON
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone()).catch(() => undefined);
          }
          return networkRes;
        } catch {
          const cached = await cache.match(req);
          if (cached) return cached;
          throw new Error("Offline and uncached");
        }
      })
    );
  }
});

