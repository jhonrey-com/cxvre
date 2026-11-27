import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  parseAndSanitizeVideoUrl,
  UpdateStoreSettingsSchema,
  CATALOG_ICON_OPTIONS,
} from "../../src/lib/schemas/store";
import { getIndustryPreset } from "../../src/lib/industry";

function runPhase10UnitTests(): void {
  console.log("==========================================================");
  console.log("PHASE 10 MASTER UPGRADE UNIT TESTS");
  console.log("==========================================================");

  // 1. Video URL Strict Allowlist & Embed Sanitizer
  console.log("1. Testing parseAndSanitizeVideoUrl strict allowlist...");
  const ytWatch = parseAndSanitizeVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.strictEqual(ytWatch.valid, true);
  assert.strictEqual(ytWatch.provider, "youtube");
  assert.strictEqual(
    ytWatch.embedUrl,
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
  );

  const ytShort = parseAndSanitizeVideoUrl("https://youtu.be/dQw4w9WgXcQ");
  assert.strictEqual(ytShort.valid, true);
  assert.strictEqual(
    ytShort.embedUrl,
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
  );

  const ytShorts = parseAndSanitizeVideoUrl("https://youtube.com/shorts/dQw4w9WgXcQ");
  assert.strictEqual(ytShorts.valid, true);
  assert.strictEqual(ytShorts.videoId, "dQw4w9WgXcQ");

  const vimeoStd = parseAndSanitizeVideoUrl("https://vimeo.com/76979871");
  assert.strictEqual(vimeoStd.valid, true);
  assert.strictEqual(vimeoStd.provider, "vimeo");
  assert.strictEqual(vimeoStd.embedUrl, "https://player.vimeo.com/video/76979871");

  const badXss = parseAndSanitizeVideoUrl("javascript:alert(1)");
  assert.strictEqual(badXss.valid, false);

  const badHost = parseAndSanitizeVideoUrl("https://evil.example.com/watch?v=dQw4w9WgXcQ");
  assert.strictEqual(badHost.valid, false);

  const emptyVid = parseAndSanitizeVideoUrl("   ");
  assert.strictEqual(emptyVid.valid, true);
  assert.strictEqual(emptyVid.embedUrl, undefined);
  console.log("✓ Video URL parser & allowlist verified.");

  // 2. UpdateStoreSettingsSchema validation & transformation
  console.log("2. Testing UpdateStoreSettingsSchema catalog & details fields...");
  const validPayload = UpdateStoreSettingsSchema.safeParse({
    storeId: "store_123",
    videoUrl: "https://youtu.be/dQw4w9WgXcQ",
    catalogEnabled: true,
    catalogTitle: "Hourly Rig & VIP Packages",
    catalogIcon: "Gamepad2",
    landmarkNotes: "Across Katipunan overpass",
    parkingInfo: "Basement parking free 2 hrs",
    paymentMethods: ["Cash", "GCash", "QRPh"],
    reservationPolicy: "Held for 15 minutes",
    socialLinks: {
      facebook: "https://facebook.com/cxvre",
      instagram: "https://instagram.com/cxvre.ph",
    },
  });
  assert.strictEqual(validPayload.success, true);
  if (validPayload.success) {
    assert.strictEqual(
      validPayload.data.videoUrl,
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
    );
    assert.strictEqual(validPayload.data.catalogTitle, "Hourly Rig & VIP Packages");
    assert.strictEqual(validPayload.data.catalogIcon, "Gamepad2");
  }

  const invalidPayload = UpdateStoreSettingsSchema.safeParse({
    storeId: "store_123",
    videoUrl: "https://untrusted-host.test/video.mp4",
  });
  assert.strictEqual(invalidPayload.success, false);
  console.log("✓ Schema validation & transforms verified.");

  // 3. Industry-Adaptive Default Catalog Presets
  console.log("3. Verifying category-adaptive catalog titles & icons...");
  assert.strictEqual(getIndustryPreset("GAMING_CAFE").defaultCatalogIcon, "Gamepad2");
  assert.strictEqual(getIndustryPreset("LAUNDRY").defaultCatalogIcon, "WashingMachine");
  assert.strictEqual(getIndustryPreset("SALON").defaultCatalogIcon, "Scissors");
  assert.strictEqual(getIndustryPreset("HEALTH_WELLNESS").defaultCatalogIcon, "Stethoscope");
  assert.strictEqual(CATALOG_ICON_OPTIONS.length, 12);
  console.log("✓ Industry presets verified.");

  // 4. Verify UI micro-fixes (GPS morph wrapper & hidden card scrollbar)
  console.log("4. Verifying DockingSearch morph wrapper & StoreCard .no-scrollbar...");
  const dockingSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/DockingSearch.tsx"),
    "utf8"
  );
  assert.ok(
    dockingSrc.includes("w-4 h-4 relative inline-flex items-center justify-center"),
    "DockingSearch missing dual-layer GPS morph wrapper"
  );
  assert.ok(
    dockingSrc.includes("-rotate-45"),
    "DockingSearch missing -45deg pin exit rotation"
  );

  const storeCardSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/StoreCard.tsx"),
    "utf8"
  );
  assert.ok(
    storeCardSrc.includes("no-scrollbar"),
    "StoreCard perks strip must use .no-scrollbar"
  );
  console.log("✓ UI motion & scrollbar checks passed.");

  console.log("ALL PHASE 10 UNIT TESTS PASSED!");
}

runPhase10UnitTests();

