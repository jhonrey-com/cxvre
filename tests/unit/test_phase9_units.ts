import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  CXV_ERROR_REGISTRY,
  mapErrorToCxvCode,
  formatReferenceError,
} from "../../src/lib/errors/codes";
import { en } from "../../src/lib/i18n/en";
import { fil } from "../../src/lib/i18n/fil";

const BANNED_AI_BUZZWORDS = [
  "safe-harbor circuit breaker",
  "sovereign conduit",
  "zero-knowledge mesh",
  "cryptographic enclave",
  "transient conduit",
  "cryptographically validated node",
  "routing mesh",
  "blind conduit",
];

function runPhase9UnitTests(): void {
  console.log("==========================================================");
  console.log("PHASE 9 POLISH & RESILIENCE UNIT TESTS");
  console.log("==========================================================");

  // 1. Verify structured CXV-XXX-NNN error code mapper
  console.log("1. Testing Structured CXV-XXX-NNN Error Code Mapper...");
  assert.strictEqual(
    mapErrorToCxvCode(new Error("Failed to fetch: network timeout")).code,
    "CXV-NET-101"
  );
  assert.strictEqual(
    mapErrorToCxvCode({ status: 401, message: "Session expired" }).code,
    "CXV-AUTH-201"
  );
  assert.strictEqual(
    mapErrorToCxvCode(new Error("Invalid store payload validation")).code,
    "CXV-DATA-301"
  );
  assert.strictEqual(
    mapErrorToCxvCode(new Error("AES-GCM decrypt OperationError")).code,
    "CXV-E2EE-401"
  );
  assert.strictEqual(
    mapErrorToCxvCode(new Error("Unexpected system exception")).code,
    "CXV-SYS-500"
  );
  assert.strictEqual(
    mapErrorToCxvCode(new Error("Client view issue"), "CXV-UI-402").code,
    "CXV-UI-402"
  );
  assert.strictEqual(
    mapErrorToCxvCode(new Error("Hydration render error")).code,
    "CXV-UI-402"
  );

  const formatted = formatReferenceError(new Error("Passphrase unwrap failed"), {
    locale: "fil",
    silentLog: true,
  });
  assert.strictEqual(formatted.code, "CXV-E2EE-401");
  assert.ok(formatted.displayText.includes("Ref: CXV-E2EE-401"));
  assert.strictEqual(Object.keys(CXV_ERROR_REGISTRY).length, 6);
  console.log("✓ Structured CXV-XXX-NNN error code mapper verified.");

  // 2. Verify zero banned AI buzzwords remain in translation dictionaries
  console.log("2. Auditing EN/FIL translation dictionaries for banned jargon...");
  const allDictValues = [...Object.values(en), ...Object.values(fil)].map((v) =>
    v.toLowerCase()
  );
  for (const phrase of BANNED_AI_BUZZWORDS) {
    const match = allDictValues.find((val) => val.includes(phrase));
    assert.strictEqual(
      match,
      undefined,
      `Translation dictionary still contains banned phrase "${phrase}": ${match}`
    );
  }
  console.log("✓ EN/FIL dictionaries free of banned AI jargon.");

  // 3. Verify UI error boundary, globals scrollbar, and Light-mode Show More fixes exist
  console.log("3. Auditing error boundary & UI CSS contracts...");
  const globalsCss = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/globals.css"),
    "utf-8"
  );
  assert.ok(globalsCss.includes(".enterprise-scroll"), "Missing .enterprise-scroll utility");
  assert.ok(
    globalsCss.includes("scrollbar-width: thin"),
    "Missing scrollbar-width: thin"
  );

  const errorBoundary = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/error.tsx"),
    "utf-8"
  );
  assert.ok(errorBoundary.includes("CXVRE"), "Error boundary must display CXVRE wordmark");
  assert.ok(
    !errorBoundary.toLowerCase().includes("circuit breaker"),
    "Error boundary must not contain circuit breaker jargon"
  );
  assert.ok(
    fs.existsSync(path.resolve(process.cwd(), "src/app/global-error.tsx")),
    "Missing src/app/global-error.tsx"
  );
  assert.ok(
    fs.existsSync(path.resolve(process.cwd(), "src/app/not-found.tsx")),
    "Missing src/app/not-found.tsx"
  );
  console.log("✓ Error boundaries and enterprise scrollbar CSS verified.");

  console.log("==========================================================");
  console.log("ALL PHASE 9 UNIT TESTS PASSED!");
  console.log("==========================================================");
}

runPhase9UnitTests();
