import assert from "node:assert";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { dbManager } from "../../src/lib/db";
import { GET as getBookings } from "../../src/app/api/v1/merchant/bookings/route";
import { GET as getReservations } from "../../src/app/api/v1/merchant/reservations/route";
import { GET as getCatalog } from "../../src/app/api/v1/merchant/catalog/route";
import { PATCH as patchAvailability } from "../../src/app/api/v1/merchant/availability/route";
import { GET as getBadge } from "../../src/app/api/v1/merchant/badge/route";
import { GET as getStream } from "../../src/app/api/appointments/stream/route";

function verifyWebhookSignature(rawBody: string, signatureHex: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signatureHex)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  const actualBuf = Buffer.from(signatureHex, "hex");
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

async function runDeveloperDocsIntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 13 DEVELOPER DOCS VERIFICATION TESTS");
  console.log("==========================================================");

  const storeId = `store_devdocs_${Date.now().toString(36)}`;
  const rawApiKey = `cxvre_test_${crypto.randomBytes(16).toString("hex")}`;
  const keyHash = crypto.createHash("sha256").update(rawApiKey).digest("hex");

  dbManager.createStore({
    id: storeId,
    name: "DevDocs Test Cafe",
    category: "CAFE",
    address: "101 Ayala Center, Cebu City",
    latitude: 10.318,
    longitude: 123.905,
    mapsUrl: "https://maps.google.com/?q=10.318,123.905",
    phone: "+639171112233",
    email: `devdocs_${Date.now()}@example.com`,
    publicKeySpki: "mock_spki_key_devdocs",
    encryptedPrivateKey: "mock_enc_pk_devdocs",
    keySalt: "mock_salt",
    keyIv: "mock_iv",
    authHash: "mock_auth_hash",
    attestationConsented: true,
  });

  dbManager.createMerchantApiKey({
    storeId,
    name: "POS Integration Test Key",
    keyPrefix: rawApiKey.slice(0, 14),
    keyHash,
    environment: "test",
    scopes: ["bookings:read", "availability:write", "catalog:read"],
  });

  try {
    // 1. GET /api/v1/merchant/bookings
    console.log("1. Verifying GET /api/v1/merchant/bookings...");
    const bookingsReq = new NextRequest("https://cxvre.com/api/v1/merchant/bookings?page=1&limit=25", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${rawApiKey}`,
        Accept: "application/json",
      },
    });
    const bookingsRes = await getBookings(bookingsReq);
    assert.strictEqual(bookingsRes.status, 200);
    const bookingsJson = await bookingsRes.json();
    assert.strictEqual(bookingsJson.success, true);
    assert.strictEqual(bookingsJson.store.id, storeId);
    assert.ok(Array.isArray(bookingsJson.bookings));
    assert.strictEqual(bookingsJson.pagination.limit, 25);

    // 2. GET /api/v1/merchant/reservations
    console.log("2. Verifying GET /api/v1/merchant/reservations...");
    const reservationsReq = new NextRequest(
      "https://cxvre.com/api/v1/merchant/reservations?status=PENDING",
      {
        method: "GET",
        headers: { Authorization: `Bearer ${rawApiKey}` },
      }
    );
    const reservationsRes = await getReservations(reservationsReq);
    assert.strictEqual(reservationsRes.status, 200);
    const reservationsJson = await reservationsRes.json();
    assert.strictEqual(reservationsJson.success, true);
    assert.ok(Array.isArray(reservationsJson.reservations));

    // 3. GET /api/v1/merchant/catalog
    console.log("3. Verifying GET /api/v1/merchant/catalog...");
    const catalogReq = new NextRequest("https://cxvre.com/api/v1/merchant/catalog", {
      method: "GET",
      headers: { Authorization: `Bearer ${rawApiKey}` },
    });
    const catalogRes = await getCatalog(catalogReq);
    assert.strictEqual(catalogRes.status, 200);
    const catalogJson = await catalogRes.json();
    assert.strictEqual(catalogJson.success, true);
    assert.strictEqual(catalogJson.store.id, storeId);
    assert.ok(catalogJson.catalog);

    // 4. PATCH /api/v1/merchant/availability
    console.log("4. Verifying PATCH /api/v1/merchant/availability...");
    const patchReq = new NextRequest("https://cxvre.com/api/v1/merchant/availability", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${rawApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        liveSeatingStatus: "LIMITED",
        customSeatingNote: "2 tables left",
      }),
    });
    const patchRes = await patchAvailability(patchReq);
    assert.strictEqual(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.strictEqual(patchJson.success, true);
    assert.strictEqual(patchJson.store.liveSeatingStatus, "LIMITED");
    assert.strictEqual(patchJson.store.customSeatingNote, "2 tables left");

    // 5. GET /api/v1/merchant/badge (JSON & SVG)
    console.log("5. Verifying GET /api/v1/merchant/badge (JSON & SVG)...");
    const badgeJsonReq = new NextRequest(
      `https://cxvre.com/api/v1/merchant/badge?storeId=${storeId}&format=json`,
      { method: "GET" }
    );
    const badgeJsonRes = await getBadge(badgeJsonReq);
    assert.strictEqual(badgeJsonRes.status, 200);
    const badgeJson = await badgeJsonRes.json();
    assert.strictEqual(badgeJson.status, "LIMITED");
    assert.strictEqual(badgeJson.label, "Limited");

    const badgeSvgReq = new NextRequest(
      `https://cxvre.com/api/v1/merchant/badge?storeId=${storeId}&format=svg`,
      { method: "GET" }
    );
    const badgeSvgRes = await getBadge(badgeSvgReq);
    assert.strictEqual(badgeSvgRes.status, 200);
    const svgText = await badgeSvgRes.text();
    assert.ok(svgText.includes("<svg"));

    // 6. GET /api/appointments/stream (Bearer SSE handshake)
    console.log("6. Verifying GET /api/appointments/stream...");
    const streamController = new AbortController();
    const streamReq = new NextRequest(
      `https://cxvre.com/api/appointments/stream?storeId=${storeId}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${rawApiKey}`,
          Accept: "text/event-stream",
        },
        signal: streamController.signal,
      }
    );
    const streamRes = await getStream(streamReq);
    assert.strictEqual(streamRes.status, 200);
    assert.ok(streamRes.headers.get("content-type")?.includes("text/event-stream"));
    const reader = streamRes.body?.getReader();
    assert.ok(reader);
    const firstChunk = await reader.read();
    const firstText = new TextDecoder().decode(firstChunk.value);
    assert.ok(firstText.includes("event: connected"));
    streamController.abort();
    await reader.cancel().catch(() => {});

    // 7. Webhook HMAC-SHA256 verification snippet check
    console.log("7. Verifying HMAC-SHA256 webhook signature helper...");
    const secret = "whsec_test_secret_12345";
    const sampleBody = JSON.stringify({
      id: "evt_123",
      event: "appointment.created",
      storeId,
      createdAt: Date.now(),
      data: { appointmentId: "appt_1" },
    });
    const sig = crypto.createHmac("sha256", secret).update(sampleBody).digest("hex");
    assert.strictEqual(verifyWebhookSignature(sampleBody, sig, secret), true);
    assert.strictEqual(verifyWebhookSignature(sampleBody, "invalid_hex", secret), false);

    console.log("ALL DEVELOPER DOCS VERIFICATION TESTS PASSED!");
  } finally {
    try {
      dbManager.deleteStorePermanently(storeId);
    } catch {
      // ignore cleanup errors
    }
  }
}

runDeveloperDocsIntegrationTests().catch((err) => {
  console.error("Developer Docs integration test failed:", err);
  process.exit(1);
});
