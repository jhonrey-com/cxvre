#!/usr/bin/env node

/**
 * CXVRE SQLite WAL-Safe Backup Utility
 * Creates a consistent snapshot of the SQLite database using SQLite's backup API or vacuum into.
 */

import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(process.cwd(), "data");
const BACKUP_DIR = join(DATA_DIR, "backups");
const DB_PATH = join(DATA_DIR, "cxvre.db");

if (!existsSync(DB_PATH)) {
  console.error(`Database not found at ${DB_PATH}`);
  process.exit(1);
}

if (!existsSync(BACKUP_DIR)) {
  mkdirSync(BACKUP_DIR, { recursive: true });
}

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupPath = join(BACKUP_DIR, `cxvre-backup-${timestamp}.db`);

console.log("==========================================================");
console.log("CXVRE DATABASE BACKUP UTILITY");
console.log(`Source: ${DB_PATH}`);
console.log(`Target: ${backupPath}`);
console.log("==========================================================");

try {
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 5000;");
  // VACUUM INTO creates an exact, consistent binary clone safe even with active WAL writers
  db.exec(`VACUUM INTO '${backupPath.replace(/\\/g, "/")}'`);
  db.close();
  console.log(`\n✓ Backup successfully created: ${backupPath}`);
} catch (err) {
  console.error("\n❌ Backup failed:", err.message);
  process.exit(1);
}

