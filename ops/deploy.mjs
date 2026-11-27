#!/usr/bin/env node

/**
 * CXVRE Direct-to-OVHcloud Deployment Script
 * Deploys verified builds to an OVHcloud VPS with a pre-deploy SQLite snapshot,
 * data-safe rsync transfer, and health-check rollback.
 */

import { execSync } from "node:child_process";

const VPS_HOST = process.env.OVH_VPS_HOST;
const VPS_USER = process.env.OVH_VPS_USER || "cxvre-deploy";
const VPS_PORT = process.env.OVH_VPS_PORT || "22";
const VPS_APP_DIR = process.env.OVH_APP_DIR || "/var/www/cxvre";

console.log("==========================================================");
console.log("CXVRE AUTONOMOUS DIRECT-TO-VPS DEPLOYMENT ENGINE");
console.log(`Target: ${VPS_USER}@${VPS_HOST || "configured-vps"}:${VPS_PORT}`);
console.log("==========================================================");

// 1. Mandatory Local Pre-Deploy Verification Gate
console.log("\n[STAGE 1] Enforcing Local Verification Matrix...");
try {
  execSync("node ops/verify-gate.mjs", { stdio: "inherit" });
} catch (err) {
  console.error("\n❌ Deployment blocked: Local verification matrix failed.");
  process.exit(1);
}

// 2. Validate VPS Credentials
if (!VPS_HOST) {
  console.log("\nℹ️ [DRY RUN / SIMULATION MODE]");
  console.log("OVH_VPS_HOST is not set in environment.");
  console.log("Local build certified production ready. To deploy to your live VPS, provide:");
  console.log("  OVH_VPS_HOST, OVH_VPS_USER, OVH_VPS_PORT, OVH_VPS_SSH_KEY");
  console.log("\nExiting dry-run cleanly.");
  process.exit(0);
}

const sshCmd = `ssh -p ${VPS_PORT} -o StrictHostKeyChecking=no ${VPS_USER}@${VPS_HOST}`;

// 3. Pre-Deploy Remote SQLite Database Snapshot
console.log("\n[STAGE 2] Creating Remote SQLite Database Snapshot on VPS...");
try {
  const remoteSnapshotScript = `
    mkdir -p ${VPS_APP_DIR}/backups
    if [ -f ${VPS_APP_DIR}/data/cxvre.db ]; then
      TIMESTAMP=\$(date +%s)
      sqlite3 ${VPS_APP_DIR}/data/cxvre.db ".backup '${VPS_APP_DIR}/backups/pre-deploy-\${TIMESTAMP}.db'"
      echo "Backup created: pre-deploy-\${TIMESTAMP}.db"
    else
      echo "No existing database found; initial deploy."
    fi
  `;
  execSync(`${sshCmd} "${remoteSnapshotScript}"`, { stdio: "inherit" });
} catch (err) {
  console.error("Warning: Remote snapshot encountered an issue:", err.message);
}

// 4. Data-Safe Rsync Code Transfer (Strictly Excludes Live DB & Backups)
console.log("\n[STAGE 3] Transferring Release Artifacts via Data-Safe Rsync...");
const rsyncCommand = `rsync -avz -e "ssh -p ${VPS_PORT}" --delete \
  --exclude 'node_modules/' \
  --exclude '.git/' \
  --exclude '.next/' \
  --exclude 'data/' \
  --exclude '*.db*' \
  --exclude '.env*' \
  --exclude 'backups/' \
  ./ ${VPS_USER}@${VPS_HOST}:${VPS_APP_DIR}/`;

try {
  execSync(rsyncCommand, { stdio: "inherit" });
  console.log("✓ Artifacts transferred successfully.");
} catch (err) {
  console.error("❌ Rsync transfer failed:", err.message);
  process.exit(1);
}

// 5. Remote Build & Zero-Downtime PM2 Reload
console.log("\n[STAGE 4] Executing Remote Build & Zero-Downtime Reload on VPS...");
const remoteReloadScript = `
  cd ${VPS_APP_DIR}
  npm ci --omit=dev
  npm run build
  pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs
`;

try {
  execSync(`${sshCmd} "${remoteReloadScript}"`, { stdio: "inherit" });
} catch (err) {
  console.error("❌ Remote reload failed:", err.message);
  process.exit(1);
}

// 6. Post-Deploy Health Check & Automated Rollback Circuit Breaker
console.log("\n[STAGE 5] Pinging Remote Health Endpoint (/api/health)...");
const healthCheckScript = `
  for i in 1 2 3 4 5; do
    STATUS=\$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health || true)
    if [ "\$STATUS" = "200" ]; then
      echo "Health check HTTP 200 OK"
      exit 0
    fi
    echo "Waiting for service to become healthy... attempt \$i"
    sleep 3
  done
  echo "HEALTH_CHECK_FAILED"
  exit 1
`;

try {
  execSync(`${sshCmd} "${healthCheckScript}"`, { stdio: "inherit" });
  console.log("\n==========================================================");
  console.log("🎉 DEPLOYMENT CERTIFIED SUCCESSFUL ON OVHCLOUD VPS!");
  console.log("Public Node: https://cxvre.com");
  console.log("Moderation Node: Configured via NEXT_PUBLIC_ADMIN_DOMAIN & ADMIN_ROUTE_HASH");
  console.log("==========================================================\n");
} catch (err) {
  console.error("\n🚨 HEALTH CHECK CIRCUIT BREAKER TRIGGERED!");
  console.error("Rolling back to latest database snapshot...");
  const rollbackScript = `
    LATEST_BACKUP=\$(ls -t ${VPS_APP_DIR}/backups/*.db 2>/dev/null | head -n 1)
    if [ -n "\$LATEST_BACKUP" ]; then
      cp "\$LATEST_BACKUP" ${VPS_APP_DIR}/data/cxvre.db
      echo "Restored database from \$LATEST_BACKUP"
    fi
    pm2 reload ecosystem.config.cjs --update-env
  `;
  try {
    execSync(`${sshCmd} "${rollbackScript}"`, { stdio: "inherit" });
    console.log("Rollback completed.");
  } catch (rollbackErr) {
    console.error("Critical: Rollback script error:", rollbackErr.message);
  }
  process.exit(1);
}

