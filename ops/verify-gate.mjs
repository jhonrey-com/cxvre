#!/usr/bin/env node

/**
 * CXVRE Mandatory Pre-Commit & Pre-Deploy Verification Gate
 * Runs full TypeScript typecheck, ESLint audits, and the 3-Tier Automated Test Pyramid.
 * Blocks any commit or deployment if a single failure occurs.
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function runStep(name, command) {
  console.log(`\n==========================================================`);
  console.log(`>>> RUNNING VERIFICATION GATE: ${name}`);
  console.log(`Command: ${command}`);
  console.log(`==========================================================`);

  // Prevent Windows OneDrive readlink EINVAL error during Next.js recursiveDelete
  if (command.includes("build")) {
    const nextDir = path.join(process.cwd(), ".next");
    try {
      if (fs.existsSync(nextDir)) {
        fs.rmSync(nextDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      }
    } catch {}
  }

  const start = Date.now();
  try {
    execSync(command, { stdio: "inherit" });
    const duration = ((Date.now() - start) / 1000).toFixed(2);
    console.log(`\n✓ ${name} PASSED in ${duration}s`);
  } catch (err) {
    console.error(`\n❌ VERIFICATION GATE FAILED ON: ${name}`);
    process.exit(1);
  }
}

console.log("==========================================================");
console.log("CXVRE RELEASE VERIFICATION MATRIX");
console.log("==========================================================");

// 1. Strict TypeScript Check
runStep("TypeScript Static Audit", "npm run typecheck");

// 2. ESLint Code Hygiene Check
runStep("ESLint Clean Code Audit", "npm run lint");

// 3. Unit Test Suite (Crypto, Schemas, Legal)
runStep("Tier 1: Unit Test Suite", "npm run test:unit");

// 4. Integration Test Suite (Full Platform Lifecycle & Ephemeral Purge)
runStep("Tier 2: Integration Test Suite", "npm run test:integration");

// 5. Performance & Load Benchmarks (Search, Crypto, Concurrent Burst)
runStep("Tier 3: Performance Benchmarks", "npm run test:perf");

// 6. Next.js Production Build Artifact Generation
runStep("Production Build Compilation", "npm run build");

console.log("\n==========================================================");
console.log("🎉 ALL 6 VERIFICATION GATES PASSED 100%!");
console.log("The codebase is certified clean, secure, and ready for release.");
console.log("==========================================================\n");

