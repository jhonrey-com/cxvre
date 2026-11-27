import { DatabaseSync, StatementSync } from "node:sqlite";
import nodeCrypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import {
  StoreCategory,
  StoreVerificationStatus,
  StoreLifecycleStatus,
  PriceLevel,
  StoreListing,
  MerchantVaultRecord,
  StorePromotion,
  BrandGroup,
  BrandGroupInput,
  StorePromotionInput,
  UpdateStoreSettingsInput,
  MerchantDashboardPreferences,
  normalizeStorePhotos,
  StorePhoto,
  CatalogIconName,
  StoreSocialLinks,
  parseAndSanitizeVideoUrl,
  LiveSeatingStatus,
  normalizeSeatingStatus,
} from "../schemas/store";
import {
  EphemeralAppointmentRecord,
  AppointmentStatus,
  VerificationStep,
} from "../schemas/appointment";

export interface StoreReport {
  id: string;
  storeId: string;
  storeName?: string;
  reporterName: string;
  reporterEmail: string;
  reason: string;
  details?: string;
  images?: string[];
  status: "PENDING" | "RESOLVED" | "DISMISSED";
  createdAt: number;
}

export interface CreateStoreParams {
  id: string;
  name: string;
  category: StoreCategory;
  categoryTags?: string[];
  logoUrl?: string;
  description?: string;
  address: string;
  barangay?: string;
  city?: string;
  province?: string;
  priceLevel?: "₱" | "₱₱" | "₱₱₱" | "₱₱₱₱";
  recoCount?: number;
  businessHours?: string;
  latitude: number;
  longitude: number;
  mapsUrl: string;
  phone: string;
  email: string;
  publicKeySpki: string;
  encryptedPrivateKey: string;
  keySalt: string;
  keyIv: string;
  authHash?: string;
  authSalt?: string;
  brandId?: string;
  ownerEmail?: string;
  merchantAccountId?: string;
  attestationConsented: boolean;
}

export interface StoreDbRow {
  id: string;
  name: string;
  category: string;
  description: string | null;
  address: string;
  city: string | null;
  province: string | null;
  price_level: string | null;
  reco_count: number | null;
  business_hours: string | null;
  latitude: number;
  longitude: number;
  maps_url: string;
  phone: string;
  email: string;
  public_key: string;
  encrypted_private_key: string | null;
  key_salt: string | null;
  key_iv: string | null;
  auth_hash: string | null;
  auth_salt: string | null;
  brand_id: string | null;
  verified_domain: string | null;
  domain_verification_token: string | null;
  domain_verified_at: number | null;
  logo_url: string | null;
  barangay: string | null;
  category_tags: string | null;
  photos: string | null;
  amenities: string | null;
  google_place_id: string | null;
  google_rating: number | null;
  google_reviews_count: number | null;
  google_reviews: string | null;
  announcement: string | null;
  is_physically_new: number | null;
  dashboard_preferences: string | null;
  partner_stores: string | null;
  owner_email: string | null;
  merchant_account_id: string | null;
  live_seating_status: string | null;
  custom_seating_note: string | null;
  verified_at: number | null;
  deactivation_reason: string | null;
  menu_mode: string | null;
  menu_status: string | null;
  visual_menu_images: string | null;
  menu_sections: string | null;
  reservation_unit_label: string | null;
  sponsored_early_access: number | null;
  video_url: string | null;
  catalog_enabled: number | null;
  catalog_title: string | null;
  catalog_icon: string | null;
  landmark_notes: string | null;
  parking_info: string | null;
  payment_methods: string | null;
  reservation_policy: string | null;
  social_links: string | null;
  lifecycle_status: string | null;
  paused_until_note: string | null;
  reopen_date: string | null;
  for_sale_token: string | null;
  closed_notice: string | null;
  reservation_fee_enabled: number | null;
  reservation_fee_amount: number | null;
  reservation_fee_label: string | null;
  reservation_fee_qr_url: string | null;
  reservation_fee_policy: string | null;
  booking_code: string | null;
  verification_status: string;
  attestation_consented: number;
  created_at: number;
  updated_at: number;
}

export interface CustomCategoryRecord {
  id: string;
  categoryName: string;
  submittedByStoreId: string;
  submittedByStoreName: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  createdAt: number;
  reviewedAt?: number;
}

export interface MerchantAccountRecord {
  id: string;
  accountName: string;
  accountType: "SINGLE" | "UMBRELLA";
  ownerEmail: string;
  phone?: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoreTransferTokenRecord {
  token: string;
  storeId: string;
  storeName?: string;
  fromEmail: string;
  expiresAt: number;
  usedAt?: number;
  createdAt: number;
}

export interface OwnershipClaimRecord {
  id: string;
  storeId: string;
  storeName: string;
  claimantMerchantId: string;
  claimantEmail: string;
  proofNotes: string;
  domainVerified?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  reviewReason?: string;
  createdAt: number;
  reviewedAt?: number;
}

export interface EphemeralAppointmentDbRow {
  id: string;
  store_id: string;
  encrypted_data: string;
  encrypted_key: string;
  iv: string;
  consent_hash: string;
  consent_timestamp: number;
  is_acknowledged: number;
  created_at: number;
  expires_at: number;
  status: string | null;
  verification_step: string | null;
  rescheduled_date: string | null;
  rescheduled_time: string | null;
  party_size: number | null;
  notes: string | null;
  merchant_notes: string | null;
  customer_email: string | null;
  completed_at: number | null;
  reservee_encrypted_data: string | null;
  reservee_iv: string | null;
  reservee_salt: string | null;
  payment_receipt_data: string | null;
  payment_verified: number | null;
  payment_verified_at: number | null;
}

export type DeveloperApiScope = "bookings:read" | "availability:write" | "catalog:read";

export interface MerchantApiKey {
  id: string;
  storeId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  environment: "test" | "live";
  requestsPerMinute: number;
  dailyQuota: number;
  scopes: DeveloperApiScope[];
  ipAllowlist: string[];
  expiresAt?: number;
  createdAt: number;
  lastUsedAt?: number;
  isActive: boolean;
}

export interface MerchantWebhook {
  id: string;
  storeId: string;
  targetUrl: string;
  secretKey: string;
  events: string[];
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AuditLogDbRow {
  id: string;
  action: string;
  target_id: string;
  actor_ip: string;
  details: string | null;
  created_at: number;
}

export interface PaginatedStoreResult {
  stores: StoreListing[];
  total: number;
  hasMore: boolean;
  offset: number;
  limit: number;
}

export type AdminRole = "SUPER_ADMIN" | "OPS_LEAD" | "MODERATOR" | "IT_SUPPORT";
export type AdminMenuVisibilityMode = "GRAY_OUT" | "HIDE";
export type AdminChatRetention = "24h" | "7d" | "30d" | "disabled";

export interface AdminStaffPermissions {
  tabs: string[];
  canEscalateIt: boolean;
  canManageCases: boolean;
}

export interface AdminStaffMember {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  accessKeyPrefix: string;
  isActive: boolean;
  permissions: AdminStaffPermissions;
  menuVisibilityMode: AdminMenuVisibilityMode;
  totpEnabled: boolean;
  hasBackupCodes: boolean;
  createdAt: number;
  lastLoginAt?: number;
}

export interface PlatformFeedbackRecord {
  id: string;
  feedbackType: "FEATURE_REQUEST" | "CHANGE_RECOMMENDATION" | "BUG_REPORT" | "GENERAL_APPRECIATION";
  subject: string;
  description: string;
  affectedPage?: string;
  email?: string;
  attachments?: string[];
  status: "OPEN" | "TRIAGED" | "RESOLVED";
  createdAt: number;
}

export interface StaffShiftRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  clockInAt: number;
  clockOutAt?: number;
  notes?: string;
}

export type AdminCaseQueueType =
  | "STORE_VERIFICATION"
  | "CHANGE_OWNERSHIP"
  | "FEEDBACK_BUG"
  | "IT_ERROR";

export type AdminCaseStatus = "OPEN" | "IN_PROGRESS" | "ESCALATED" | "RESOLVED";
export type AdminCaseDepartment = "MODERATION" | "IT_SUPPORT" | "EXECUTIVE";

export interface AdminCaseRecord {
  id: string;
  queueType: AdminCaseQueueType;
  subject: string;
  summary: string;
  status: AdminCaseStatus;
  department: AdminCaseDepartment;
  priority: "NORMAL" | "HIGH" | "URGENT";
  relatedStoreId?: string;
  errorCode?: string;
  assignedTo?: string;
  createdBy: string;
  resolutionNotes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AdminChatMessageRecord {
  id: string;
  channel: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  recipientId?: string;
  caseId?: string;
  mentions?: string[];
  message: string;
  createdAt: number;
}

export interface StoreChangeReview {
  id: string;
  storeId: string;
  storeName: string;
  changedFields: Record<string, { old: unknown; new: unknown }>;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  createdAt: number;
  reviewedAt?: number;
}

export interface AdminSupportMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  category: "MERCHANT_INQUIRY" | "TAKEDOWN" | "BUG_REPORT" | "GENERAL";
  status: "UNREAD" | "READ" | "REPLIED" | "ARCHIVED";
  replyText?: string;
  createdAt: number;
  repliedAt?: number;
}

export interface PlatformAnnouncement {
  id: string;
  title: string;
  content: string;
  category: "MAINTENANCE" | "SECURITY" | "COMPLIANCE" | "FEATURE" | "UPDATE";
  isActive: boolean;
  createdAt: number;
}

export interface PlatformTelemetryStats {
  totalListings: number;
  verifiedListings: number;
  pendingListings: number;
  deactivatedListings: number;
  totalAppointmentsRelayed: number;
  activeAppointmentsBuffer: number;
  totalSafeHarborReports: number;
  pendingSafeHarborReports: number;
  invitesGeneratedEstimate: number;
  dailyDiscoveryViewsEstimate: number;
}

export class DatabaseManager {
  private static instance: DatabaseManager | null = null;
  private db: DatabaseSync;
  private stmtGetActivePromo: StatementSync | null = null;
  private stmtCache: Map<string, StatementSync> = new Map();

  private getCachedStatement(sql: string): StatementSync {
    let stmt = this.stmtCache.get(sql);
    if (!stmt) {
      stmt = this.db.prepare(sql);
      this.stmtCache.set(sql, stmt);
    }
    return stmt;
  }

  public constructor(customPath?: string) {
    const rawPath = customPath || process.env.DATABASE_PATH || "./data/cxvre.db";
    const dbPath = path.isAbsolute(rawPath)
      ? rawPath
      : path.join(process.cwd(), rawPath);

    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    this.initializePragmas();
    this.createTables();
  }

  public static getInstance(): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager();
    }
    return DatabaseManager.instance;
  }

  private initializePragmas(): void {
    // 1. ALWAYS set busy_timeout FIRST so SQLite waits up to 5s if OneDrive background sync is active
    this.db.exec("PRAGMA busy_timeout = 5000;");
    try {
      this.db.exec("PRAGMA journal_mode = WAL;");
    } catch {
      // Ignore if already in WAL mode or concurrent lock
    }
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
  }

  private createTables(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS stores (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        address TEXT NOT NULL,
        city TEXT,
        business_hours TEXT,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        maps_url TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        public_key TEXT NOT NULL,
        encrypted_private_key TEXT,
        key_salt TEXT,
        key_iv TEXT,
        auth_hash TEXT,
        auth_salt TEXT,
        brand_id TEXT,
        verified_domain TEXT,
        domain_verification_token TEXT,
        domain_verified_at INTEGER,
        photos TEXT,
        amenities TEXT,
        google_place_id TEXT,
        google_rating REAL,
        google_reviews_count INTEGER,
        google_reviews TEXT,
        verification_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
        attestation_consented INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_stores_status ON stores(verification_status);
      CREATE INDEX IF NOT EXISTS idx_stores_status_created ON stores(verification_status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_stores_category ON stores(category);
      CREATE INDEX IF NOT EXISTS idx_stores_coords ON stores(latitude, longitude);
      CREATE INDEX IF NOT EXISTS idx_stores_email ON stores(email);
      CREATE INDEX IF NOT EXISTS idx_stores_phone ON stores(phone);

      CREATE TABLE IF NOT EXISTS brand_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tagline TEXT,
        logo_url TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS store_promotions (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        promo_code TEXT,
        discount_percent INTEGER,
        expires_at INTEGER,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_promotions_store ON store_promotions(store_id, is_active);

      CREATE TABLE IF NOT EXISTS domain_verification_attempts (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        domain TEXT NOT NULL,
        status TEXT NOT NULL,
        attempted_at INTEGER NOT NULL,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_domain_verif_store ON domain_verification_attempts(store_id, attempted_at);

      CREATE TABLE IF NOT EXISTS login_attempts (
        id TEXT PRIMARY KEY,
        identifier TEXT NOT NULL,
        ip TEXT NOT NULL,
        attempt_count INTEGER NOT NULL DEFAULT 1,
        locked_until INTEGER NOT NULL DEFAULT 0,
        last_attempt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_login_attempts_key ON login_attempts(identifier, ip);

      CREATE TABLE IF NOT EXISTS merchant_sessions (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        csrf_token TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_merchant_sessions_expires ON merchant_sessions(expires_at);

      CREATE TABLE IF NOT EXISTS ephemeral_appointments (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        encrypted_data TEXT NOT NULL,
        encrypted_key TEXT NOT NULL,
        iv TEXT NOT NULL,
        consent_hash TEXT NOT NULL,
        consent_timestamp INTEGER NOT NULL,
        is_acknowledged INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_appointments_store ON ephemeral_appointments(store_id, is_acknowledged);
      CREATE INDEX IF NOT EXISTS idx_appointments_expires ON ephemeral_appointments(expires_at);

      CREATE TABLE IF NOT EXISTS admin_ip_allowlist (
        ip TEXT PRIMARY KEY,
        label TEXT,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        target_id TEXT NOT NULL,
        actor_ip TEXT NOT NULL,
        details TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS merchant_api_keys (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        environment TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER,
        is_active INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON merchant_api_keys(key_hash);
      CREATE INDEX IF NOT EXISTS idx_api_keys_store ON merchant_api_keys(store_id);

      CREATE TABLE IF NOT EXISTS merchant_webhooks (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        target_url TEXT NOT NULL,
        secret_key TEXT NOT NULL,
        events TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_webhooks_store ON merchant_webhooks(store_id);

      CREATE TABLE IF NOT EXISTS merchant_api_rate_limits (
        id TEXT PRIMARY KEY,
        api_key_id TEXT NOT NULL,
        window_start INTEGER NOT NULL,
        request_count INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON merchant_api_rate_limits(api_key_id, window_start);

      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        reporter_name TEXT NOT NULL,
        reporter_email TEXT NOT NULL,
        reason TEXT NOT NULL,
        details TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING',
        created_at INTEGER NOT NULL,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_reports_store ON reports(store_id);
      CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

      CREATE TABLE IF NOT EXISTS admin_staff (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL DEFAULT 'MODERATOR',
        access_key_prefix TEXT NOT NULL,
        access_key_hash TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        last_login_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_admin_staff_email ON admin_staff(email);

      CREATE TABLE IF NOT EXISTS store_change_reviews (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        store_name TEXT NOT NULL,
        changed_fields TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        reviewed_by TEXT,
        created_at INTEGER NOT NULL,
        reviewed_at INTEGER,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_change_reviews_store ON store_change_reviews(store_id, status);

      CREATE TABLE IF NOT EXISTS admin_support_messages (
        id TEXT PRIMARY KEY,
        sender_name TEXT NOT NULL,
        sender_email TEXT NOT NULL,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'GENERAL',
        status TEXT NOT NULL DEFAULT 'UNREAD',
        reply_text TEXT,
        created_at INTEGER NOT NULL,
        replied_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_support_status ON admin_support_messages(status);

      CREATE TABLE IF NOT EXISTS platform_announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'UPDATE',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_announcements_active ON platform_announcements(is_active, created_at DESC);
    `);

    // Safe migrations for existing stores table
    const safeAddColumns = [
      "ALTER TABLE stores ADD COLUMN auth_hash TEXT;",
      "ALTER TABLE stores ADD COLUMN auth_salt TEXT;",
      "ALTER TABLE stores ADD COLUMN brand_id TEXT;",
      "ALTER TABLE stores ADD COLUMN verified_domain TEXT;",
      "ALTER TABLE stores ADD COLUMN domain_verification_token TEXT;",
      "ALTER TABLE stores ADD COLUMN domain_verified_at INTEGER;",
      "ALTER TABLE stores ADD COLUMN photos TEXT;",
      "ALTER TABLE stores ADD COLUMN amenities TEXT;",
      "ALTER TABLE stores ADD COLUMN google_place_id TEXT;",
      "ALTER TABLE stores ADD COLUMN google_rating REAL;",
      "ALTER TABLE stores ADD COLUMN google_reviews_count INTEGER;",
      "ALTER TABLE stores ADD COLUMN google_reviews TEXT;",
      "ALTER TABLE stores ADD COLUMN province TEXT;",
      "ALTER TABLE stores ADD COLUMN price_level TEXT DEFAULT '₱₱';",
      "ALTER TABLE stores ADD COLUMN reco_count INTEGER DEFAULT 0;",
      "ALTER TABLE stores ADD COLUMN announcement TEXT;",
      "ALTER TABLE stores ADD COLUMN is_physically_new INTEGER DEFAULT 0;",
      "ALTER TABLE stores ADD COLUMN dashboard_preferences TEXT;",
      "ALTER TABLE stores ADD COLUMN partner_stores TEXT;",
      "ALTER TABLE stores ADD COLUMN logo_url TEXT;",
      "ALTER TABLE stores ADD COLUMN barangay TEXT;",
      "ALTER TABLE stores ADD COLUMN category_tags TEXT;",
      "ALTER TABLE stores ADD COLUMN has_pending_changes INTEGER DEFAULT 0;",
      "ALTER TABLE reports ADD COLUMN images TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN status TEXT DEFAULT 'PENDING';",
      "ALTER TABLE ephemeral_appointments ADD COLUMN verification_step TEXT DEFAULT 'ARRIVED';",
      "ALTER TABLE ephemeral_appointments ADD COLUMN rescheduled_date TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN rescheduled_time TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN party_size INTEGER;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN notes TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN merchant_notes TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN customer_email TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN completed_at INTEGER;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN reservee_encrypted_data TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN reservee_iv TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN reservee_salt TEXT;",
      "ALTER TABLE stores ADD COLUMN owner_email TEXT;",
      "ALTER TABLE stores ADD COLUMN merchant_account_id TEXT;",
      "ALTER TABLE stores ADD COLUMN live_seating_status TEXT DEFAULT 'AVAILABLE';",
      "ALTER TABLE stores ADD COLUMN custom_seating_note TEXT;",
      "ALTER TABLE stores ADD COLUMN verified_at INTEGER;",
      "ALTER TABLE stores ADD COLUMN deactivation_reason TEXT;",
      "ALTER TABLE stores ADD COLUMN menu_mode TEXT DEFAULT 'STRUCTURED';",
      "ALTER TABLE stores ADD COLUMN menu_status TEXT DEFAULT 'PUBLISHED';",
      "ALTER TABLE stores ADD COLUMN visual_menu_images TEXT;",
      "ALTER TABLE stores ADD COLUMN menu_sections TEXT;",
      "ALTER TABLE store_promotions ADD COLUMN start_date INTEGER;",
      "ALTER TABLE store_promotions ADD COLUMN min_party_size INTEGER;",
      "ALTER TABLE store_promotions ADD COLUMN max_redemptions INTEGER;",
      "ALTER TABLE store_promotions ADD COLUMN current_redemptions INTEGER DEFAULT 0;",
      "ALTER TABLE store_promotions ADD COLUMN discount_type TEXT DEFAULT 'PERCENTAGE';",
      "ALTER TABLE store_promotions ADD COLUMN discount_value REAL;",
      "ALTER TABLE store_promotions ADD COLUMN complimentary_item TEXT;",
      "ALTER TABLE store_promotions ADD COLUMN valid_days TEXT DEFAULT '[\"Mon\",\"Tue\",\"Wed\",\"Thu\",\"Fri\",\"Sat\",\"Sun\"]';",
      "ALTER TABLE stores ADD COLUMN reservation_unit_label TEXT DEFAULT 'Table';",
      "ALTER TABLE stores ADD COLUMN sponsored_early_access INTEGER DEFAULT 0;",
      "ALTER TABLE stores ADD COLUMN video_url TEXT;",
      "ALTER TABLE stores ADD COLUMN catalog_enabled INTEGER DEFAULT 1;",
      "ALTER TABLE stores ADD COLUMN catalog_title TEXT;",
      "ALTER TABLE stores ADD COLUMN catalog_icon TEXT;",
      "ALTER TABLE stores ADD COLUMN landmark_notes TEXT;",
      "ALTER TABLE stores ADD COLUMN parking_info TEXT;",
      "ALTER TABLE stores ADD COLUMN payment_methods TEXT;",
      "ALTER TABLE stores ADD COLUMN reservation_policy TEXT;",
      "ALTER TABLE stores ADD COLUMN social_links TEXT;",
      "ALTER TABLE stores ADD COLUMN lifecycle_status TEXT DEFAULT 'ACTIVE';",
      "ALTER TABLE stores ADD COLUMN paused_until_note TEXT;",
      "ALTER TABLE stores ADD COLUMN reopen_date TEXT;",
      "ALTER TABLE stores ADD COLUMN for_sale_token TEXT;",
      "ALTER TABLE stores ADD COLUMN closed_notice TEXT;",
      "ALTER TABLE merchant_api_keys ADD COLUMN requests_per_minute INTEGER DEFAULT 30;",
      "ALTER TABLE merchant_api_keys ADD COLUMN daily_quota INTEGER DEFAULT 5000;",
      "ALTER TABLE merchant_api_keys ADD COLUMN scopes TEXT DEFAULT '[\"bookings:read\",\"availability:write\",\"catalog:read\"]';",
      "ALTER TABLE merchant_api_keys ADD COLUMN ip_allowlist TEXT;",
      "ALTER TABLE merchant_api_keys ADD COLUMN expires_at INTEGER;",
      "ALTER TABLE admin_staff ADD COLUMN permissions_json TEXT;",
      "ALTER TABLE admin_staff ADD COLUMN menu_visibility_mode TEXT DEFAULT 'GRAY_OUT';",
      "ALTER TABLE admin_staff ADD COLUMN totp_secret TEXT;",
      "ALTER TABLE admin_staff ADD COLUMN totp_enabled INTEGER DEFAULT 0;",
      "ALTER TABLE admin_staff ADD COLUMN backup_codes_json TEXT;",
      "ALTER TABLE stores ADD COLUMN reservation_fee_enabled INTEGER DEFAULT 0;",
      "ALTER TABLE stores ADD COLUMN reservation_fee_amount REAL DEFAULT 0;",
      "ALTER TABLE stores ADD COLUMN reservation_fee_label TEXT;",
      "ALTER TABLE stores ADD COLUMN reservation_fee_qr_url TEXT;",
      "ALTER TABLE stores ADD COLUMN reservation_fee_policy TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN payment_receipt_data TEXT;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN payment_verified INTEGER DEFAULT 0;",
      "ALTER TABLE ephemeral_appointments ADD COLUMN payment_verified_at INTEGER;",
      "ALTER TABLE platform_feedback ADD COLUMN attachments_json TEXT;",
      "ALTER TABLE stores ADD COLUMN booking_code TEXT;",
    ];

    for (const sql of safeAddColumns) {
      try {
        this.db.exec(sql);
      } catch {
        // Column already exists
      }
    }

    try {
      this.db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_stores_booking_code ON stores(booking_code);");
    } catch {
      // Index exists
    }

    // Backfill booking_code for any existing stores missing one
    try {
      const missingCodes = this.db
        .prepare("SELECT id, name FROM stores WHERE booking_code IS NULL OR TRIM(booking_code) = ''")
        .all() as Array<{ id: string; name: string }>;
      if (missingCodes.length > 0) {
        const updateCodeStmt = this.db.prepare("UPDATE stores SET booking_code = ? WHERE id = ?");
        for (const row of missingCodes) {
          updateCodeStmt.run(this.generateUniqueBookingCode(row.name), row.id);
        }
      }
    } catch {
      // Ignore if table not ready
    }

    try {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS custom_categories (
          id TEXT PRIMARY KEY,
          category_name TEXT NOT NULL,
          submitted_by_store_id TEXT NOT NULL,
          submitted_by_store_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
          reviewed_by TEXT,
          created_at INTEGER NOT NULL,
          reviewed_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_custom_categories_status ON custom_categories(status);

        CREATE TABLE IF NOT EXISTS merchants (
          id TEXT PRIMARY KEY,
          account_name TEXT NOT NULL,
          account_type TEXT NOT NULL DEFAULT 'SINGLE',
          owner_email TEXT NOT NULL,
          phone TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_merchants_email ON merchants(owner_email);

        CREATE TABLE IF NOT EXISTS store_transfer_tokens (
          token TEXT PRIMARY KEY,
          store_id TEXT NOT NULL,
          from_email TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          used_at INTEGER,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_transfer_tokens_store ON store_transfer_tokens(store_id);

        CREATE TABLE IF NOT EXISTS ownership_claims (
          id TEXT PRIMARY KEY,
          store_id TEXT NOT NULL,
          store_name TEXT NOT NULL,
          claimant_merchant_id TEXT NOT NULL,
          claimant_email TEXT NOT NULL,
          proof_notes TEXT NOT NULL,
          domain_verified TEXT,
          status TEXT NOT NULL DEFAULT 'PENDING',
          reviewed_by TEXT,
          review_reason TEXT,
          created_at INTEGER NOT NULL,
          reviewed_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_ownership_claims_status ON ownership_claims(status);

        CREATE TABLE IF NOT EXISTS city_search_stats (
          city_name TEXT PRIMARY KEY,
          search_count INTEGER NOT NULL DEFAULT 1,
          is_pinned INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_city_search_count ON city_search_stats(search_count DESC);

        CREATE TABLE IF NOT EXISTS platform_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS reservation_chat_messages (
          id TEXT PRIMARY KEY,
          reservation_code TEXT NOT NULL,
          store_id TEXT NOT NULL,
          sender_role TEXT NOT NULL CHECK(sender_role IN ('CUSTOMER', 'MERCHANT')),
          ciphertext TEXT NOT NULL,
          iv TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_chat_reservation_code ON reservation_chat_messages(reservation_code, created_at);

        CREATE TABLE IF NOT EXISTS site_policies (
          slug TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          effective_date TEXT NOT NULL,
          sections_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS merchant_api_daily_quota (
          id TEXT PRIMARY KEY,
          api_key_id TEXT NOT NULL,
          utc_date TEXT NOT NULL,
          request_count INTEGER NOT NULL DEFAULT 0
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_api_daily_quota ON merchant_api_daily_quota(api_key_id, utc_date);

        CREATE TABLE IF NOT EXISTS platform_feedback (
          id TEXT PRIMARY KEY,
          feedback_type TEXT NOT NULL,
          subject TEXT NOT NULL,
          description TEXT NOT NULL,
          affected_page TEXT,
          email TEXT,
          attachments_json TEXT,
          status TEXT NOT NULL DEFAULT 'OPEN',
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_feedback_status ON platform_feedback(status, created_at DESC);

        CREATE TABLE IF NOT EXISTS staff_shifts (
          id TEXT PRIMARY KEY,
          actor_id TEXT NOT NULL,
          actor_name TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          clock_in_at INTEGER NOT NULL,
          clock_out_at INTEGER,
          notes TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_staff_shifts_actor ON staff_shifts(actor_id, clock_in_at DESC);

        CREATE TABLE IF NOT EXISTS admin_cases (
          id TEXT PRIMARY KEY,
          queue_type TEXT NOT NULL,
          subject TEXT NOT NULL,
          summary TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'OPEN',
          department TEXT NOT NULL DEFAULT 'MODERATION',
          priority TEXT NOT NULL DEFAULT 'NORMAL',
          related_store_id TEXT,
          error_code TEXT,
          assigned_to TEXT,
          created_by TEXT NOT NULL,
          resolution_notes TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_admin_cases_queue ON admin_cases(queue_type, status, updated_at DESC);

        CREATE TABLE IF NOT EXISTS admin_chat_messages (
          id TEXT PRIMARY KEY,
          channel TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          sender_role TEXT NOT NULL,
          recipient_id TEXT,
          case_id TEXT,
          mentions TEXT,
          message TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_admin_chat_channel ON admin_chat_messages(channel, created_at ASC);
      `);
    } catch {
      // ignore
    }

    try {
      this.db.exec("ALTER TABLE city_search_stats ADD COLUMN is_pinned INTEGER DEFAULT 0;");
    } catch {
      // Column already exists
    }

    try {
      this.db.exec("CREATE INDEX IF NOT EXISTS idx_stores_brand ON stores(brand_id);");
      this.db.exec("CREATE INDEX IF NOT EXISTS idx_stores_province ON stores(province);");
      this.db.exec("CREATE INDEX IF NOT EXISTS idx_stores_city ON stores(city);");
      this.db.exec("CREATE INDEX IF NOT EXISTS idx_stores_barangay ON stores(barangay);");
    } catch {
      // ignore
    }

    // Ensure initial localhost allowlist entries exist
    const insertIp = this.db.prepare(
      "INSERT OR IGNORE INTO admin_ip_allowlist (ip, label, added_at) VALUES (?, ?, ?)"
    );
    const now = Date.now();
    insertIp.run("127.0.0.1", "Localhost IPv4", now);
    insertIp.run("::1", "Localhost IPv6", now);
    insertIp.run("localhost", "Localhost Named", now);
  }

  // --- Store Operations ---

  public generateUniqueBookingCode(storeName: string): string {
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    const prefix = storeName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .replace(/[0oil]/g, "")
      .slice(0, 3);
    const checkStmt = this.db.prepare("SELECT 1 FROM stores WHERE LOWER(booking_code) = LOWER(?) LIMIT 1");
    for (let attempt = 0; attempt < 20; attempt++) {
      const randBytes = nodeCrypto.randomBytes(6);
      const suffixLen = prefix.length >= 2 ? 4 : 6;
      let suffix = "";
      for (let i = 0; i < suffixLen; i++) {
        suffix += alphabet[randBytes[i] % alphabet.length];
      }
      const candidate = `${prefix}${suffix}`;
      if (!checkStmt.get(candidate)) {
        return candidate;
      }
    }
    return `st${nodeCrypto.randomBytes(4).toString("hex")}`;
  }

  public createStore(params: CreateStoreParams): StoreListing {
    const now = Date.now();
    const bookingCode = this.generateUniqueBookingCode(params.name);
    const stmt = this.db.prepare(`
      INSERT INTO stores (
        id, name, category, description, address, city, province, price_level, reco_count, business_hours,
        latitude, longitude, maps_url, phone, email,
        public_key, encrypted_private_key, key_salt, key_iv,
        auth_hash, auth_salt, brand_id,
        logo_url, barangay, category_tags,
        owner_email, merchant_account_id, booking_code,
        verification_status, attestation_consented,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        'PENDING_REVIEW', ?,
        ?, ?
      )
    `);

    stmt.run(
      params.id,
      params.name,
      params.category,
      params.description || null,
      params.address,
      params.city || null,
      params.province || null,
      params.priceLevel || "₱₱",
      params.recoCount || 0,
      params.businessHours || "Mon - Sun: 9:00 AM - 9:00 PM",
      params.latitude,
      params.longitude,
      params.mapsUrl,
      params.phone,
      params.email,
      params.publicKeySpki,
      params.encryptedPrivateKey,
      params.keySalt,
      params.keyIv,
      params.authHash || null,
      params.authSalt || null,
      params.brandId || null,
      params.logoUrl || null,
      params.barangay || null,
      params.categoryTags ? JSON.stringify(params.categoryTags) : null,
      (params.ownerEmail || params.email).toLowerCase(),
      params.merchantAccountId || null,
      bookingCode,
      params.attestationConsented ? 1 : 0,
      now,
      now
    );

    return {
      id: params.id,
      name: params.name,
      category: params.category,
      categoryTags: params.categoryTags,
      logoUrl: params.logoUrl,
      description: params.description,
      address: params.address,
      barangay: params.barangay,
      city: params.city,
      province: params.province,
      priceLevel: params.priceLevel || "₱₱",
      recoCount: params.recoCount || 0,
      businessHours: params.businessHours,
      latitude: params.latitude,
      longitude: params.longitude,
      mapsUrl: params.mapsUrl,
      phone: params.phone,
      email: params.email,
      publicKeySpki: params.publicKeySpki,
      verificationStatus: "PENDING_REVIEW",
      attestationConsented: params.attestationConsented,
      brandId: params.brandId,
      bookingCode,
      createdAt: now,
      updatedAt: now,
    };
  }

  public updateStoreAuth(storeId: string, authHash: string, authSalt: string): void {
    const stmt = this.db.prepare(
      "UPDATE stores SET auth_hash = ?, auth_salt = ?, updated_at = ? WHERE id = ?"
    );
    stmt.run(authHash, authSalt, Date.now(), storeId);
  }

  public getStoreByIdentifier(identifier: string): StoreDbRow | null {
    const raw = identifier.trim();
    const normalized = raw.toLowerCase();

    // 1. Direct match on Store ID, Email, or raw Phone
    const directStmt = this.db.prepare(
      "SELECT * FROM stores WHERE LOWER(id) = ? OR LOWER(email) = ? OR phone = ?"
    );
    const direct = directStmt.get(normalized, normalized, raw) as StoreDbRow | undefined;
    if (direct) return direct;

    // 2. Normalized Philippine Phone variants (+639..., 09..., 9...)
    const digits = raw.replace(/\D/g, "");
    const phoneVariants = new Set<string>();
    phoneVariants.add(raw);

    if (digits.startsWith("63") && digits.length === 12) {
      phoneVariants.add("+" + digits);
      phoneVariants.add("0" + digits.slice(2));
      phoneVariants.add(digits.slice(2));
    } else if (digits.startsWith("0") && digits.length === 11) {
      phoneVariants.add("+63" + digits.slice(1));
      phoneVariants.add(digits);
      phoneVariants.add(digits.slice(1));
    } else if (digits.length === 10 && digits.startsWith("9")) {
      phoneVariants.add("+63" + digits);
      phoneVariants.add("0" + digits);
      phoneVariants.add(digits);
    }

    for (const variant of phoneVariants) {
      const pStmt = this.db.prepare("SELECT * FROM stores WHERE phone = ? OR phone = ?");
      const pRow = pStmt.get(variant, "+" + variant.replace(/^\+/, "")) as StoreDbRow | undefined;
      if (pRow) return pRow;
    }

    // 3. Match Store Name (case-insensitive exact)
    const nameStmt = this.db.prepare("SELECT * FROM stores WHERE LOWER(name) = ?");
    const nameRow = nameStmt.get(normalized) as StoreDbRow | undefined;
    if (nameRow) return nameRow;

    return null;
  }

  public checkLoginLockout(
    identifier: string,
    ip: string
  ): { isLocked: boolean; lockedUntil?: number; remainingAttempts: number } {
    const now = Date.now();
    const stmt = this.db.prepare(
      "SELECT * FROM login_attempts WHERE identifier = ? AND ip = ?"
    );
    const row = stmt.get(identifier.trim().toLowerCase(), ip) as
      | { attempt_count: number; locked_until: number }
      | undefined;

    if (!row) {
      return { isLocked: false, remainingAttempts: 5 };
    }

    if (row.locked_until > now) {
      return { isLocked: true, lockedUntil: row.locked_until, remainingAttempts: 0 };
    }

    return { isLocked: false, remainingAttempts: Math.max(0, 5 - row.attempt_count) };
  }

  public recordLoginAttempt(
    identifier: string,
    ip: string,
    success: boolean
  ): { isLocked: boolean; remainingAttempts: number; lockedUntil?: number } {
    const now = Date.now();
    const idKey = identifier.trim().toLowerCase();

    if (success) {
      const del = this.db.prepare(
        "DELETE FROM login_attempts WHERE identifier = ? AND ip = ?"
      );
      del.run(idKey, ip);
      return { isLocked: false, remainingAttempts: 5 };
    }

    const existing = this.db
      .prepare("SELECT * FROM login_attempts WHERE identifier = ? AND ip = ?")
      .get(idKey, ip) as { id: string; attempt_count: number; locked_until: number } | undefined;

    if (!existing) {
      const id = "att_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
      this.db
        .prepare(
          "INSERT INTO login_attempts (id, identifier, ip, attempt_count, locked_until, last_attempt) VALUES (?, ?, ?, 1, 0, ?)"
        )
        .run(id, idKey, ip, now);
      return { isLocked: false, remainingAttempts: 4 };
    }

    const newCount = existing.attempt_count + 1;
    if (newCount >= 5) {
      const lockedUntil = now + 15 * 60 * 1000; // 15 minutes
      this.db
        .prepare(
          "UPDATE login_attempts SET attempt_count = ?, locked_until = ?, last_attempt = ? WHERE id = ?"
        )
        .run(newCount, lockedUntil, now, existing.id);

      this.recordAuditLog(
        "LOGIN_BRUTE_FORCE_LOCKOUT",
        idKey,
        ip,
        JSON.stringify({ attempts: newCount, lockedUntil })
      );

      return { isLocked: true, remainingAttempts: 0, lockedUntil };
    }

    this.db
      .prepare(
        "UPDATE login_attempts SET attempt_count = ?, last_attempt = ? WHERE id = ?"
      )
      .run(newCount, now, existing.id);

    return { isLocked: false, remainingAttempts: Math.max(0, 5 - newCount) };
  }

  public createSession(
    sessionId: string,
    storeId: string,
    csrfToken: string,
    expiresAt: number
  ): void {
    const stmt = this.db.prepare(
      "INSERT INTO merchant_sessions (id, store_id, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?)"
    );
    stmt.run(sessionId, storeId, csrfToken, Date.now(), expiresAt);
  }

  public deleteSession(sessionId: string): void {
    const stmt = this.db.prepare("DELETE FROM merchant_sessions WHERE id = ?");
    stmt.run(sessionId);
  }

  public getSession(
    sessionId: string
  ): { id: string; store_id: string; csrf_token: string; expires_at: number } | null {
    const stmt = this.db.prepare("SELECT * FROM merchant_sessions WHERE id = ?");
    const row = stmt.get(sessionId) as
      | { id: string; store_id: string; csrf_token: string; expires_at: number }
      | undefined;
    if (!row) return null;
    if (Date.now() > row.expires_at) {
      this.deleteSession(sessionId);
      return null;
    }
    return row;
  }

  public getStoreById(id: string): StoreListing | null {
    const stmt = this.db.prepare("SELECT * FROM stores WHERE id = ?");
    const row = stmt.get(id) as StoreDbRow | undefined;
    if (!row) return null;
    const store = this.mapStoreRow(row);
    return this.attachPromosAndBrands([store])[0];
  }

  public getStoreByBookingCode(code: string): StoreListing | null {
    const cleaned = code.trim().replace(/^\/+|\/+$/g, "");
    if (!cleaned) return null;
    const stmt = this.db.prepare(
      "SELECT * FROM stores WHERE LOWER(booking_code) = LOWER(?) OR id = ? LIMIT 1"
    );
    const row = stmt.get(cleaned, cleaned) as StoreDbRow | undefined;
    if (!row) return null;
    const store = this.mapStoreRow(row);
    return this.attachPromosAndBrands([store])[0];
  }

  public getMerchantVaultRecord(id: string): MerchantVaultRecord | null {
    const stmt = this.db.prepare("SELECT * FROM stores WHERE id = ?");
    const row = stmt.get(id) as StoreDbRow | undefined;
    if (!row || !row.encrypted_private_key) return null;

    const base = this.mapStoreRow(row);
    return {
      ...base,
      encryptedPrivateKey: row.encrypted_private_key,
      keySalt: row.key_salt || "",
      keyIv: row.key_iv || "",
    };
  }

  public listStores(filter?: {
    category?: StoreCategory;
    categories?: string[];
    priceLevels?: string[];
    city?: string;
    barangay?: string;
    status?: StoreVerificationStatus;
    searchQuery?: string;
    province?: string;
    userLat?: number;
    userLng?: number;
    brandId?: string;
    includeDeactivated?: boolean;
    sortBy?: "distance" | "price_asc" | "price_desc" | "rating" | "newest";
    limit?: number;
    offset?: number;
  }): StoreListing[] {
    let query = "SELECT * FROM stores WHERE 1=1";
    const params: (string | number)[] = [];

    if (!filter?.includeDeactivated) {
      if (filter?.status) {
        query += " AND verification_status = ?";
        params.push(filter.status);
      } else {
        query += " AND verification_status IN ('VERIFIED', 'PENDING_REVIEW')";
      }
      query += " AND COALESCE(lifecycle_status, 'ACTIVE') != 'PAUSED'";
    } else if (filter?.status) {
      query += " AND verification_status = ?";
      params.push(filter.status);
    }

    if (filter?.categories && filter.categories.length > 0) {
      const catPlaceholders = filter.categories.map(() => "?").join(",");
      const tagConditions = filter.categories.map(() => "category_tags LIKE ?").join(" OR ");
      query += ` AND (category IN (${catPlaceholders}) OR ${tagConditions})`;
      params.push(...filter.categories);
      for (const cat of filter.categories) {
        params.push(`%${cat}%`);
      }
    } else if (filter?.category) {
      query += " AND category = ?";
      params.push(filter.category);
    }

    if (filter?.priceLevels && filter.priceLevels.length > 0) {
      const plPlaceholders = filter.priceLevels.map(() => "?").join(",");
      query += ` AND price_level IN (${plPlaceholders})`;
      params.push(...filter.priceLevels);
    }

    if (filter?.province && filter.province !== "ALL") {
      query += " AND (province = ? OR address LIKE ? OR city LIKE ?)";
      params.push(filter.province, `%${filter.province}%`, `%${filter.province}%`);
    }

    if (filter?.city && filter.city !== "ALL") {
      query += " AND (city LIKE ? OR address LIKE ?)";
      params.push(`%${filter.city}%`, `%${filter.city}%`);
    }

    if (filter?.barangay && filter.barangay !== "ALL") {
      query += " AND (barangay LIKE ? OR address LIKE ?)";
      params.push(`%${filter.barangay}%`, `%${filter.barangay}%`);
    }

    if (filter?.brandId) {
      query += " AND brand_id = ?";
      params.push(filter.brandId);
    }

    if (filter?.searchQuery && filter.searchQuery.trim().length > 0) {
      query += ` AND (
        name LIKE ? OR
        address LIKE ? OR
        description LIKE ? OR
        city LIKE ? OR
        province LIKE ? OR
        barangay LIKE ? OR
        category LIKE ? OR
        category_tags LIKE ? OR
        amenities LIKE ? OR
        menu_sections LIKE ?
      )`;
      const term = `%${filter.searchQuery.trim()}%`;
      params.push(term, term, term, term, term, term, term, term, term, term);
    }

    if (filter?.sortBy === "price_asc") {
      query += " ORDER BY CASE price_level WHEN '₱' THEN 1 WHEN '₱₱' THEN 2 WHEN '₱₱₱' THEN 3 WHEN '₱₱₱₱' THEN 4 ELSE 2 END ASC, created_at DESC";
    } else if (filter?.sortBy === "price_desc") {
      query += " ORDER BY CASE price_level WHEN '₱' THEN 1 WHEN '₱₱' THEN 2 WHEN '₱₱₱' THEN 3 WHEN '₱₱₱₱' THEN 4 ELSE 2 END DESC, created_at DESC";
    } else if (filter?.sortBy === "rating") {
      query += " ORDER BY COALESCE(google_rating, 0) DESC, created_at DESC";
    } else {
      query += " ORDER BY created_at DESC";
    }

    const limit = filter?.limit;
    const offset = filter?.offset;

    // If no distance sorting needed, apply LIMIT/OFFSET directly in SQL
    if (filter?.userLat === undefined || filter?.userLng === undefined) {
      if (limit !== undefined && limit > 0) {
        query += " LIMIT ?";
        params.push(limit);
        if (offset !== undefined && offset > 0) {
          query += " OFFSET ?";
          params.push(offset);
        }
      }
    }

    const stmt = this.getCachedStatement(query);
    const rows = stmt.all(...params) as unknown as StoreDbRow[];
    let listings = rows.map((r) => this.mapStoreRow(r));

    if (filter?.userLat !== undefined && filter?.userLng !== undefined) {
      const uLat = filter.userLat;
      const uLng = filter.userLng;
      listings = listings
        .map((store) => ({
          ...store,
          distanceKm: this.calculateHaversine(uLat, uLng, store.latitude, store.longitude),
        }))
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

      if (offset !== undefined || limit !== undefined) {
        const start = offset || 0;
        const end = limit !== undefined ? start + limit : undefined;
        listings = listings.slice(start, end);
      }
    }

    if (filter?.limit !== undefined || filter?.brandId !== undefined) {
      this.attachPromosAndBrands(listings);
    }

    return listings;
  }

  /**
   * Backward-compatible alias for `listStoresPaginated` so callers or cached HMR
   * chunks referencing `getStoresPaginated` continue to work seamlessly.
   */
  public getStoresPaginated(
    filter?: Parameters<DatabaseManager["listStoresPaginated"]>[0]
  ): PaginatedStoreResult {
    return this.listStoresPaginated(filter);
  }

  public listStoresPaginated(filter?: {
    category?: StoreCategory;
    categories?: string[];
    priceLevels?: string[];
    city?: string;
    barangay?: string;
    status?: StoreVerificationStatus;
    searchQuery?: string;
    province?: string;
    userLat?: number;
    userLng?: number;
    brandId?: string;
    includeDeactivated?: boolean;
    sortBy?: "distance" | "price_asc" | "price_desc" | "rating" | "newest";
    limit?: number;
    offset?: number;
  }): PaginatedStoreResult {
    const limit = Math.max(1, Math.min(filter?.limit || 12, 50));
    const offset = Math.max(0, filter?.offset || 0);

    // Get total count
    let countQuery = "SELECT COUNT(*) as total FROM stores WHERE 1=1";
    const countParams: (string | number)[] = [];

    if (!filter?.includeDeactivated) {
      if (filter?.status) {
        countQuery += " AND verification_status = ?";
        countParams.push(filter.status);
      } else {
        countQuery += " AND verification_status IN ('VERIFIED', 'PENDING_REVIEW')";
      }
      countQuery += " AND COALESCE(lifecycle_status, 'ACTIVE') != 'PAUSED'";
    } else if (filter?.status) {
      countQuery += " AND verification_status = ?";
      countParams.push(filter.status);
    }

    if (filter?.categories && filter.categories.length > 0) {
      const catPlaceholders = filter.categories.map(() => "?").join(",");
      const tagConditions = filter.categories.map(() => "category_tags LIKE ?").join(" OR ");
      countQuery += ` AND (category IN (${catPlaceholders}) OR ${tagConditions})`;
      countParams.push(...filter.categories);
      for (const cat of filter.categories) {
        countParams.push(`%${cat}%`);
      }
    } else if (filter?.category) {
      countQuery += " AND category = ?";
      countParams.push(filter.category);
    }

    if (filter?.priceLevels && filter.priceLevels.length > 0) {
      const plPlaceholders = filter.priceLevels.map(() => "?").join(",");
      countQuery += ` AND price_level IN (${plPlaceholders})`;
      countParams.push(...filter.priceLevels);
    }

    if (filter?.province && filter.province !== "ALL") {
      countQuery += " AND (province = ? OR address LIKE ? OR city LIKE ?)";
      countParams.push(filter.province, `%${filter.province}%`, `%${filter.province}%`);
    }

    if (filter?.city && filter.city !== "ALL") {
      countQuery += " AND (city LIKE ? OR address LIKE ?)";
      countParams.push(`%${filter.city}%`, `%${filter.city}%`);
    }

    if (filter?.barangay && filter.barangay !== "ALL") {
      countQuery += " AND (barangay LIKE ? OR address LIKE ?)";
      countParams.push(`%${filter.barangay}%`, `%${filter.barangay}%`);
    }

    if (filter?.brandId) {
      countQuery += " AND brand_id = ?";
      countParams.push(filter.brandId);
    }

    if (filter?.searchQuery && filter.searchQuery.trim().length > 0) {
      countQuery += ` AND (
        name LIKE ? OR
        address LIKE ? OR
        description LIKE ? OR
        city LIKE ? OR
        province LIKE ? OR
        barangay LIKE ? OR
        category LIKE ? OR
        category_tags LIKE ? OR
        amenities LIKE ? OR
        menu_sections LIKE ?
      )`;
      const term = `%${filter.searchQuery.trim()}%`;
      countParams.push(term, term, term, term, term, term, term, term, term, term);
    }

    const countStmt = this.getCachedStatement(countQuery);
    const countRow = countStmt.get(...countParams) as { total: number } | undefined;
    const total = countRow ? countRow.total : 0;

    const stores = this.listStores({
      ...filter,
      limit,
      offset,
    });

    const hasMore = offset + stores.length < total;

    return {
      stores,
      total,
      hasMore,
      offset,
      limit,
    };
  }

  public updateStoreStatus(
    id: string,
    status: StoreVerificationStatus,
    reason?: string
  ): boolean {
    const now = Date.now();
    let sql = "UPDATE stores SET verification_status = ?, updated_at = ?";
    const params: (string | number)[] = [status, now];
    if (status === "VERIFIED") {
      sql += ", verified_at = ?";
      params.push(now);
    }
    if (reason !== undefined) {
      sql += ", deactivation_reason = ?";
      params.push(reason);
    }
    sql += " WHERE id = ?";
    params.push(id);
    const stmt = this.db.prepare(sql);
    stmt.run(...params);
    return true;
  }

  // --- Multi-Store Branch & Merchant Account Operations ---

  public listStoresByOwner(ownerEmailOrId: string): StoreListing[] {
    const norm = ownerEmailOrId.trim().toLowerCase();
    const stmt = this.db.prepare(
      "SELECT * FROM stores WHERE LOWER(owner_email) = ? OR LOWER(email) = ? OR LOWER(merchant_account_id) = ? OR phone = ? ORDER BY created_at DESC"
    );
    const rows = stmt.all(norm, norm, norm, ownerEmailOrId.trim()) as unknown as StoreDbRow[];
    const listings = rows.map((r) => this.mapStoreRow(r));
    return this.attachPromosAndBrands(listings);
  }

  public upsertMerchantAccount(params: {
    id?: string;
    accountName: string;
    accountType: "SINGLE" | "UMBRELLA";
    ownerEmail: string;
    phone?: string;
    storeId?: string;
  }): MerchantAccountRecord {
    const now = Date.now();
    const normEmail = params.ownerEmail.trim().toLowerCase();
    const existing = this.db
      .prepare("SELECT * FROM merchants WHERE LOWER(owner_email) = ? OR id = ?")
      .get(normEmail, params.id || "") as
      | {
          id: string;
          account_name: string;
          account_type: string;
          owner_email: string;
          phone: string | null;
          created_at: number;
          updated_at: number;
        }
      | undefined;

    const id = existing?.id || params.id || "merch_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);

    if (existing) {
      this.db
        .prepare("UPDATE merchants SET account_name = ?, account_type = ?, phone = COALESCE(?, phone), updated_at = ? WHERE id = ?")
        .run(params.accountName.trim(), params.accountType, params.phone || null, now, id);
    } else {
      this.db
        .prepare(
          "INSERT INTO merchants (id, account_name, account_type, owner_email, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .run(id, params.accountName.trim(), params.accountType, normEmail, params.phone || null, now, now);
    }

    if (params.storeId) {
      this.db
        .prepare("UPDATE stores SET merchant_account_id = ?, owner_email = ?, updated_at = ? WHERE id = ?")
        .run(id, normEmail, now, params.storeId);

      // If UMBRELLA company, also create/link BrandGroup so consumer storefront reflects umbrella group
      if (params.accountType === "UMBRELLA") {
        const store = this.getStoreById(params.storeId);
        if (store && !store.brandId) {
          const brand = this.createBrandGroup({ name: params.accountName.trim() });
          this.linkStoreToBrand(params.storeId, brand.id);
        }
      }
    }

    return {
      id,
      accountName: params.accountName.trim(),
      accountType: params.accountType,
      ownerEmail: normEmail,
      phone: params.phone,
      createdAt: existing?.created_at || now,
      updatedAt: now,
    };
  }

  public getMerchantAccount(ownerEmailOrId: string): MerchantAccountRecord | null {
    const norm = ownerEmailOrId.trim().toLowerCase();
    const row = this.db
      .prepare("SELECT * FROM merchants WHERE LOWER(owner_email) = ? OR LOWER(id) = ?")
      .get(norm, norm) as
      | {
          id: string;
          account_name: string;
          account_type: string;
          owner_email: string;
          phone: string | null;
          created_at: number;
          updated_at: number;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      accountName: row.account_name,
      accountType: (row.account_type as "SINGLE" | "UMBRELLA") || "SINGLE",
      ownerEmail: row.owner_email,
      phone: row.phone || undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // --- Store Ownership Transfer & Claims ---

  public generateStoreTransferToken(storeId: string, fromEmail: string): StoreTransferTokenRecord {
    const now = Date.now();
    const expiresAt = now + 24 * 60 * 60 * 1000; // 24 hours
    const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase() + "-" + Math.random().toString(36).substring(2, 6).toUpperCase();
    const token = `CXV-XFER-2026-${randomPart}`;

    this.db
      .prepare(
        "INSERT INTO store_transfer_tokens (token, store_id, from_email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .run(token, storeId, fromEmail.toLowerCase(), expiresAt, now);

    const store = this.getStoreById(storeId);
    return {
      token,
      storeId,
      storeName: store?.name,
      fromEmail: fromEmail.toLowerCase(),
      expiresAt,
      createdAt: now,
    };
  }

  public redeemStoreTransferToken(
    token: string,
    targetStoreRecord: StoreDbRow
  ): { success: boolean; error?: string; transferredStore?: StoreListing } {
    const cleanToken = token.trim().toUpperCase();
    const now = Date.now();
    const row = this.db
      .prepare("SELECT * FROM store_transfer_tokens WHERE UPPER(token) = ?")
      .get(cleanToken) as
      | {
          token: string;
          store_id: string;
          from_email: string;
          expires_at: number;
          used_at: number | null;
          created_at: number;
        }
      | undefined;

    if (!row) {
      return { success: false, error: "Invalid ownership transfer code." };
    }
    if (row.used_at) {
      return { success: false, error: "This ownership transfer code has already been redeemed." };
    }
    if (row.expires_at < now) {
      return { success: false, error: "This ownership transfer code has expired (24-hour validity)." };
    }

    const newOwnerEmail = (targetStoreRecord.owner_email || targetStoreRecord.email).toLowerCase();
    const newMerchantId = targetStoreRecord.merchant_account_id || null;

    // Transfer ownership AND sync auth/keypair to the receiving merchant's credentials so they can switch into it seamlessly
    this.db
      .prepare(`
        UPDATE stores 
        SET owner_email = ?,
            merchant_account_id = COALESCE(?, merchant_account_id),
            public_key = COALESCE(?, public_key),
            encrypted_private_key = COALESCE(?, encrypted_private_key),
            key_salt = COALESCE(?, key_salt),
            key_iv = COALESCE(?, key_iv),
            auth_hash = COALESCE(?, auth_hash),
            auth_salt = COALESCE(?, auth_salt),
            updated_at = ?
        WHERE id = ?
      `)
      .run(
        newOwnerEmail,
        newMerchantId,
        targetStoreRecord.public_key,
        targetStoreRecord.encrypted_private_key,
        targetStoreRecord.key_salt,
        targetStoreRecord.key_iv,
        targetStoreRecord.auth_hash,
        targetStoreRecord.auth_salt,
        now,
        row.store_id
      );

    this.db
      .prepare("UPDATE store_transfer_tokens SET used_at = ? WHERE token = ?")
      .run(now, row.token);

    const transferredStore = this.getStoreById(row.store_id) || undefined;
    return { success: true, transferredStore };
  }

  public createOwnershipClaim(params: {
    storeId: string;
    storeName: string;
    claimantMerchantId: string;
    claimantEmail: string;
    proofNotes: string;
    domainVerified?: string;
  }): OwnershipClaimRecord {
    const id = "clm_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    this.db
      .prepare(`
        INSERT INTO ownership_claims (
          id, store_id, store_name, claimant_merchant_id, claimant_email, proof_notes, domain_verified, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `)
      .run(
        id,
        params.storeId,
        params.storeName,
        params.claimantMerchantId,
        params.claimantEmail.toLowerCase(),
        params.proofNotes.trim(),
        params.domainVerified || null,
        now
      );

    return {
      id,
      storeId: params.storeId,
      storeName: params.storeName,
      claimantMerchantId: params.claimantMerchantId,
      claimantEmail: params.claimantEmail.toLowerCase(),
      proofNotes: params.proofNotes.trim(),
      domainVerified: params.domainVerified,
      status: "PENDING",
      createdAt: now,
    };
  }

  public listOwnershipClaims(status?: "PENDING" | "APPROVED" | "REJECTED"): OwnershipClaimRecord[] {
    let sql = "SELECT * FROM ownership_claims";
    const params: string[] = [];
    if (status) {
      sql += " WHERE status = ?";
      params.push(status);
    }
    sql += " ORDER BY created_at DESC";
    const rows = this.db.prepare(sql).all(...params) as unknown as Array<{
      id: string;
      store_id: string;
      store_name: string;
      claimant_merchant_id: string;
      claimant_email: string;
      proof_notes: string;
      domain_verified: string | null;
      status: string;
      reviewed_by: string | null;
      review_reason: string | null;
      created_at: number;
      reviewed_at: number | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      storeId: r.store_id,
      storeName: r.store_name,
      claimantMerchantId: r.claimant_merchant_id,
      claimantEmail: r.claimant_email,
      proofNotes: r.proof_notes,
      domainVerified: r.domain_verified || undefined,
      status: r.status as "PENDING" | "APPROVED" | "REJECTED",
      reviewedBy: r.reviewed_by || undefined,
      reviewReason: r.review_reason || undefined,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at || undefined,
    }));
  }

  public resolveOwnershipClaim(
    id: string,
    action: "APPROVE" | "REJECT",
    reviewedBy: string,
    reason?: string
  ): boolean {
    const now = Date.now();
    const status = action === "APPROVE" ? "APPROVED" : "REJECTED";
    const claim = this.db
      .prepare("SELECT * FROM ownership_claims WHERE id = ?")
      .get(id) as
      | {
          id: string;
          store_id: string;
          claimant_merchant_id: string;
          claimant_email: string;
        }
      | undefined;

    if (!claim) return false;

    this.db
      .prepare(
        "UPDATE ownership_claims SET status = ?, reviewed_by = ?, review_reason = ?, reviewed_at = ? WHERE id = ?"
      )
      .run(status, reviewedBy, reason || null, now, id);

    if (action === "APPROVE") {
      // Find claimant's existing store to copy auth/keypair so they can switch into the claimed store immediately
      const claimantStore = this.db
        .prepare("SELECT * FROM stores WHERE id = ? OR LOWER(owner_email) = ? OR LOWER(email) = ? LIMIT 1")
        .get(claim.claimant_merchant_id, claim.claimant_email.toLowerCase(), claim.claimant_email.toLowerCase()) as
        | StoreDbRow
        | undefined;

      if (claimantStore) {
        this.db
          .prepare(`
            UPDATE stores
            SET owner_email = ?,
                merchant_account_id = COALESCE(?, merchant_account_id),
                public_key = COALESCE(?, public_key),
                encrypted_private_key = COALESCE(?, encrypted_private_key),
                key_salt = COALESCE(?, key_salt),
                key_iv = COALESCE(?, key_iv),
                auth_hash = COALESCE(?, auth_hash),
                auth_salt = COALESCE(?, auth_salt),
                updated_at = ?
            WHERE id = ?
          `)
          .run(
            claim.claimant_email.toLowerCase(),
            claimantStore.merchant_account_id,
            claimantStore.public_key,
            claimantStore.encrypted_private_key,
            claimantStore.key_salt,
            claimantStore.key_iv,
            claimantStore.auth_hash,
            claimantStore.auth_salt,
            now,
            claim.store_id
          );
      } else {
        this.db
          .prepare("UPDATE stores SET owner_email = ?, updated_at = ? WHERE id = ?")
          .run(claim.claimant_email.toLowerCase(), now, claim.store_id);
      }
    }

    return true;
  }

  // --- Custom Category Moderation Queue ---

  public submitCustomCategory(categoryName: string, storeId: string, storeName: string): CustomCategoryRecord {
    const id = "cat_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO custom_categories (id, category_name, submitted_by_store_id, submitted_by_store_name, status, created_at)
      VALUES (?, ?, ?, ?, 'PENDING_APPROVAL', ?)
    `);
    stmt.run(id, categoryName.trim(), storeId, storeName, now);
    return {
      id,
      categoryName: categoryName.trim(),
      submittedByStoreId: storeId,
      submittedByStoreName: storeName,
      status: "PENDING_APPROVAL",
      createdAt: now,
    };
  }

  public listCustomCategories(status?: "PENDING_APPROVAL" | "APPROVED" | "REJECTED"): CustomCategoryRecord[] {
    let sql = "SELECT * FROM custom_categories";
    const params: string[] = [];
    if (status) {
      sql += " WHERE status = ?";
      params.push(status);
    }
    sql += " ORDER BY created_at DESC";
    const rows = this.db.prepare(sql).all(...params) as unknown as Array<{
      id: string;
      category_name: string;
      submitted_by_store_id: string;
      submitted_by_store_name: string;
      status: string;
      reviewed_by: string | null;
      created_at: number;
      reviewed_at: number | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      categoryName: r.category_name,
      submittedByStoreId: r.submitted_by_store_id,
      submittedByStoreName: r.submitted_by_store_name,
      status: r.status as "PENDING_APPROVAL" | "APPROVED" | "REJECTED",
      reviewedBy: r.reviewed_by || undefined,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at || undefined,
    }));
  }

  public resolveCustomCategory(
    id: string,
    action: "APPROVE" | "REJECT",
    reviewedBy: string
  ): boolean {
    const now = Date.now();
    const status = action === "APPROVE" ? "APPROVED" : "REJECTED";
    const stmt = this.db.prepare(
      "UPDATE custom_categories SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?"
    );
    stmt.run(status, reviewedBy, now, id);
    return true;
  }

  // --- Brand Groups (Family Branding) ---

  public createBrandGroup(params: BrandGroupInput): BrandGroup {
    const now = Date.now();
    const id = "brand_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const stmt = this.db.prepare(
      "INSERT INTO brand_groups (id, name, tagline, logo_url, created_at) VALUES (?, ?, ?, ?, ?)"
    );
    stmt.run(id, params.name, params.tagline || null, params.logoUrl || null, now);
    return {
      id,
      name: params.name,
      tagline: params.tagline,
      logoUrl: params.logoUrl,
      branchCount: 0,
      createdAt: now,
    };
  }

  public getBrandGroup(id: string): BrandGroup | null {
    const stmt = this.getCachedStatement("SELECT * FROM brand_groups WHERE id = ?");
    const row = stmt.get(id) as
      | { id: string; name: string; tagline: string | null; logo_url: string | null; created_at: number }
      | undefined;
    if (!row) return null;

    const countStmt = this.getCachedStatement(
      "SELECT COUNT(*) as count FROM stores WHERE brand_id = ? AND verification_status IN ('VERIFIED', 'PENDING_REVIEW')"
    );
    const countRow = countStmt.get(id) as { count: number } | undefined;

    return {
      id: row.id,
      name: row.name,
      tagline: row.tagline || undefined,
      logoUrl: row.logo_url || undefined,
      branchCount: countRow?.count || 0,
      createdAt: row.created_at,
    };
  }

  public linkStoreToBrand(storeId: string, brandId: string): void {
    const stmt = this.db.prepare("UPDATE stores SET brand_id = ?, updated_at = ? WHERE id = ?");
    stmt.run(brandId, Date.now(), storeId);
  }

  // --- Store Promotions (Multi-Promotion & Restricted Coupon Code Engine) ---

  private mapPromoRow(row: {
    id: string;
    store_id: string;
    title: string;
    description: string | null;
    promo_code: string | null;
    discount_type?: string | null;
    discount_percent: number | null;
    discount_value?: number | null;
    complimentary_item?: string | null;
    start_date?: number | null;
    expires_at: number | null;
    min_party_size?: number | null;
    max_redemptions?: number | null;
    current_redemptions?: number | null;
    valid_days?: string | null;
    is_active: number;
    created_at: number;
  }): StorePromotion {
    let validDays: string[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    if (row.valid_days) {
      try {
        const parsed = JSON.parse(row.valid_days);
        if (Array.isArray(parsed)) validDays = parsed;
      } catch {
        // default all days
      }
    }
    return {
      id: row.id,
      storeId: row.store_id,
      title: row.title,
      description: row.description || undefined,
      promoCode: row.promo_code || undefined,
      discountType: (row.discount_type as import("@/lib/schemas/store").PromoDiscountType) || "PERCENTAGE",
      discountPercent: row.discount_percent ?? undefined,
      discountValue: row.discount_value ?? row.discount_percent ?? undefined,
      complimentaryItem: row.complimentary_item || undefined,
      startDate: row.start_date || undefined,
      expiresAt: row.expires_at || undefined,
      minPartySize: row.min_party_size || undefined,
      maxRedemptions: row.max_redemptions || undefined,
      currentRedemptions: row.current_redemptions || 0,
      validDays,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
    };
  }

  public createPromotion(promo: StorePromotionInput & { currentRedemptions?: number }): StorePromotion {
    const now = Date.now();
    const id = promo.id || "promo_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    const discountType = promo.discountType || "PERCENTAGE";
    const discountPercent =
      discountType === "PERCENTAGE"
        ? promo.discountPercent ?? promo.discountValue ?? null
        : promo.discountPercent ?? null;
    const discountValue = promo.discountValue ?? promo.discountPercent ?? null;
    const validDays = promo.validDays || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    const stmt = this.db.prepare(`
      INSERT INTO store_promotions (
        id, store_id, title, description, promo_code,
        discount_type, discount_percent, discount_value, complimentary_item,
        start_date, expires_at, min_party_size, max_redemptions, current_redemptions,
        valid_days, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    stmt.run(
      id,
      promo.storeId,
      promo.title,
      promo.description || null,
      promo.promoCode || null,
      discountType,
      discountPercent,
      discountValue,
      promo.complimentaryItem || null,
      promo.startDate || null,
      promo.expiresAt || null,
      promo.minPartySize || null,
      promo.maxRedemptions || null,
      promo.currentRedemptions || 0,
      JSON.stringify(validDays),
      now
    );

    return {
      id,
      storeId: promo.storeId,
      title: promo.title,
      description: promo.description,
      promoCode: promo.promoCode,
      discountType,
      discountPercent: discountPercent ?? undefined,
      discountValue: discountValue ?? undefined,
      complimentaryItem: promo.complimentaryItem,
      startDate: promo.startDate,
      expiresAt: promo.expiresAt,
      minPartySize: promo.minPartySize,
      maxRedemptions: promo.maxRedemptions,
      currentRedemptions: promo.currentRedemptions || 0,
      validDays,
      isActive: true,
      createdAt: now,
    };
  }

  public listStorePromotions(storeId: string, includeInactive = true): StorePromotion[] {
    let sql = "SELECT * FROM store_promotions WHERE store_id = ?";
    if (!includeInactive) {
      sql += " AND is_active = 1";
    }
    sql += " ORDER BY created_at DESC";
    const rows = this.db.prepare(sql).all(storeId) as unknown as Array<Parameters<typeof this.mapPromoRow>[0]>;
    return rows.map((r) => this.mapPromoRow(r));
  }

  public updatePromotion(
    promoId: string,
    storeId: string,
    promo: Partial<StorePromotionInput>
  ): StorePromotion | null {
    const discountType = promo.discountType || "PERCENTAGE";
    const discountPercent =
      discountType === "PERCENTAGE"
        ? promo.discountPercent ?? promo.discountValue ?? null
        : promo.discountPercent ?? null;
    const discountValue = promo.discountValue ?? promo.discountPercent ?? null;
    const validDays = promo.validDays || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    this.db
      .prepare(`
        UPDATE store_promotions
        SET title = COALESCE(?, title),
            description = COALESCE(?, description),
            promo_code = COALESCE(?, promo_code),
            discount_type = ?,
            discount_percent = ?,
            discount_value = ?,
            complimentary_item = ?,
            start_date = ?,
            expires_at = ?,
            min_party_size = ?,
            max_redemptions = ?,
            valid_days = ?
        WHERE id = ? AND store_id = ?
      `)
      .run(
        promo.title || null,
        promo.description ?? null,
        promo.promoCode || null,
        discountType,
        discountPercent,
        discountValue,
        promo.complimentaryItem || null,
        promo.startDate || null,
        promo.expiresAt || null,
        promo.minPartySize || null,
        promo.maxRedemptions || null,
        JSON.stringify(validDays),
        promoId,
        storeId
      );

    const row = this.db
      .prepare("SELECT * FROM store_promotions WHERE id = ? AND store_id = ?")
      .get(promoId, storeId) as Parameters<typeof this.mapPromoRow>[0] | undefined;
    return row ? this.mapPromoRow(row) : null;
  }

  public togglePromotionStatus(promoId: string, storeId: string, isActive: boolean): boolean {
    this.db
      .prepare("UPDATE store_promotions SET is_active = ? WHERE id = ? AND store_id = ?")
      .run(isActive ? 1 : 0, promoId, storeId);
    return true;
  }

  public deletePromotion(promoId: string, storeId: string): boolean {
    this.db
      .prepare("DELETE FROM store_promotions WHERE id = ? AND store_id = ?")
      .run(promoId, storeId);
    return true;
  }

  public clearStorePromotions(storeId: string): void {
    this.db.prepare("DELETE FROM store_promotions WHERE store_id = ?").run(storeId);
  }

  public syncUmbrellaBranchCredentials(
    storeId: string,
    params: {
      ownerEmail: string;
      merchantAccountId: string;
      publicKeySpki: string;
      encryptedPrivateKey: string;
      keySalt: string;
      keyIv: string;
      authHash: string;
      authSalt: string;
    }
  ): void {
    this.db
      .prepare(`
        UPDATE stores
        SET owner_email = ?,
            merchant_account_id = ?,
            public_key = ?,
            encrypted_private_key = ?,
            key_salt = ?,
            key_iv = ?,
            auth_hash = ?,
            auth_salt = ?,
            updated_at = ?
        WHERE id = ?
      `)
      .run(
        params.ownerEmail.toLowerCase(),
        params.merchantAccountId,
        params.publicKeySpki,
        params.encryptedPrivateKey,
        params.keySalt,
        params.keyIv,
        params.authHash,
        params.authSalt,
        Date.now(),
        storeId
      );
  }

  public clearStoreAppointments(storeId: string): void {
    this.db.prepare("DELETE FROM ephemeral_appointments WHERE store_id = ?").run(storeId);
  }

  public getActivePromotion(storeId: string): StorePromotion | null {
    const now = Date.now();
    if (!this.stmtGetActivePromo) {
      this.stmtGetActivePromo = this.db.prepare(`
        SELECT * FROM store_promotions 
        WHERE store_id = ? AND is_active = 1 AND (expires_at IS NULL OR expires_at > ?)
        ORDER BY created_at DESC LIMIT 1
      `);
    }
    const row = this.stmtGetActivePromo.get(storeId, now) as
      | Parameters<typeof this.mapPromoRow>[0]
      | undefined;

    if (!row) return null;
    return this.mapPromoRow(row);
  }

  // --- Domain Verification ---

  public recordDomainVerificationAttempt(
    storeId: string,
    domain: string,
    status: string
  ): void {
    const id = "dva_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const stmt = this.db.prepare(`
      INSERT INTO domain_verification_attempts (id, store_id, domain, status, attempted_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(id, storeId, domain, status, Date.now());
  }

  public getRecentVerificationAttemptsCount(
    storeId: string,
    windowMs: number = 60 * 60 * 1000
  ): number {
    const since = Date.now() - windowMs;
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count FROM domain_verification_attempts
      WHERE store_id = ? AND attempted_at >= ?
    `);
    const row = stmt.get(storeId, since) as { count: number } | undefined;
    return row ? row.count : 0;
  }

  public setStoreDomainVerified(storeId: string, domain: string): void {
    const stmt = this.db.prepare(`
      UPDATE stores 
      SET verified_domain = ?, domain_verified_at = ?, updated_at = ?
      WHERE id = ?
    `);
    stmt.run(domain.toLowerCase(), Date.now(), Date.now(), storeId);
  }

  // --- Media, Amenities & Reviews ---

  public updateStoreMedia(storeId: string, photos: (string | StorePhoto)[]): void {
    const stmt = this.db.prepare("UPDATE stores SET photos = ?, updated_at = ? WHERE id = ?");
    stmt.run(JSON.stringify(normalizeStorePhotos(photos)), Date.now(), storeId);
  }

  public updateStoreAmenities(storeId: string, amenities: string[]): void {
    const stmt = this.db.prepare("UPDATE stores SET amenities = ?, updated_at = ? WHERE id = ?");
    stmt.run(JSON.stringify(amenities.slice(0, 12)), Date.now(), storeId);
  }

  public updateStoreReviews(params: {
    storeId: string;
    googlePlaceId?: string;
    googleRating?: number;
    googleReviewsCount?: number;
    reviews?: Array<{ author: string; rating: number; text: string; date: string }>;
  }): void {
    const stmt = this.db.prepare(`
      UPDATE stores 
      SET google_place_id = COALESCE(?, google_place_id),
          google_rating = COALESCE(?, google_rating),
          google_reviews_count = COALESCE(?, google_reviews_count),
          google_reviews = COALESCE(?, google_reviews),
          updated_at = ?
      WHERE id = ?
    `);

    stmt.run(
      params.googlePlaceId || null,
      params.googleRating ?? null,
      params.googleReviewsCount ?? null,
      params.reviews ? JSON.stringify(params.reviews.slice(0, 3)) : null,
      Date.now(),
      params.storeId
    );
  }

  public incrementRecoCount(storeId: string): number {
    const stmt = this.db.prepare("UPDATE stores SET reco_count = COALESCE(reco_count, 0) + 1 WHERE id = ?");
    stmt.run(storeId);
    const sel = this.db.prepare("SELECT reco_count FROM stores WHERE id = ?");
    const row = sel.get(storeId) as { reco_count: number } | undefined;
    return row?.reco_count ?? 1;
  }

  public updateStoreAnnouncement(storeId: string, announcement: string | null): void {
    const stmt = this.db.prepare("UPDATE stores SET announcement = ?, updated_at = ? WHERE id = ?");
    stmt.run(announcement || null, Date.now(), storeId);
  }

  public updateStoreDetails(
    storeId: string,
    details: Partial<UpdateStoreSettingsInput & { isPhysicallyNew?: boolean }>
  ): StoreListing | null {
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    // Major Change Detection for Verified Stores:
    // If a verified store modifies Name, Address, or Category, flag for Admin Review Queue
    const current = this.getStoreById(storeId);
    if (current && current.verificationStatus === "VERIFIED") {
      const diffs: Record<string, { old: unknown; new: unknown }> = {};
      if (details.name !== undefined && details.name !== current.name) {
        diffs.name = { old: current.name, new: details.name };
      }
      if (details.address !== undefined && details.address !== current.address) {
        diffs.address = { old: current.address, new: details.address };
      }
      if (details.category !== undefined && details.category !== current.category) {
        diffs.category = { old: current.category, new: details.category };
      }
      if (Object.keys(diffs).length > 0) {
        this.createStoreChangeReview(storeId, current.name, diffs);
        fields.push("has_pending_changes = 1");
      }
    }

    if (details.name !== undefined) {
      fields.push("name = ?");
      values.push(details.name);
    }
    if (details.category !== undefined) {
      fields.push("category = ?");
      values.push(details.category);
    }
    if (details.description !== undefined) {
      fields.push("description = ?");
      values.push(details.description || null);
    }
    if (details.address !== undefined) {
      fields.push("address = ?");
      values.push(details.address);
    }
    if (details.city !== undefined) {
      fields.push("city = ?");
      values.push(details.city || null);
    }
    if (details.province !== undefined) {
      fields.push("province = ?");
      values.push(details.province || null);
    }
    if (details.barangay !== undefined) {
      fields.push("barangay = ?");
      values.push(details.barangay || null);
    }
    if (details.logoUrl !== undefined) {
      fields.push("logo_url = ?");
      values.push(details.logoUrl || null);
    }
    if (details.categoryTags !== undefined) {
      fields.push("category_tags = ?");
      values.push(JSON.stringify(details.categoryTags));
    }
    if (details.priceLevel !== undefined) {
      fields.push("price_level = ?");
      values.push(details.priceLevel);
    }
    if (details.businessHours !== undefined) {
      fields.push("business_hours = ?");
      values.push(details.businessHours || null);
    }
    if (details.reservationUnitLabel !== undefined) {
      fields.push("reservation_unit_label = ?");
      values.push(details.reservationUnitLabel || "Table");
    }
    if (details.sponsoredEarlyAccess !== undefined) {
      fields.push("sponsored_early_access = ?");
      values.push(details.sponsoredEarlyAccess ? 1 : 0);
    }
    if (details.mapsUrl !== undefined) {
      fields.push("maps_url = ?");
      values.push(details.mapsUrl);
    }
    if (details.phone !== undefined) {
      fields.push("phone = ?");
      values.push(details.phone);
    }
    if (details.email !== undefined) {
      fields.push("email = ?");
      values.push(details.email);
    }
    if (details.photos !== undefined) {
      fields.push("photos = ?");
      const normalized = normalizeStorePhotos(details.photos);
      values.push(JSON.stringify(normalized));
    }
    if (details.amenities !== undefined) {
      fields.push("amenities = ?");
      values.push(JSON.stringify(details.amenities.slice(0, 12)));
    }
    if (details.announcement !== undefined) {
      fields.push("announcement = ?");
      values.push(details.announcement || null);
    }
    if (details.isPhysicallyNew !== undefined) {
      fields.push("is_physically_new = ?");
      values.push(details.isPhysicallyNew ? 1 : 0);
    }
    if (details.dashboardPreferences !== undefined) {
      fields.push("dashboard_preferences = ?");
      values.push(JSON.stringify(details.dashboardPreferences));
    }
    if (details.partnerStoreIds !== undefined) {
      fields.push("partner_stores = ?");
      values.push(JSON.stringify(details.partnerStoreIds));
    }
    if (details.liveSeatingStatus !== undefined) {
      fields.push("live_seating_status = ?");
      values.push(details.liveSeatingStatus);
    }
    if (details.customSeatingNote !== undefined) {
      fields.push("custom_seating_note = ?");
      values.push(details.customSeatingNote || null);
    }
    if (details.menuMode !== undefined) {
      fields.push("menu_mode = ?");
      values.push(details.menuMode);
    }
    if (details.menuStatus !== undefined) {
      fields.push("menu_status = ?");
      values.push(details.menuStatus);
    }
    if (details.visualMenuImages !== undefined) {
      fields.push("visual_menu_images = ?");
      values.push(JSON.stringify(details.visualMenuImages.slice(0, 4)));
    }
    if (details.menuSections !== undefined) {
      fields.push("menu_sections = ?");
      values.push(JSON.stringify(details.menuSections));
    }
    if (details.deactivationReason !== undefined) {
      fields.push("deactivation_reason = ?");
      values.push(details.deactivationReason || null);
    }
    if (details.videoUrl !== undefined) {
      const parsedVideo = parseAndSanitizeVideoUrl(details.videoUrl);
      fields.push("video_url = ?");
      values.push(parsedVideo.valid && parsedVideo.embedUrl ? parsedVideo.embedUrl : null);
    }
    if (details.catalogEnabled !== undefined) {
      fields.push("catalog_enabled = ?");
      values.push(details.catalogEnabled ? 1 : 0);
    }
    if (details.catalogTitle !== undefined) {
      fields.push("catalog_title = ?");
      values.push(details.catalogTitle.trim() || null);
    }
    if (details.catalogIcon !== undefined) {
      fields.push("catalog_icon = ?");
      values.push(details.catalogIcon || null);
    }
    if (details.landmarkNotes !== undefined) {
      fields.push("landmark_notes = ?");
      values.push(details.landmarkNotes.trim() || null);
    }
    if (details.parkingInfo !== undefined) {
      fields.push("parking_info = ?");
      values.push(details.parkingInfo.trim() || null);
    }
    if (details.paymentMethods !== undefined) {
      fields.push("payment_methods = ?");
      values.push(JSON.stringify(details.paymentMethods));
    }
    if (details.reservationPolicy !== undefined) {
      fields.push("reservation_policy = ?");
      values.push(details.reservationPolicy.trim() || null);
    }
    if (details.socialLinks !== undefined) {
      fields.push("social_links = ?");
      values.push(JSON.stringify(details.socialLinks));
    }
    if (details.lifecycleStatus !== undefined) {
      fields.push("lifecycle_status = ?");
      values.push(details.lifecycleStatus);
    }
    if (details.pausedUntilNote !== undefined) {
      fields.push("paused_until_note = ?");
      values.push(details.pausedUntilNote.trim() || null);
    }
    if (details.reopenDate !== undefined) {
      fields.push("reopen_date = ?");
      values.push(details.reopenDate.trim() || null);
    }
    if (details.forSaleToken !== undefined) {
      fields.push("for_sale_token = ?");
      values.push(details.forSaleToken.trim() || null);
    }
    if (details.closedNotice !== undefined) {
      fields.push("closed_notice = ?");
      values.push(details.closedNotice.trim() || null);
    }
    if (details.reservationFeeEnabled !== undefined) {
      fields.push("reservation_fee_enabled = ?");
      values.push(details.reservationFeeEnabled ? 1 : 0);
    }
    if (details.reservationFeeAmount !== undefined) {
      fields.push("reservation_fee_amount = ?");
      values.push(Math.max(0, Number(details.reservationFeeAmount) || 0));
    }
    if (details.reservationFeeLabel !== undefined) {
      fields.push("reservation_fee_label = ?");
      values.push(details.reservationFeeLabel.trim() || null);
    }
    if (details.reservationFeeQrUrl !== undefined) {
      fields.push("reservation_fee_qr_url = ?");
      values.push(details.reservationFeeQrUrl.trim() || null);
    }
    if (details.reservationFeePolicy !== undefined) {
      fields.push("reservation_fee_policy = ?");
      values.push(details.reservationFeePolicy.trim() || null);
    }

    if (fields.length === 0) return this.getStoreById(storeId);

    fields.push("updated_at = ?");
    values.push(Date.now());
    values.push(storeId);

    const sql = `UPDATE stores SET ${fields.join(", ")} WHERE id = ?`;
    const stmt = this.db.prepare(sql);
    stmt.run(...values);

    return this.getStoreById(storeId);
  }

  public updateStoreDashboardPreferences(
    storeId: string,
    preferences: MerchantDashboardPreferences
  ): void {
    const stmt = this.db.prepare("UPDATE stores SET dashboard_preferences = ?, updated_at = ? WHERE id = ?");
    stmt.run(JSON.stringify(preferences), Date.now(), storeId);
  }

  public updateStorePartnerStores(storeId: string, partnerStoreIds: string[]): void {
    const stmt = this.db.prepare("UPDATE stores SET partner_stores = ?, updated_at = ? WHERE id = ?");
    stmt.run(JSON.stringify(partnerStoreIds.slice(0, 10)), Date.now(), storeId);
  }

  // --- Ephemeral Appointment Operations (Conduit Buffer) ---

  public insertEphemeralAppointment(appointment: {
    id: string;
    storeId: string;
    encryptedData: string;
    encryptedKey: string;
    iv: string;
    consentHash: string;
    consentTimestamp: number;
    partySize?: number;
    notes?: string;
    customerEmail?: string;
    ttlHours?: number;
    reserveeEncryptedData?: string;
    reserveeIv?: string;
    reserveeSalt?: string;
    verificationStep?: VerificationStep;
    paymentReceiptData?: string;
  }): EphemeralAppointmentRecord {
    const now = Date.now();
    const ttlMs = (appointment.ttlHours || 72) * 60 * 60 * 1000;
    const expiresAt = now + ttlMs;
    const verificationStep = appointment.verificationStep || "ARRIVED";

    const stmt = this.db.prepare(`
      INSERT INTO ephemeral_appointments (
        id, store_id, encrypted_data, encrypted_key, iv,
        consent_hash, consent_timestamp, is_acknowledged,
        status, verification_step, party_size, notes, customer_email,
        reservee_encrypted_data, reservee_iv, reservee_salt,
        payment_receipt_data, payment_verified,
        created_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);

    stmt.run(
      appointment.id,
      appointment.storeId,
      appointment.encryptedData,
      appointment.encryptedKey,
      appointment.iv,
      appointment.consentHash,
      appointment.consentTimestamp,
      verificationStep,
      appointment.partySize ?? null,
      appointment.notes || null,
      appointment.customerEmail || null,
      appointment.reserveeEncryptedData || null,
      appointment.reserveeIv || null,
      appointment.reserveeSalt || null,
      appointment.paymentReceiptData || null,
      now,
      expiresAt
    );

    return {
      id: appointment.id,
      storeId: appointment.storeId,
      encryptedData: appointment.encryptedData,
      encryptedKey: appointment.encryptedKey,
      iv: appointment.iv,
      consentHash: appointment.consentHash,
      consentTimestamp: appointment.consentTimestamp,
      isAcknowledged: false,
      status: "PENDING",
      verificationStep,
      partySize: appointment.partySize,
      notes: appointment.notes,
      customerEmail: appointment.customerEmail,
      reserveeEncryptedData: appointment.reserveeEncryptedData,
      reserveeIv: appointment.reserveeIv,
      reserveeSalt: appointment.reserveeSalt,
      paymentReceiptData: appointment.paymentReceiptData,
      paymentVerified: false,
      createdAt: now,
      expiresAt,
    };
  }

  public advanceReservationStep(
    id: string,
    storeId: string,
    step: VerificationStep
  ): boolean {
    const isCompleted = step === "COMPLETED";
    const status: AppointmentStatus = isCompleted ? "COMPLETED" : "CONFIRMED";
    const completedAt = isCompleted ? Date.now() : null;
    const isAcknowledged = isCompleted ? 1 : 0;

    const stmt = this.db.prepare(`
      UPDATE ephemeral_appointments 
      SET verification_step = ?,
          status = CASE WHEN status = 'COMPLETED' THEN 'COMPLETED' ELSE ? END,
          is_acknowledged = CASE WHEN ? = 1 THEN 1 ELSE is_acknowledged END,
          completed_at = COALESCE(?, completed_at),
          payment_receipt_data = CASE WHEN ? = 1 THEN NULL ELSE payment_receipt_data END
      WHERE id = ? AND store_id = ?
    `);
    stmt.run(step, status, isAcknowledged, completedAt, isAcknowledged, id, storeId);
    return true;
  }

  public getPendingAppointmentsForStore(storeId: string): EphemeralAppointmentRecord[] {
    const now = Date.now();
    const stmt = this.db.prepare(`
      SELECT * FROM ephemeral_appointments 
      WHERE store_id = ? AND is_acknowledged = 0 AND (status IS NULL OR status NOT IN ('CANCELLED', 'COMPLETED')) AND expires_at > ?
      ORDER BY created_at ASC
    `);

    const rows = stmt.all(storeId, now) as unknown as EphemeralAppointmentDbRow[];
    return rows.map((r) => this.mapAppointmentRow(r));
  }

  public getStoreArchivedAppointments(storeId: string, daysLimit = 30): EphemeralAppointmentRecord[] {
    const since = Date.now() - daysLimit * 24 * 60 * 60 * 1000;
    const stmt = this.db.prepare(`
      SELECT * FROM ephemeral_appointments 
      WHERE store_id = ? AND (is_acknowledged = 1 OR status IN ('COMPLETED', 'CANCELLED', 'RESCHEDULED')) AND created_at >= ?
      ORDER BY created_at DESC
    `);

    const rows = stmt.all(storeId, since) as unknown as EphemeralAppointmentDbRow[];
    return rows.map((r) => this.mapAppointmentRow(r));
  }

  public acknowledgeAppointment(id: string, storeId: string): boolean {
    const stmt = this.db.prepare(`
      UPDATE ephemeral_appointments 
      SET is_acknowledged = 1, status = 'COMPLETED', completed_at = ?, payment_receipt_data = NULL
      WHERE id = ? AND store_id = ?
    `);
    stmt.run(Date.now(), id, storeId);
    this.purgeChatMessages(id);
    return true;
  }

  public updateAppointmentStatus(
    id: string,
    storeId: string,
    status: AppointmentStatus,
    merchantNotes?: string
  ): boolean {
    const completedAt = status === "COMPLETED" ? Date.now() : null;
    const isAcknowledged = status === "COMPLETED" ? 1 : 0;
    const shouldPurgeReceipt = status === "COMPLETED" || status === "CANCELLED" ? 1 : 0;
    const stmt = this.db.prepare(`
      UPDATE ephemeral_appointments 
      SET status = ?,
          is_acknowledged = ?,
          merchant_notes = COALESCE(?, merchant_notes),
          completed_at = COALESCE(?, completed_at),
          payment_receipt_data = CASE WHEN ? = 1 THEN NULL ELSE payment_receipt_data END
      WHERE id = ? AND store_id = ?
    `);
    stmt.run(status, isAcknowledged, merchantNotes || null, completedAt, shouldPurgeReceipt, id, storeId);

    if (status === "COMPLETED") {
      this.purgeChatMessages(id);
    }
    return true;
  }

  public setAppointmentPaymentVerified(
    id: string,
    storeId: string,
    verified: boolean
  ): boolean {
    const now = verified ? Date.now() : null;
    const res = this.db
      .prepare(`
        UPDATE ephemeral_appointments
        SET payment_verified = ?, payment_verified_at = ?
        WHERE id = ? AND store_id = ?
      `)
      .run(verified ? 1 : 0, now, id, storeId);
    return Number(res.changes || 0) > 0;
  }

  public rescheduleAppointment(
    id: string,
    storeId: string,
    newDate: string,
    newTime: string,
    merchantNotes?: string
  ): boolean {
    const stmt = this.db.prepare(`
      UPDATE ephemeral_appointments 
      SET status = 'RESCHEDULED', rescheduled_date = ?, rescheduled_time = ?, merchant_notes = COALESCE(?, merchant_notes)
      WHERE id = ? AND store_id = ?
    `);
    stmt.run(newDate, newTime, merchantNotes || null, id, storeId);
    return true;
  }

  public getAppointmentByRef(id: string): EphemeralAppointmentRecord | null {
    const stmt = this.db.prepare("SELECT * FROM ephemeral_appointments WHERE id = ?");
    const row = stmt.get(id) as EphemeralAppointmentDbRow | undefined;
    if (!row) return null;
    return this.mapAppointmentRow(row);
  }

  public cancelAppointment(id: string, reason?: string): boolean {
    const stmt = this.db.prepare(`
      UPDATE ephemeral_appointments 
      SET status = 'CANCELLED', merchant_notes = COALESCE(?, merchant_notes), payment_receipt_data = NULL
      WHERE id = ?
    `);
    stmt.run(reason || null, id);
    return true;
  }

  public customerUpdateAppointment(
    id: string,
    updates: {
      partySize?: number;
      notes?: string;
      requestedDate?: string;
      requestedTime?: string;
    }
  ): boolean {
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (updates.partySize !== undefined) {
      fields.push("party_size = ?");
      values.push(updates.partySize);
    }
    if (updates.notes !== undefined) {
      fields.push("notes = ?");
      values.push(updates.notes);
    }
    if (updates.requestedDate !== undefined) {
      fields.push("rescheduled_date = ?");
      values.push(updates.requestedDate);
    }
    if (updates.requestedTime !== undefined) {
      fields.push("rescheduled_time = ?");
      values.push(updates.requestedTime);
    }

    if (fields.length === 0) return true;

    values.push(id);
    const sql = `UPDATE ephemeral_appointments SET ${fields.join(", ")} WHERE id = ?`;
    const stmt = this.db.prepare(sql);
    stmt.run(...values);
    return true;
  }

  public purgeExpiredAppointments(): number {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    // Always wipe any leftover payment screenshots on completed, cancelled, or expired bookings
    this.db
      .prepare(
        "UPDATE ephemeral_appointments SET payment_receipt_data = NULL WHERE payment_receipt_data IS NOT NULL AND (is_acknowledged = 1 OR status IN ('COMPLETED', 'CANCELLED') OR expires_at <= ?)"
      )
      .run(now);
    // Purge expired unacknowledged appointments past TTL, or archived visits older than 30 days
    const stmt = this.db.prepare(
      "DELETE FROM ephemeral_appointments WHERE (is_acknowledged = 0 AND expires_at <= ?) OR (created_at < ?)"
    );
    stmt.run(now, thirtyDaysAgo);
    return 1;
  }

  // --- Admin & Security Operations ---

  public isIpAllowed(ip: string): boolean {
    const stmt = this.db.prepare("SELECT 1 FROM admin_ip_allowlist WHERE ip = ?");
    const row = stmt.get(ip);
    return Boolean(row);
  }

  public isIpAllowlisted(ip: string): boolean {
    return this.isIpAllowed(ip);
  }

  public addIpToAllowlist(ip: string, label?: string): boolean {
    const stmt = this.db.prepare(
      "INSERT OR REPLACE INTO admin_ip_allowlist (ip, label, added_at) VALUES (?, ?, ?)"
    );
    stmt.run(ip, label || "Authorized Session", Date.now());
    return true;
  }

  public addAllowlistedIp(ip: string, label?: string): boolean {
    return this.addIpToAllowlist(ip, label);
  }

  public listAllowlistedIps(): Array<{ ip: string; label: string | null; addedAt: number }> {
    const stmt = this.db.prepare("SELECT * FROM admin_ip_allowlist ORDER BY added_at DESC");
    const rows = stmt.all() as unknown as Array<{ ip: string; label: string | null; added_at: number }>;
    return rows.map((r) => ({
      ip: r.ip,
      label: r.label,
      addedAt: r.added_at,
    }));
  }

  public removeAllowlistedIp(ip: string): boolean {
    const res = this.db.prepare("DELETE FROM admin_ip_allowlist WHERE ip = ?").run(ip);
    return res.changes > 0;
  }

  public updateAllowlistedIpLabel(ip: string, label: string): boolean {
    const res = this.db
      .prepare("UPDATE admin_ip_allowlist SET label = ? WHERE ip = ?")
      .run(label.trim() || "Authorized Session", ip);
    return res.changes > 0;
  }

  public recordAuditLog(
    action: string,
    targetId: string,
    actorIp: string,
    details?: string
  ): void {
    const id = "log_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    const stmt = this.db.prepare(
      "INSERT INTO audit_logs (id, action, target_id, actor_ip, details, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    stmt.run(id, action, targetId, actorIp, details || null, Date.now());
  }

  public listAuditLogs(limit = 100): Array<{
    id: string;
    action: string;
    targetId: string;
    actorIp: string;
    details?: string;
    createdAt: number;
  }> {
    const stmt = this.db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?");
    const rows = stmt.all(limit) as unknown as AuditLogDbRow[];
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      targetId: r.target_id,
      actorIp: r.actor_ip,
      details: r.details || undefined,
      createdAt: r.created_at,
    }));
  }

  public listAuditLogsFiltered(action?: string, limit = 150): Array<{
    id: string;
    action: string;
    targetId: string;
    actorIp: string;
    details?: string;
    createdAt: number;
  }> {
    const safeLimit = Math.min(Math.max(1, limit), 500);
    const cleanAction = action?.trim();
    const rows = (
      cleanAction && cleanAction !== "ALL"
        ? this.db
            .prepare("SELECT * FROM audit_logs WHERE action = ? ORDER BY created_at DESC LIMIT ?")
            .all(cleanAction, safeLimit)
        : this.db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?").all(safeLimit)
    ) as unknown as AuditLogDbRow[];

    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      targetId: r.target_id,
      actorIp: r.actor_ip,
      details: r.details || undefined,
      createdAt: r.created_at,
    }));
  }

  public getRecentAuditLogs(limit = 100) {
    return this.listAuditLogs(limit);
  }

  public createReport(params: {
    id: string;
    storeId: string;
    reporterName: string;
    reporterEmail: string;
    reason: string;
    details?: string;
    images?: string[];
  }): StoreReport {
    const now = Date.now();
    const imagesJson = params.images && params.images.length > 0 ? JSON.stringify(params.images.slice(0, 3)) : null;
    const stmt = this.db.prepare(`
      INSERT INTO reports (id, store_id, reporter_name, reporter_email, reason, details, images, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
    `);

    stmt.run(
      params.id,
      params.storeId,
      params.reporterName,
      params.reporterEmail,
      params.reason,
      params.details || null,
      imagesJson,
      now
    );

    return {
      id: params.id,
      storeId: params.storeId,
      reporterName: params.reporterName,
      reporterEmail: params.reporterEmail,
      reason: params.reason,
      details: params.details,
      images: params.images,
      status: "PENDING",
      createdAt: now,
    };
  }

  public listReports(status?: "PENDING" | "RESOLVED" | "DISMISSED"): StoreReport[] {
    let query = `
      SELECT r.*, s.name as store_name
      FROM reports r
      LEFT JOIN stores s ON r.store_id = s.id
    `;
    const params: string[] = [];
    if (status) {
      query += " WHERE r.status = ?";
      params.push(status);
    }
    query += " ORDER BY r.created_at DESC";

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as unknown as Array<{
      id: string;
      store_id: string;
      store_name: string | null;
      reporter_name: string;
      reporter_email: string;
      reason: string;
      details: string | null;
      images: string | null;
      status: string;
      created_at: number;
    }>;

    return rows.map((r) => {
      let images: string[] | undefined;
      if (r.images) {
        try {
          images = JSON.parse(r.images);
        } catch {
          // ignore
        }
      }
      return {
        id: r.id,
        storeId: r.store_id,
        storeName: r.store_name || "Unknown Listing",
        reporterName: r.reporter_name,
        reporterEmail: r.reporter_email,
        reason: r.reason,
        details: r.details || undefined,
        images,
        status: r.status as "PENDING" | "RESOLVED" | "DISMISSED",
        createdAt: r.created_at,
      };
    });
  }

  public updateReportStatus(
    id: string,
    status: "PENDING" | "RESOLVED" | "DISMISSED"
  ): boolean {
    const stmt = this.db.prepare("UPDATE reports SET status = ? WHERE id = ?");
    stmt.run(status, id);
    return true;
  }

  // --- Merchant API Keys & Rate Limiting ---

  public createMerchantApiKey(params: {
    storeId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
    environment: "test" | "live";
    requestsPerMinute?: number;
    dailyQuota?: number;
    scopes?: DeveloperApiScope[];
    ipAllowlist?: string[];
    expiresAt?: number | null;
  }): MerchantApiKey {
    const id = "key_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    const now = Date.now();
    const requestsPerMinute = Math.max(1, Math.min(30, params.requestsPerMinute ?? 30));
    const dailyQuota = Math.max(50, Math.min(100000, params.dailyQuota ?? 5000));
    const scopes: DeveloperApiScope[] =
      params.scopes && params.scopes.length > 0
        ? params.scopes
        : ["bookings:read", "availability:write", "catalog:read"];
    const ipAllowlist = (params.ipAllowlist ?? []).map((ip) => ip.trim()).filter(Boolean);
    const expiresAt = params.expiresAt ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO merchant_api_keys (
        id, store_id, name, key_prefix, key_hash, environment,
        requests_per_minute, daily_quota, scopes, ip_allowlist, expires_at,
        created_at, is_active
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    stmt.run(
      id,
      params.storeId,
      params.name,
      params.keyPrefix,
      params.keyHash,
      params.environment,
      requestsPerMinute,
      dailyQuota,
      JSON.stringify(scopes),
      JSON.stringify(ipAllowlist),
      expiresAt,
      now
    );

    return {
      id,
      storeId: params.storeId,
      name: params.name,
      keyPrefix: params.keyPrefix,
      keyHash: params.keyHash,
      environment: params.environment,
      requestsPerMinute,
      dailyQuota,
      scopes,
      ipAllowlist,
      expiresAt: expiresAt ?? undefined,
      createdAt: now,
      isActive: true,
    };
  }

  private parseScopes(raw: string | null): DeveloperApiScope[] {
    if (!raw) return ["bookings:read", "availability:write", "catalog:read"];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? (arr as DeveloperApiScope[]) : ["bookings:read"];
    } catch {
      return ["bookings:read", "availability:write", "catalog:read"];
    }
  }

  private parseStringList(raw: string | null): string[] {
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.map(String).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  public listMerchantApiKeys(storeId: string): MerchantApiKey[] {
    const stmt = this.db.prepare(`
      SELECT id, store_id, name, key_prefix, key_hash, environment,
             requests_per_minute, daily_quota, scopes, ip_allowlist, expires_at,
             created_at, last_used_at, is_active
      FROM merchant_api_keys
      WHERE store_id = ? AND is_active = 1
      ORDER BY created_at DESC
    `);
    const rows = stmt.all(storeId) as unknown as Array<{
      id: string;
      store_id: string;
      name: string;
      key_prefix: string;
      key_hash: string;
      environment: string;
      requests_per_minute: number | null;
      daily_quota: number | null;
      scopes: string | null;
      ip_allowlist: string | null;
      expires_at: number | null;
      created_at: number;
      last_used_at: number | null;
      is_active: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      storeId: r.store_id,
      name: r.name,
      keyPrefix: r.key_prefix,
      keyHash: r.key_hash,
      environment: r.environment as "test" | "live",
      requestsPerMinute: Math.min(30, r.requests_per_minute ?? 30),
      dailyQuota: r.daily_quota ?? 5000,
      scopes: this.parseScopes(r.scopes),
      ipAllowlist: this.parseStringList(r.ip_allowlist),
      expiresAt: r.expires_at ?? undefined,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at ?? undefined,
      isActive: Boolean(r.is_active),
    }));
  }

  public revokeMerchantApiKey(id: string, storeId: string): boolean {
    const stmt = this.db.prepare("UPDATE merchant_api_keys SET is_active = 0 WHERE id = ? AND store_id = ?");
    stmt.run(id, storeId);
    return true;
  }

  public verifyMerchantApiKey(keyHash: string): { key: MerchantApiKey; store: StoreListing } | null {
    const stmt = this.db.prepare(`
      SELECT k.id as k_id, k.store_id as k_store_id, k.name as k_name, k.key_prefix, k.key_hash, k.environment,
             k.requests_per_minute, k.daily_quota, k.scopes, k.ip_allowlist, k.expires_at,
             k.created_at as k_created_at, k.last_used_at, k.is_active as k_is_active,
             s.*
      FROM merchant_api_keys k
      JOIN stores s ON k.store_id = s.id
      WHERE k.key_hash = ? AND k.is_active = 1 AND s.verification_status != 'DEACTIVATED'
    `);
    const row = stmt.get(keyHash) as unknown as (StoreDbRow & {
      k_id: string;
      k_store_id: string;
      k_name: string;
      key_prefix: string;
      key_hash: string;
      environment: string;
      requests_per_minute: number | null;
      daily_quota: number | null;
      scopes: string | null;
      ip_allowlist: string | null;
      expires_at: number | null;
      k_created_at: number;
      last_used_at: number | null;
      k_is_active: number;
    }) | undefined;

    if (!row) return null;

    const now = Date.now();
    if (row.expires_at && now > row.expires_at) {
      return null;
    }

    // Update last_used_at
    const updateStmt = this.db.prepare("UPDATE merchant_api_keys SET last_used_at = ? WHERE id = ?");
    updateStmt.run(now, row.k_id);

    const key: MerchantApiKey = {
      id: row.k_id,
      storeId: row.k_store_id,
      name: row.k_name,
      keyPrefix: row.key_prefix,
      keyHash: row.key_hash,
      environment: row.environment as "test" | "live",
      requestsPerMinute: Math.min(30, row.requests_per_minute ?? 30),
      dailyQuota: row.daily_quota ?? 5000,
      scopes: this.parseScopes(row.scopes),
      ipAllowlist: this.parseStringList(row.ip_allowlist),
      expiresAt: row.expires_at ?? undefined,
      createdAt: row.k_created_at,
      lastUsedAt: now,
      isActive: true,
    };

    const store = this.mapStoreRow(row);
    return { key, store };
  }

  public recordMerchantApiRequest(
    apiKeyId: string,
    limitPerMinute: number = 30,
    dailyQuota: number = 5000
  ): {
    allowed: boolean;
    reason?: "RPM_EXCEEDED" | "DAILY_QUOTA_EXCEEDED";
    remaining: number;
    limit: number;
    dailyRemaining: number;
    dailyLimit: number;
    resetInSeconds: number;
  } {
    const cappedRpm = Math.max(1, Math.min(30, limitPerMinute));
    const effectiveDaily = Math.max(1, dailyQuota);
    const now = Date.now();
    const currentMinuteWindow = Math.floor(now / 60000) * 60000;
    const windowEnd = currentMinuteWindow + 60000;
    const resetInSeconds = Math.max(1, Math.ceil((windowEnd - now) / 1000));
    const utcDate = new Date(now).toISOString().slice(0, 10);

    try {
      this.db.prepare("DELETE FROM merchant_api_rate_limits WHERE window_start < ?").run(now - 300000);
    } catch {
      // ignore
    }

    // Check daily quota first
    const dailyRow = this.db
      .prepare("SELECT request_count FROM merchant_api_daily_quota WHERE api_key_id = ? AND utc_date = ?")
      .get(apiKeyId, utcDate) as { request_count: number } | undefined;
    const currentDailyCount = dailyRow?.request_count ?? 0;

    if (currentDailyCount >= effectiveDaily) {
      const midnightUtc = Date.UTC(
        new Date(now).getUTCFullYear(),
        new Date(now).getUTCMonth(),
        new Date(now).getUTCDate() + 1
      );
      return {
        allowed: false,
        reason: "DAILY_QUOTA_EXCEEDED",
        remaining: 0,
        limit: cappedRpm,
        dailyRemaining: 0,
        dailyLimit: effectiveDaily,
        resetInSeconds: Math.max(1, Math.ceil((midnightUtc - now) / 1000)),
      };
    }

    const selectStmt = this.db.prepare(`
      SELECT request_count FROM merchant_api_rate_limits
      WHERE api_key_id = ? AND window_start = ?
    `);
    const existing = selectStmt.get(apiKeyId, currentMinuteWindow) as { request_count: number } | undefined;

    if (existing && existing.request_count >= cappedRpm) {
      return {
        allowed: false,
        reason: "RPM_EXCEEDED",
        remaining: 0,
        limit: cappedRpm,
        dailyRemaining: Math.max(0, effectiveDaily - currentDailyCount),
        dailyLimit: effectiveDaily,
        resetInSeconds,
      };
    }

    if (!existing) {
      const id = "rl_" + Math.random().toString(36).slice(2, 9);
      this.db.prepare(
        "INSERT INTO merchant_api_rate_limits (id, api_key_id, window_start, request_count) VALUES (?, ?, ?, 1)"
      ).run(id, apiKeyId, currentMinuteWindow);
    } else {
      this.db.prepare(
        "UPDATE merchant_api_rate_limits SET request_count = request_count + 1 WHERE api_key_id = ? AND window_start = ?"
      ).run(apiKeyId, currentMinuteWindow);
    }

    // Increment daily quota counter
    if (!dailyRow) {
      const dqId = "dq_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      this.db.prepare(
        "INSERT INTO merchant_api_daily_quota (id, api_key_id, utc_date, request_count) VALUES (?, ?, ?, 1)"
      ).run(dqId, apiKeyId, utcDate);
    } else {
      this.db.prepare(
        "UPDATE merchant_api_daily_quota SET request_count = request_count + 1 WHERE api_key_id = ? AND utc_date = ?"
      ).run(apiKeyId, utcDate);
    }

    const nextMinuteCount = (existing?.request_count ?? 0) + 1;
    const nextDailyCount = currentDailyCount + 1;

    return {
      allowed: true,
      remaining: Math.max(0, cappedRpm - nextMinuteCount),
      limit: cappedRpm,
      dailyRemaining: Math.max(0, effectiveDaily - nextDailyCount),
      dailyLimit: effectiveDaily,
      resetInSeconds,
    };
  }

  // --- Merchant Webhooks ---

  public createMerchantWebhook(params: {
    storeId: string;
    targetUrl: string;
    secretKey: string;
    events: string[];
  }): MerchantWebhook {
    const id = "whk_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    const now = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO merchant_webhooks (id, store_id, target_url, secret_key, events, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `);
    stmt.run(id, params.storeId, params.targetUrl, params.secretKey, JSON.stringify(params.events), now, now);

    return {
      id,
      storeId: params.storeId,
      targetUrl: params.targetUrl,
      secretKey: params.secretKey,
      events: params.events,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
  }

  public listMerchantWebhooks(storeId: string): MerchantWebhook[] {
    const stmt = this.db.prepare(`
      SELECT id, store_id, target_url, secret_key, events, is_active, created_at, updated_at
      FROM merchant_webhooks
      WHERE store_id = ?
      ORDER BY created_at DESC
    `);
    const rows = stmt.all(storeId) as unknown as Array<{
      id: string;
      store_id: string;
      target_url: string;
      secret_key: string;
      events: string;
      is_active: number;
      created_at: number;
      updated_at: number;
    }>;
    return rows.map((r) => {
      let events: string[] = [];
      try {
        events = JSON.parse(r.events);
      } catch {
        events = [];
      }
      return {
        id: r.id,
        storeId: r.store_id,
        targetUrl: r.target_url,
        secretKey: r.secret_key,
        events,
        isActive: Boolean(r.is_active),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
  }

  public deleteMerchantWebhook(id: string, storeId: string): boolean {
    const stmt = this.db.prepare("DELETE FROM merchant_webhooks WHERE id = ? AND store_id = ?");
    stmt.run(id, storeId);
    return true;
  }

  public getActiveStoreWebhooks(storeId: string): MerchantWebhook[] {
    const stmt = this.db.prepare(`
      SELECT id, store_id, target_url, secret_key, events, is_active, created_at, updated_at
      FROM merchant_webhooks
      WHERE store_id = ? AND is_active = 1
    `);
    const rows = stmt.all(storeId) as unknown as Array<{
      id: string;
      store_id: string;
      target_url: string;
      secret_key: string;
      events: string;
      is_active: number;
      created_at: number;
      updated_at: number;
    }>;
    return rows.map((r) => {
      let events: string[] = [];
      try {
        events = JSON.parse(r.events);
      } catch {
        events = [];
      }
      return {
        id: r.id,
        storeId: r.store_id,
        targetUrl: r.target_url,
        secretKey: r.secret_key,
        events,
        isActive: true,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
  }

  // --- Private Helpers ---

  private mapStoreRow(row: StoreDbRow): StoreListing {
    const photos = normalizeStorePhotos(row.photos);

    let amenities: string[] | undefined;
    if (row.amenities) {
      try {
        amenities = JSON.parse(row.amenities);
      } catch {
        // invalid JSON
      }
    }

    let googleReviews: Array<{ author: string; rating: number; text: string; date: string }> | undefined;
    if (row.google_reviews) {
      try {
        googleReviews = JSON.parse(row.google_reviews);
      } catch {
        // invalid JSON
      }
    }

    let dashboardPreferences: MerchantDashboardPreferences | undefined;
    if (row.dashboard_preferences) {
      try {
        dashboardPreferences = JSON.parse(row.dashboard_preferences);
      } catch {
        // invalid JSON
      }
    }

    let partnerStoreIds: string[] | undefined;
    if (row.partner_stores) {
      try {
        partnerStoreIds = JSON.parse(row.partner_stores);
      } catch {
        // invalid JSON
      }
    }

    let categoryTags: string[] | undefined;
    if (row.category_tags) {
      try {
        categoryTags = JSON.parse(row.category_tags);
      } catch {
        // invalid JSON
      }
    }

    let visualMenuImages: string[] | undefined;
    if (row.visual_menu_images) {
      try {
        visualMenuImages = JSON.parse(row.visual_menu_images);
      } catch {
        // invalid JSON
      }
    }

    let menuSections: import("@/lib/schemas/store").MenuSection[] | undefined;
    if (row.menu_sections) {
      try {
        menuSections = JSON.parse(row.menu_sections);
      } catch {
        // invalid JSON
      }
    }

    let paymentMethods: string[] | undefined;
    if (row.payment_methods) {
      try {
        paymentMethods = JSON.parse(row.payment_methods);
      } catch {
        // invalid JSON
      }
    }

    let socialLinks: StoreSocialLinks | undefined;
    if (row.social_links) {
      try {
        socialLinks = JSON.parse(row.social_links);
      } catch {
        // invalid JSON
      }
    }

    const listing: StoreListing = {
      id: row.id,
      name: row.name,
      category: row.category as StoreCategory,
      categoryTags,
      logoUrl: row.logo_url || undefined,
      description: row.description || undefined,
      address: row.address,
      barangay: row.barangay || undefined,
      city: row.city || undefined,
      province: row.province || undefined,
      priceLevel: (row.price_level as PriceLevel) || "₱₱",
      recoCount: row.reco_count ?? 0,
      businessHours: row.business_hours || undefined,
      latitude: row.latitude,
      longitude: row.longitude,
      mapsUrl: row.maps_url,
      phone: row.phone,
      email: row.email,
      publicKeySpki: row.public_key,
      verificationStatus: row.verification_status as StoreVerificationStatus,
      attestationConsented: Boolean(row.attestation_consented),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      brandId: row.brand_id || undefined,
      verifiedDomain: row.verified_domain || undefined,
      domainVerifiedAt: row.domain_verified_at || undefined,
      photos,
      amenities,
      googlePlaceId: row.google_place_id || undefined,
      googleRating: row.google_rating ?? undefined,
      googleReviewsCount: row.google_reviews_count ?? undefined,
      googleReviews,
      announcement: row.announcement || undefined,
      isPhysicallyNew: Boolean(row.is_physically_new),
      dashboardPreferences,
      partnerStoreIds,
      ownerEmail: row.owner_email || row.email,
      merchantAccountId: row.merchant_account_id || undefined,
      liveSeatingStatus: normalizeSeatingStatus(row.live_seating_status),
      customSeatingNote: row.custom_seating_note || undefined,
      verifiedAt: row.verified_at || undefined,
      deactivationReason: row.deactivation_reason || undefined,
      menuMode: (row.menu_mode as import("@/lib/schemas/store").MenuMode) || "STRUCTURED",
      menuStatus: (row.menu_status as import("@/lib/schemas/store").MenuStatus) || "PUBLISHED",
      visualMenuImages,
      menuSections,
      reservationUnitLabel: row.reservation_unit_label || "Table",
      sponsoredEarlyAccess: Boolean(row.sponsored_early_access),
      videoUrl: row.video_url || undefined,
      catalogEnabled:
        row.catalog_enabled === null || row.catalog_enabled === undefined
          ? true
          : Boolean(row.catalog_enabled),
      catalogTitle: row.catalog_title || undefined,
      catalogIcon: (row.catalog_icon as CatalogIconName) || undefined,
      landmarkNotes: row.landmark_notes || undefined,
      parkingInfo: row.parking_info || undefined,
      paymentMethods,
      reservationPolicy: row.reservation_policy || undefined,
      socialLinks,
      lifecycleStatus: (row.lifecycle_status as StoreLifecycleStatus) || "ACTIVE",
      pausedUntilNote: row.paused_until_note || undefined,
      reopenDate: row.reopen_date || undefined,
      forSaleToken: row.for_sale_token || undefined,
      closedNotice: row.closed_notice || undefined,
      reservationFeeEnabled: Boolean(row.reservation_fee_enabled),
      reservationFeeAmount: row.reservation_fee_amount ?? 0,
      reservationFeeLabel: row.reservation_fee_label || undefined,
      reservationFeeQrUrl: row.reservation_fee_qr_url || undefined,
      reservationFeePolicy: row.reservation_fee_policy || undefined,
      bookingCode: row.booking_code || undefined,
    };

    return listing;
  }

  private attachPromosAndBrands(listings: StoreListing[]): StoreListing[] {
    if (listings.length === 0) return listings;

    const storeIds = listings.map((s) => s.id);
    const placeholders = storeIds.map(() => "?").join(",");
    const now = Date.now();

    try {
      const promoQuery = `
        SELECT * FROM store_promotions 
        WHERE store_id IN (${placeholders}) AND is_active = 1 AND (expires_at IS NULL OR expires_at > ?)
        ORDER BY created_at DESC
      `;
      const promoStmt = this.getCachedStatement(promoQuery);
      const promoRows = promoStmt.all(...storeIds, now) as unknown as Array<Parameters<typeof this.mapPromoRow>[0]>;

      const promoMap = new Map<string, StorePromotion>();
      const allPromosMap = new Map<string, StorePromotion[]>();
      for (const p of promoRows) {
        const mapped = this.mapPromoRow(p);
        if (!promoMap.has(p.store_id)) {
          promoMap.set(p.store_id, mapped);
        }
        const list = allPromosMap.get(p.store_id) || [];
        list.push(mapped);
        allPromosMap.set(p.store_id, list);
      }

      for (const store of listings) {
        const promo = promoMap.get(store.id);
        if (promo) {
          store.activePromotion = promo;
        }
        const allPromos = allPromosMap.get(store.id);
        if (allPromos) {
          store.promotions = allPromos;
        }
      }
    } catch {
      // ignore
    }

    // Attach brand info if brandId exists
    const brandIds = Array.from(new Set(listings.map((s) => s.brandId).filter(Boolean))) as string[];
    for (const brandId of brandIds) {
      try {
        const brand = this.getBrandGroup(brandId);
        if (brand) {
          for (const store of listings) {
            if (store.brandId === brandId) {
              store.brandName = brand.name;
              store.branchCount = brand.branchCount;
            }
          }
        }
      } catch {
        // ignore
      }
    }

    return listings;
  }

  private mapAppointmentRow(row: EphemeralAppointmentDbRow): EphemeralAppointmentRecord {
    return {
      id: row.id,
      storeId: row.store_id,
      encryptedData: row.encrypted_data,
      encryptedKey: row.encrypted_key,
      iv: row.iv,
      consentHash: row.consent_hash,
      consentTimestamp: row.consent_timestamp,
      isAcknowledged: Boolean(row.is_acknowledged),
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      status: (row.status as AppointmentStatus) || "PENDING",
      verificationStep: (row.verification_step as VerificationStep) || "ARRIVED",
      rescheduledDate: row.rescheduled_date || undefined,
      rescheduledTime: row.rescheduled_time || undefined,
      partySize: row.party_size ?? undefined,
      notes: row.notes || undefined,
      merchantNotes: row.merchant_notes || undefined,
      customerEmail: row.customer_email || undefined,
      completedAt: row.completed_at ?? undefined,
      reserveeEncryptedData: row.reservee_encrypted_data || undefined,
      reserveeIv: row.reservee_iv || undefined,
      reserveeSalt: row.reservee_salt || undefined,
      paymentReceiptData: row.payment_receipt_data || undefined,
      paymentVerified: Boolean(row.payment_verified),
      paymentVerifiedAt: row.payment_verified_at ?? undefined,
    };
  }

  private calculateHaversine(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth radius in kilometers
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(2));
  }

  // --- Platform Telemetry & Analytics (Zero-PII Compliance) ---

  public getTelemetryStats(): PlatformTelemetryStats {
    const totalRow = this.db.prepare("SELECT COUNT(*) as c FROM stores WHERE verification_status != 'DEACTIVATED'").get() as { c: number } | undefined;
    const verifiedRow = this.db.prepare("SELECT COUNT(*) as c FROM stores WHERE verification_status = 'VERIFIED'").get() as { c: number } | undefined;
    const pendingRow = this.db.prepare("SELECT COUNT(*) as c FROM stores WHERE verification_status = 'PENDING_REVIEW'").get() as { c: number } | undefined;
    const deactRow = this.db.prepare("SELECT COUNT(*) as c FROM stores WHERE verification_status = 'DEACTIVATED'").get() as { c: number } | undefined;
    const apptTotalRow = this.db.prepare("SELECT COUNT(*) as c FROM ephemeral_appointments").get() as { c: number } | undefined;
    const apptActiveRow = this.db.prepare("SELECT COUNT(*) as c FROM ephemeral_appointments WHERE is_acknowledged = 0").get() as { c: number } | undefined;
    const repTotalRow = this.db.prepare("SELECT COUNT(*) as c FROM reports").get() as { c: number } | undefined;
    const repPendingRow = this.db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'PENDING'").get() as { c: number } | undefined;

    const totalStores = totalRow?.c || 0;
    return {
      totalListings: totalStores,
      verifiedListings: verifiedRow?.c || 0,
      pendingListings: pendingRow?.c || 0,
      deactivatedListings: deactRow?.c || 0,
      totalAppointmentsRelayed: apptTotalRow?.c || 0,
      activeAppointmentsBuffer: apptActiveRow?.c || 0,
      totalSafeHarborReports: repTotalRow?.c || 0,
      pendingSafeHarborReports: repPendingRow?.c || 0,
      invitesGeneratedEstimate: Math.max(14, totalStores * 3 + 12),
      dailyDiscoveryViewsEstimate: Math.max(120, totalStores * 28 + 45),
    };
  }

  // --- Store Change Review Queue (Major Change Detection) ---

  public createStoreChangeReview(
    storeId: string,
    storeName: string,
    changedFields: Record<string, { old: unknown; new: unknown }>
  ): StoreChangeReview {
    const id = "rev_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO store_change_reviews (id, store_id, store_name, changed_fields, status, created_at)
      VALUES (?, ?, ?, ?, 'PENDING', ?)
    `);
    stmt.run(id, storeId, storeName, JSON.stringify(changedFields), now);
    return {
      id,
      storeId,
      storeName,
      changedFields,
      status: "PENDING",
      createdAt: now,
    };
  }

  public listStoreChangeReviews(status?: "PENDING" | "APPROVED" | "REJECTED"): StoreChangeReview[] {
    let sql = "SELECT * FROM store_change_reviews";
    const params: string[] = [];
    if (status) {
      sql += " WHERE status = ?";
      params.push(status);
    }
    sql += " ORDER BY created_at DESC";
    const rows = this.db.prepare(sql).all(...params) as unknown as Array<{
      id: string;
      store_id: string;
      store_name: string;
      changed_fields: string;
      status: string;
      reviewed_by: string | null;
      created_at: number;
      reviewed_at: number | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      storeId: r.store_id,
      storeName: r.store_name,
      changedFields: JSON.parse(r.changed_fields || "{}"),
      status: r.status as "PENDING" | "APPROVED" | "REJECTED",
      reviewedBy: r.reviewed_by || undefined,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at || undefined,
    }));
  }

  public resolveStoreChangeReview(
    id: string,
    action: "APPROVE" | "REJECT",
    reviewedBy: string
  ): boolean {
    const now = Date.now();
    const status = action === "APPROVE" ? "APPROVED" : "REJECTED";
    const stmt = this.db.prepare(`
      UPDATE store_change_reviews
      SET status = ?, reviewed_by = ?, reviewed_at = ?
      WHERE id = ?
    `);
    stmt.run(status, reviewedBy, now, id);

    const row = this.db.prepare("SELECT store_id FROM store_change_reviews WHERE id = ?").get(id) as { store_id: string } | undefined;
    if (row?.store_id) {
      this.db.prepare("UPDATE stores SET has_pending_changes = 0 WHERE id = ?").run(row.store_id);
    }
    return true;
  }

  // --- Admin Staff & Role Management ---

  public getDefaultPermissionsForRole(role: AdminRole): AdminStaffPermissions {
    switch (role) {
      case "SUPER_ADMIN":
        return {
          tabs: [
            "work_queues", "stores", "pending", "changes", "reports",
            "categories", "ownership", "announcements", "ads",
            "policies", "staff", "messages", "audit", "security",
          ],
          canEscalateIt: true,
          canManageCases: true,
        };
      case "OPS_LEAD":
        return {
          tabs: [
            "work_queues", "stores", "pending", "changes", "reports",
            "categories", "ownership", "announcements", "messages", "audit",
          ],
          canEscalateIt: true,
          canManageCases: true,
        };
      case "IT_SUPPORT":
        return {
          tabs: ["work_queues", "stores", "messages", "audit", "security"],
          canEscalateIt: true,
          canManageCases: true,
        };
      case "MODERATOR":
      default:
        return {
          tabs: ["work_queues", "stores", "pending", "changes", "reports", "messages"],
          canEscalateIt: true,
          canManageCases: true,
        };
    }
  }

  private mapAdminStaffRow(r: {
    id: string;
    name: string;
    email: string;
    role: string;
    access_key_prefix: string;
    is_active: number;
    permissions_json?: string | null;
    menu_visibility_mode?: string | null;
    totp_enabled?: number | null;
    backup_codes_json?: string | null;
    created_at: number;
    last_login_at: number | null;
  }): AdminStaffMember {
    const role = (["SUPER_ADMIN", "OPS_LEAD", "MODERATOR", "IT_SUPPORT"].includes(r.role)
      ? r.role
      : "MODERATOR") as AdminRole;
    let permissions = this.getDefaultPermissionsForRole(role);
    if (r.permissions_json) {
      try {
        const parsed = JSON.parse(r.permissions_json) as Partial<AdminStaffPermissions>;
        if (Array.isArray(parsed.tabs)) {
          permissions = {
            tabs: parsed.tabs.map(String),
            canEscalateIt: parsed.canEscalateIt ?? true,
            canManageCases: parsed.canManageCases ?? true,
          };
        }
      } catch {
        // fallback to role default
      }
    }
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      role,
      accessKeyPrefix: r.access_key_prefix,
      isActive: Boolean(r.is_active),
      permissions,
      menuVisibilityMode: r.menu_visibility_mode === "HIDE" ? "HIDE" : "GRAY_OUT",
      totpEnabled: Boolean(r.totp_enabled),
      hasBackupCodes: Boolean(r.backup_codes_json),
      createdAt: r.created_at,
      lastLoginAt: r.last_login_at || undefined,
    };
  }

  public listAdminStaff(): AdminStaffMember[] {
    const rows = this.db.prepare("SELECT * FROM admin_staff ORDER BY created_at DESC").all() as unknown as Array<{
      id: string;
      name: string;
      email: string;
      role: string;
      access_key_prefix: string;
      is_active: number;
      permissions_json: string | null;
      menu_visibility_mode: string | null;
      totp_enabled: number | null;
      backup_codes_json: string | null;
      created_at: number;
      last_login_at: number | null;
    }>;

    return rows.map((r) => this.mapAdminStaffRow(r));
  }

  public createAdminStaff(
    name: string,
    email: string,
    role: AdminRole = "MODERATOR",
    options?: {
      permissions?: AdminStaffPermissions;
      menuVisibilityMode?: AdminMenuVisibilityMode;
    }
  ): { staff: AdminStaffMember; rawKey: string } {
    const id = "staff_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const rawKey = "cxvre_mod_" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const keyPrefix = rawKey.slice(0, 16) + "...";
    const now = Date.now();
    const permissions = options?.permissions ?? this.getDefaultPermissionsForRole(role);
    const menuVisibilityMode = options?.menuVisibilityMode ?? "GRAY_OUT";

    const stmt = this.db.prepare(`
      INSERT INTO admin_staff (
        id, name, email, role, access_key_prefix, access_key_hash,
        is_active, permissions_json, menu_visibility_mode, totp_enabled, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?)
    `);
    stmt.run(
      id,
      name,
      email.toLowerCase(),
      role,
      keyPrefix,
      rawKey,
      JSON.stringify(permissions),
      menuVisibilityMode,
      now
    );

    return {
      staff: {
        id,
        name,
        email: email.toLowerCase(),
        role,
        accessKeyPrefix: keyPrefix,
        isActive: true,
        permissions,
        menuVisibilityMode,
        totpEnabled: false,
        hasBackupCodes: false,
        createdAt: now,
      },
      rawKey,
    };
  }

  public getAdminStaffAuthByKey(rawKey: string): {
    staff: AdminStaffMember;
    totpSecret?: string;
    backupCodes: string[];
  } | null {
    const row = this.db
      .prepare("SELECT * FROM admin_staff WHERE access_key_hash = ? AND is_active = 1 LIMIT 1")
      .get(rawKey) as
      | {
          id: string;
          name: string;
          email: string;
          role: string;
          access_key_prefix: string;
          is_active: number;
          permissions_json: string | null;
          menu_visibility_mode: string | null;
          totp_secret: string | null;
          totp_enabled: number | null;
          backup_codes_json: string | null;
          created_at: number;
          last_login_at: number | null;
        }
      | undefined;

    if (!row) return null;

    let backupCodes: string[] = [];
    if (row.backup_codes_json) {
      try {
        const parsed = JSON.parse(row.backup_codes_json);
        if (Array.isArray(parsed)) backupCodes = parsed.map(String);
      } catch {
        backupCodes = [];
      }
    }

    return {
      staff: this.mapAdminStaffRow(row),
      totpSecret: row.totp_secret || undefined,
      backupCodes,
    };
  }

  public markAdminStaffLogin(id: string): void {
    this.db.prepare("UPDATE admin_staff SET last_login_at = ? WHERE id = ?").run(Date.now(), id);
  }

  public updateAdminStaffConfig(
    id: string,
    updates: {
      role?: AdminRole;
      permissions?: AdminStaffPermissions;
      menuVisibilityMode?: AdminMenuVisibilityMode;
      isActive?: boolean;
    }
  ): AdminStaffMember | null {
    const row = this.db.prepare("SELECT * FROM admin_staff WHERE id = ?").get(id) as
      | {
          id: string;
          role: string;
          permissions_json: string | null;
          menu_visibility_mode: string | null;
          is_active: number;
        }
      | undefined;
    if (!row) return null;

    const nextRole = updates.role ?? (row.role as AdminRole);
    const nextPerms =
      updates.permissions ??
      (updates.role
        ? this.getDefaultPermissionsForRole(nextRole)
        : row.permissions_json
          ? (JSON.parse(row.permissions_json) as AdminStaffPermissions)
          : this.getDefaultPermissionsForRole(nextRole));
    const nextVis = updates.menuVisibilityMode ?? row.menu_visibility_mode ?? "GRAY_OUT";
    const nextActive = updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : row.is_active;

    this.db
      .prepare(
        "UPDATE admin_staff SET role = ?, permissions_json = ?, menu_visibility_mode = ?, is_active = ? WHERE id = ?"
      )
      .run(nextRole, JSON.stringify(nextPerms), nextVis, nextActive, id);

    const updated = this.db.prepare("SELECT * FROM admin_staff WHERE id = ?").get(id) as Parameters<
      DatabaseManager["mapAdminStaffRow"]
    >[0];
    return this.mapAdminStaffRow(updated);
  }

  public toggleAdminStaff(id: string, isActive: boolean): boolean {
    this.db.prepare("UPDATE admin_staff SET is_active = ? WHERE id = ?").run(isActive ? 1 : 0, id);
    return true;
  }

  public deleteAdminStaff(id: string): boolean {
    this.db.prepare("DELETE FROM admin_staff WHERE id = ?").run(id);
    return true;
  }

  // --- Support Messages (hi@cxvre.com Stub) ---

  public createSupportMessage(params: {
    senderName: string;
    senderEmail: string;
    subject: string;
    message: string;
    category?: "MERCHANT_INQUIRY" | "TAKEDOWN" | "BUG_REPORT" | "GENERAL";
  }): AdminSupportMessage {
    const id = "msg_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const category = params.category || "GENERAL";
    this.db.prepare(`
      INSERT INTO admin_support_messages (id, sender_name, sender_email, subject, message, category, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'UNREAD', ?)
    `).run(id, params.senderName, params.senderEmail, params.subject, params.message, category, now);

    return {
      id,
      senderName: params.senderName,
      senderEmail: params.senderEmail,
      subject: params.subject,
      message: params.message,
      category,
      status: "UNREAD",
      createdAt: now,
    };
  }

  public listSupportMessages(status?: string): AdminSupportMessage[] {
    let sql = "SELECT * FROM admin_support_messages";
    const params: string[] = [];
    if (status) {
      sql += " WHERE status = ?";
      params.push(status);
    }
    sql += " ORDER BY created_at DESC";
    const rows = this.db.prepare(sql).all(...params) as unknown as Array<{
      id: string;
      sender_name: string;
      sender_email: string;
      subject: string;
      message: string;
      category: string;
      status: string;
      reply_text: string | null;
      created_at: number;
      replied_at: number | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      senderName: r.sender_name,
      senderEmail: r.sender_email,
      subject: r.subject,
      message: r.message,
      category: r.category as "MERCHANT_INQUIRY" | "TAKEDOWN" | "BUG_REPORT" | "GENERAL",
      status: r.status as "UNREAD" | "READ" | "REPLIED" | "ARCHIVED",
      replyText: r.reply_text || undefined,
      createdAt: r.created_at,
      repliedAt: r.replied_at || undefined,
    }));
  }

  public replySupportMessage(id: string, replyText: string): boolean {
    this.db.prepare(`
      UPDATE admin_support_messages
      SET reply_text = ?, status = 'REPLIED', replied_at = ?
      WHERE id = ?
    `).run(replyText, Date.now(), id);
    return true;
  }

  // --- Platform Announcements ---

  public createPlatformAnnouncement(
    title: string,
    content: string,
    category: "MAINTENANCE" | "SECURITY" | "COMPLIANCE" | "FEATURE" | "UPDATE" = "UPDATE"
  ): PlatformAnnouncement {
    const id = "ann_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO platform_announcements (id, title, content, category, is_active, created_at)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(id, title, content, category, now);

    return {
      id,
      title,
      content,
      category,
      isActive: true,
      createdAt: now,
    };
  }

  public listPlatformAnnouncements(): PlatformAnnouncement[] {
    const rows = this.db.prepare(`
      SELECT * FROM platform_announcements ORDER BY created_at DESC
    `).all() as unknown as Array<{
      id: string;
      title: string;
      content: string;
      category: string;
      is_active: number;
      created_at: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      category: r.category as "MAINTENANCE" | "SECURITY" | "COMPLIANCE" | "FEATURE" | "UPDATE",
      isActive: Boolean(r.is_active),
      createdAt: r.created_at,
    }));
  }

  public getActiveAnnouncements(): PlatformAnnouncement[] {
    return this.listPlatformAnnouncements().filter((a) => a.isActive);
  }

  public deactivatePlatformAnnouncement(id: string): boolean {
    const res = this.db
      .prepare("UPDATE platform_announcements SET is_active = 0 WHERE id = ?")
      .run(id);
    return res.changes > 0;
  }

  // --- Phase 7: Anonymized City Search Stats (Zero PII) ---

  public incrementCitySearchCount(cityName: string): void {
    const clean = cityName.trim();
    if (!clean || clean.toUpperCase() === "ALL") return;
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO city_search_stats (city_name, search_count, is_pinned, updated_at)
      VALUES (?, 1, 0, ?)
      ON CONFLICT(city_name) DO UPDATE SET
        search_count = search_count + 1,
        updated_at = excluded.updated_at
    `).run(clean, now);
  }

  public getTopSearchedCities(limit: number = 6): Array<{ cityName: string; searchCount: number; isPinned?: boolean }> {
    const safeLimit = Math.min(Math.max(1, limit), 20);
    const rows = this.db.prepare(`
      SELECT city_name, search_count, COALESCE(is_pinned, 0) as is_pinned FROM city_search_stats
      ORDER BY is_pinned DESC, search_count DESC, updated_at DESC
      LIMIT ?
    `).all(safeLimit) as unknown as Array<{ city_name: string; search_count: number; is_pinned: number }>;

    return rows.map((r) => ({
      cityName: r.city_name,
      searchCount: r.search_count,
      isPinned: Boolean(r.is_pinned),
    }));
  }

  public listCitySearchStats(): Array<{
    cityName: string;
    searchCount: number;
    isPinned: boolean;
    updatedAt: number;
  }> {
    const rows = this.db.prepare(`
      SELECT city_name, search_count, COALESCE(is_pinned, 0) as is_pinned, updated_at
      FROM city_search_stats
      ORDER BY is_pinned DESC, search_count DESC, updated_at DESC
    `).all() as unknown as Array<{
      city_name: string;
      search_count: number;
      is_pinned: number;
      updated_at: number;
    }>;

    return rows.map((r) => ({
      cityName: r.city_name,
      searchCount: r.search_count,
      isPinned: Boolean(r.is_pinned),
      updatedAt: r.updated_at,
    }));
  }

  public pinCitySearchStat(cityName: string, isPinned: boolean): boolean {
    const clean = cityName.trim();
    if (!clean) return false;
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO city_search_stats (city_name, search_count, is_pinned, updated_at)
      VALUES (?, 1, ?, ?)
      ON CONFLICT(city_name) DO UPDATE SET
        is_pinned = excluded.is_pinned,
        updated_at = excluded.updated_at
    `).run(clean, isPinned ? 1 : 0, now);
    return true;
  }

  public resetCitySearchStat(cityName: string): boolean {
    const clean = cityName.trim();
    if (!clean) return false;
    const res = this.db.prepare("DELETE FROM city_search_stats WHERE city_name = ?").run(clean);
    return res.changes > 0;
  }

  public adminOverrideStore(
    storeId: string,
    overrides: {
      clearPromos?: boolean;
      clearVideoUrl?: boolean;
      sponsoredEarlyAccess?: boolean;
      liveSeatingStatus?: LiveSeatingStatus;
      customSeatingNote?: string | null;
    }
  ): StoreListing | null {
    const now = Date.now();
    if (overrides.clearPromos) {
      this.db
        .prepare("UPDATE store_promotions SET is_active = 0 WHERE store_id = ?")
        .run(storeId);
    }

    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (overrides.clearVideoUrl) {
      fields.push("video_url = NULL");
    }
    if (overrides.sponsoredEarlyAccess !== undefined) {
      fields.push("sponsored_early_access = ?");
      values.push(overrides.sponsoredEarlyAccess ? 1 : 0);
    }
    if (overrides.liveSeatingStatus !== undefined) {
      fields.push("live_seating_status = ?");
      values.push(overrides.liveSeatingStatus);
    }
    if (overrides.customSeatingNote !== undefined) {
      fields.push("custom_seating_note = ?");
      values.push(overrides.customSeatingNote || null);
    }

    if (fields.length > 0) {
      fields.push("updated_at = ?");
      values.push(now, storeId);
      this.db.prepare(`UPDATE stores SET ${fields.join(", ")} WHERE id = ?`).run(...values);
    }

    return this.getStoreById(storeId);
  }

  // --- Phase 7: Sponsored Spotlights & Admin Ad Governance ---

  public setStoreSponsoredEarlyAccess(storeId: string, optedIn: boolean): boolean {
    const now = Date.now();
    const res = this.db.prepare(`
      UPDATE stores SET sponsored_early_access = ?, updated_at = ? WHERE id = ?
    `).run(optedIn ? 1 : 0, now, storeId);
    return res.changes > 0;
  }

  public getSponsoredEarlyAccessStores(): Array<{
    id: string;
    name: string;
    category: string;
    city: string;
    ownerEmail: string;
    updatedAt: number;
  }> {
    const rows = this.db.prepare(`
      SELECT id, name, category, city, owner_email, email, updated_at
      FROM stores
      WHERE sponsored_early_access = 1
      ORDER BY updated_at DESC
    `).all() as unknown as Array<{
      id: string;
      name: string;
      category: string;
      city: string | null;
      owner_email: string | null;
      email: string;
      updated_at: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      city: r.city || "Philippines",
      ownerEmail: r.owner_email || r.email,
      updatedAt: r.updated_at,
    }));
  }

  public getAdGovernanceSettings(): {
    adsEnabled: boolean;
    defaultCityCap: number;
    cityCaps: Record<string, number>;
  } {
    const row = this.db.prepare(`
      SELECT value FROM platform_settings WHERE key = 'ad_governance'
    `).get() as unknown as { value: string } | undefined;

    if (!row) {
      return {
        adsEnabled: false,
        defaultCityCap: 3,
        cityCaps: { "Cebu City": 4, "Makati": 5, "Taguig": 5, "Panglao": 2 },
      };
    }
    try {
      const parsed = JSON.parse(row.value) as {
        adsEnabled?: boolean;
        defaultCityCap?: number;
        cityCaps?: Record<string, number>;
      };
      return {
        adsEnabled: Boolean(parsed.adsEnabled),
        defaultCityCap: Number(parsed.defaultCityCap ?? 3),
        cityCaps: parsed.cityCaps ?? {},
      };
    } catch {
      return { adsEnabled: false, defaultCityCap: 3, cityCaps: {} };
    }
  }

  public updateAdGovernanceSettings(settings: {
    adsEnabled?: boolean;
    defaultCityCap?: number;
    cityCaps?: Record<string, number>;
  }): {
    adsEnabled: boolean;
    defaultCityCap: number;
    cityCaps: Record<string, number>;
  } {
    const current = this.getAdGovernanceSettings();
    const merged = {
      adsEnabled: settings.adsEnabled ?? current.adsEnabled,
      defaultCityCap: settings.defaultCityCap ?? current.defaultCityCap,
      cityCaps: settings.cityCaps ?? current.cityCaps,
    };
    this.db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES ('ad_governance', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(JSON.stringify(merged), Date.now());
    return merged;
  }

  // --- Phase 7: Supporters Applause Counter ---

  public getSupporterApplauseCount(): number {
    const row = this.db.prepare(`
      SELECT value FROM platform_settings WHERE key = 'supporter_applause'
    `).get() as unknown as { value: string } | undefined;
    return row ? parseInt(row.value, 10) || 142 : 142;
  }

  public incrementSupporterApplause(): number {
    const next = this.getSupporterApplauseCount() + 1;
    this.db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES ('supporter_applause', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(String(next), Date.now());
    return next;
  }

  // --- Phase 7: Hardened Developer API Sliding-Window Rate Limiter ---

  public checkDeveloperApiRateLimit(
    apiKeyId: string,
    environment: "test" | "prod"
  ): {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const limit = environment === "prod" ? 30 : 10;
    const windowMs = 60_000;
    const now = Date.now();
    const windowStart = Math.floor(now / windowMs) * windowMs;
    const windowId = `${apiKeyId}:${windowStart}`;

    // Prune stale windows older than 5 minutes to keep SQLite compact
    try {
      this.db.prepare(`
        DELETE FROM merchant_api_rate_limits WHERE window_start < ?
      `).run(now - 5 * windowMs);
    } catch {
      // non-fatal
    }

    const row = this.db.prepare(`
      SELECT request_count FROM merchant_api_rate_limits WHERE id = ?
    `).get(windowId) as unknown as { request_count: number } | undefined;

    const currentCount = row ? row.request_count : 0;
    if (currentCount >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    this.db.prepare(`
      INSERT INTO merchant_api_rate_limits (id, api_key_id, window_start, request_count)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET request_count = request_count + 1
    `).run(windowId, apiKeyId, windowStart);

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - (currentCount + 1)),
      retryAfterSeconds: 0,
    };
  }

  // --- Phase 8: E2EE Reservation Chat Messages ---

  public saveChatMessage(params: {
    id: string;
    reservationCode: string;
    storeId: string;
    senderRole: "CUSTOMER" | "MERCHANT";
    ciphertext: string;
    iv: string;
  }): {
    id: string;
    reservationCode: string;
    storeId: string;
    senderRole: "CUSTOMER" | "MERCHANT";
    ciphertext: string;
    iv: string;
    createdAt: number;
  } {
    const normalizedCode = params.reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const createdAt = Date.now();
    this.db.prepare(`
      INSERT INTO reservation_chat_messages (id, reservation_code, store_id, sender_role, ciphertext, iv, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.id,
      normalizedCode,
      params.storeId,
      params.senderRole,
      params.ciphertext,
      params.iv,
      createdAt
    );

    return {
      id: params.id,
      reservationCode: normalizedCode,
      storeId: params.storeId,
      senderRole: params.senderRole,
      ciphertext: params.ciphertext,
      iv: params.iv,
      createdAt,
    };
  }

  public getChatMessages(
    reservationCode: string,
    since: number = 0
  ): Array<{
    id: string;
    reservationCode: string;
    storeId: string;
    senderRole: "CUSTOMER" | "MERCHANT";
    ciphertext: string;
    iv: string;
    createdAt: number;
  }> {
    const normalizedCode = reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const rows = this.db.prepare(`
      SELECT id, reservation_code, store_id, sender_role, ciphertext, iv, created_at
      FROM reservation_chat_messages
      WHERE reservation_code = ? AND created_at > ?
      ORDER BY created_at ASC
      LIMIT 200
    `).all(normalizedCode, since) as unknown as Array<{
      id: string;
      reservation_code: string;
      store_id: string;
      sender_role: "CUSTOMER" | "MERCHANT";
      ciphertext: string;
      iv: string;
      created_at: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      reservationCode: r.reservation_code,
      storeId: r.store_id,
      senderRole: r.sender_role,
      ciphertext: r.ciphertext,
      iv: r.iv,
      createdAt: r.created_at,
    }));
  }

  public purgeChatMessages(reservationCode: string): void {
    const normalizedCode = reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    try {
      this.db.prepare(`
        DELETE FROM reservation_chat_messages WHERE reservation_code = ?
      `).run(normalizedCode);
    } catch {
      // ignore
    }
  }

  // --- Phase 8: Live Policy CMS ---

  public getSitePolicy(slug: string): {
    slug: string;
    title: string;
    effectiveDate: string;
    sections: Array<{ id: string; title: string; body: string }>;
    updatedAt: number;
  } | null {
    const row = this.db.prepare(`
      SELECT slug, title, effective_date, sections_json, updated_at
      FROM site_policies
      WHERE slug = ?
    `).get(slug) as unknown as {
      slug: string;
      title: string;
      effective_date: string;
      sections_json: string;
      updated_at: number;
    } | undefined;

    if (!row) return null;
    let sections: Array<{ id: string; title: string; body: string }> = [];
    try {
      sections = JSON.parse(row.sections_json);
    } catch {
      sections = [];
    }
    return {
      slug: row.slug,
      title: row.title,
      effectiveDate: row.effective_date,
      sections,
      updatedAt: row.updated_at,
    };
  }

  public getAllSitePolicies(): Array<{
    slug: string;
    title: string;
    effectiveDate: string;
    sections: Array<{ id: string; title: string; body: string }>;
    updatedAt: number;
  }> {
    const rows = this.db.prepare(`
      SELECT slug, title, effective_date, sections_json, updated_at
      FROM site_policies
      ORDER BY slug ASC
    `).all() as unknown as Array<{
      slug: string;
      title: string;
      effective_date: string;
      sections_json: string;
      updated_at: number;
    }>;

    return rows.map((row) => {
      let sections: Array<{ id: string; title: string; body: string }> = [];
      try {
        sections = JSON.parse(row.sections_json);
      } catch {
        sections = [];
      }
      return {
        slug: row.slug,
        title: row.title,
        effectiveDate: row.effective_date,
        sections,
        updatedAt: row.updated_at,
      };
    });
  }

  public upsertSitePolicy(params: {
    slug: string;
    title: string;
    effectiveDate: string;
    sections: Array<{ id: string; title: string; body: string }>;
  }): {
    slug: string;
    title: string;
    effectiveDate: string;
    sections: Array<{ id: string; title: string; body: string }>;
    updatedAt: number;
  } {
    const updatedAt = Date.now();
    this.db.prepare(`
      INSERT INTO site_policies (slug, title, effective_date, sections_json, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        title = excluded.title,
        effective_date = excluded.effective_date,
        sections_json = excluded.sections_json,
        updated_at = excluded.updated_at
    `).run(
      params.slug,
      params.title,
      params.effectiveDate,
      JSON.stringify(params.sections),
      updatedAt
    );

    return {
      slug: params.slug,
      title: params.title,
      effectiveDate: params.effectiveDate,
      sections: params.sections,
      updatedAt,
    };
  }

  // ============================================================================
  // Phase 11: Permanent Store Deletion, Public Feedback, 2FA, Shifts, Cases & Chat
  // ============================================================================

  public deleteStorePermanently(storeId: string): boolean {
    const existing = this.getStoreById(storeId);
    if (!existing) return false;

    this.db.exec("BEGIN");
    try {
      this.db.prepare("DELETE FROM merchant_sessions WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM merchant_api_keys WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM merchant_webhooks WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM store_promotions WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM ephemeral_appointments WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM reservation_chat_messages WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM reports WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM store_change_reviews WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM ownership_claims WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM store_transfer_tokens WHERE store_id = ?").run(storeId);
      this.db.prepare("DELETE FROM stores WHERE id = ?").run(storeId);
      this.db.exec("COMMIT");
      return true;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  public revokeAllMerchantSessions(storeIds: string[]): number {
    if (storeIds.length === 0) return 0;
    const placeholders = storeIds.map(() => "?").join(",");
    const result = this.db
      .prepare(`DELETE FROM merchant_sessions WHERE store_id IN (${placeholders})`)
      .run(...storeIds);
    return Number(result.changes || 0);
  }

  public countActiveMerchantSessions(storeIds: string[]): number {
    if (storeIds.length === 0) return 0;
    const now = Date.now();
    const placeholders = storeIds.map(() => "?").join(",");
    const row = this.db
      .prepare(
        `SELECT COUNT(*) as total FROM merchant_sessions WHERE store_id IN (${placeholders}) AND expires_at > ?`
      )
      .get(...storeIds, now) as { total: number } | undefined;
    return row?.total ?? 0;
  }

  public rotateStoreVaultAndAuthKey(
    storeId: string,
    params: {
      authHash: string;
      authSalt: string;
      encryptedPrivateKey: string;
      keySalt: string;
      keyIv: string;
    }
  ): boolean {
    const res = this.db
      .prepare(`
        UPDATE stores
        SET auth_hash = ?, auth_salt = ?, encrypted_private_key = ?, key_salt = ?, key_iv = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        params.authHash,
        params.authSalt,
        params.encryptedPrivateKey,
        params.keySalt,
        params.keyIv,
        Date.now(),
        storeId
      );
    return Number(res.changes || 0) > 0;
  }

  // --- Platform Feedback Portal ---

  public createPlatformFeedback(params: {
    feedbackType: PlatformFeedbackRecord["feedbackType"];
    subject: string;
    description: string;
    affectedPage?: string;
    email?: string;
    attachments?: string[];
  }): PlatformFeedbackRecord {
    const id = "fb_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const createdAt = Date.now();
    const attachments = (params.attachments || []).filter(Boolean).slice(0, 3);
    this.db
      .prepare(`
        INSERT INTO platform_feedback (
          id, feedback_type, subject, description, affected_page, email, attachments_json, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
      `)
      .run(
        id,
        params.feedbackType,
        params.subject.trim(),
        params.description.trim(),
        params.affectedPage?.trim() || null,
        params.email?.trim() || null,
        attachments.length > 0 ? JSON.stringify(attachments) : null,
        createdAt
      );

    return {
      id,
      feedbackType: params.feedbackType,
      subject: params.subject.trim(),
      description: params.description.trim(),
      affectedPage: params.affectedPage?.trim() || undefined,
      email: params.email?.trim() || undefined,
      attachments: attachments.length > 0 ? attachments : undefined,
      status: "OPEN",
      createdAt,
    };
  }

  public listPlatformFeedback(limit: number = 100): PlatformFeedbackRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM platform_feedback ORDER BY created_at DESC LIMIT ?")
      .all(limit) as unknown as Array<{
      id: string;
      feedback_type: PlatformFeedbackRecord["feedbackType"];
      subject: string;
      description: string;
      affected_page: string | null;
      email: string | null;
      attachments_json: string | null;
      status: PlatformFeedbackRecord["status"];
      created_at: number;
    }>;

    return rows.map((r) => {
      let attachments: string[] | undefined;
      if (r.attachments_json) {
        try {
          const parsed = JSON.parse(r.attachments_json);
          if (Array.isArray(parsed) && parsed.length > 0) {
            attachments = parsed.map(String).filter(Boolean).slice(0, 3);
          }
        } catch {
          attachments = undefined;
        }
      }
      return {
        id: r.id,
        feedbackType: r.feedback_type,
        subject: r.subject,
        description: r.description,
        affectedPage: r.affected_page || undefined,
        email: r.email || undefined,
        attachments,
        status: r.status,
        createdAt: r.created_at,
      };
    });
  }

  public updatePlatformFeedbackStatus(
    id: string,
    status: PlatformFeedbackRecord["status"]
  ): boolean {
    const res = this.db.prepare("UPDATE platform_feedback SET status = ? WHERE id = ?").run(status, id);
    return Number(res.changes || 0) > 0;
  }

  // --- Owner & Staff TOTP 2FA Configuration ---

  public getOwnerTotpConfig(): {
    enabled: boolean;
    secret?: string;
    backupCodes: string[];
  } {
    const row = this.db
      .prepare("SELECT value FROM platform_settings WHERE key = 'owner_totp_config'")
      .get() as { value: string } | undefined;
    if (!row) return { enabled: false, backupCodes: [] };
    try {
      const parsed = JSON.parse(row.value) as {
        enabled?: boolean;
        secret?: string;
        backupCodes?: string[];
      };
      return {
        enabled: Boolean(parsed.enabled && parsed.secret),
        secret: parsed.secret,
        backupCodes: Array.isArray(parsed.backupCodes) ? parsed.backupCodes : [],
      };
    } catch {
      return { enabled: false, backupCodes: [] };
    }
  }

  public saveOwnerTotpConfig(config: {
    enabled: boolean;
    secret?: string;
    backupCodes: string[];
  }): void {
    this.db
      .prepare(`
        INSERT INTO platform_settings (key, value, updated_at)
        VALUES ('owner_totp_config', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `)
      .run(JSON.stringify(config), Date.now());
  }

  public saveStaffTotpConfig(
    staffId: string,
    config: { enabled: boolean; secret?: string; backupCodes: string[] }
  ): boolean {
    const res = this.db
      .prepare(
        "UPDATE admin_staff SET totp_enabled = ?, totp_secret = ?, backup_codes_json = ? WHERE id = ?"
      )
      .run(
        config.enabled ? 1 : 0,
        config.secret || null,
        JSON.stringify(config.backupCodes),
        staffId
      );
    return Number(res.changes || 0) > 0;
  }

  // --- Staff Shift Attendance (Time In / Time Out) ---

  public getActiveStaffShift(actorId: string): StaffShiftRecord | null {
    const row = this.db
      .prepare(
        "SELECT * FROM staff_shifts WHERE actor_id = ? AND clock_out_at IS NULL ORDER BY clock_in_at DESC LIMIT 1"
      )
      .get(actorId) as
      | {
          id: string;
          actor_id: string;
          actor_name: string;
          actor_role: string;
          clock_in_at: number;
          clock_out_at: number | null;
          notes: string | null;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      clockInAt: row.clock_in_at,
      clockOutAt: row.clock_out_at ?? undefined,
      notes: row.notes || undefined,
    };
  }

  public clockInStaff(actorId: string, actorName: string, actorRole: string, notes?: string): StaffShiftRecord {
    const existing = this.getActiveStaffShift(actorId);
    if (existing) return existing;

    const id = "shift_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const clockInAt = Date.now();
    this.db
      .prepare(
        "INSERT INTO staff_shifts (id, actor_id, actor_name, actor_role, clock_in_at, notes) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(id, actorId, actorName, actorRole, clockInAt, notes || null);

    return { id, actorId, actorName, actorRole, clockInAt, notes };
  }

  public clockOutStaff(actorId: string, notes?: string): StaffShiftRecord | null {
    const active = this.getActiveStaffShift(actorId);
    if (!active) return null;
    const clockOutAt = Date.now();
    this.db
      .prepare("UPDATE staff_shifts SET clock_out_at = ?, notes = COALESCE(?, notes) WHERE id = ?")
      .run(clockOutAt, notes || null, active.id);
    return { ...active, clockOutAt, notes: notes || active.notes };
  }

  public listStaffShifts(limit: number = 100): StaffShiftRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM staff_shifts ORDER BY clock_in_at DESC LIMIT ?")
      .all(limit) as unknown as Array<{
      id: string;
      actor_id: string;
      actor_name: string;
      actor_role: string;
      clock_in_at: number;
      clock_out_at: number | null;
      notes: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorName: r.actor_name,
      actorRole: r.actor_role,
      clockInAt: r.clock_in_at,
      clockOutAt: r.clock_out_at ?? undefined,
      notes: r.notes || undefined,
    }));
  }

  // --- Salesforce-Style Admin Work Queues & Case Management ---

  public createAdminCase(params: {
    queueType: AdminCaseQueueType;
    subject: string;
    summary: string;
    department?: AdminCaseDepartment;
    priority?: "NORMAL" | "HIGH" | "URGENT";
    relatedStoreId?: string;
    errorCode?: string;
    assignedTo?: string;
    createdBy: string;
  }): AdminCaseRecord {
    const id = "CASE-" + Date.now().toString(36).toUpperCase().slice(-5) + "-" + Math.random().toString(36).slice(2, 5).toUpperCase();
    const now = Date.now();
    const department: AdminCaseDepartment =
      params.department || (params.queueType === "IT_ERROR" ? "IT_SUPPORT" : "MODERATION");
    const priority = params.priority || (params.queueType === "IT_ERROR" ? "HIGH" : "NORMAL");

    this.db
      .prepare(`
        INSERT INTO admin_cases (
          id, queue_type, subject, summary, status, department, priority,
          related_store_id, error_code, assigned_to, created_by, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        params.queueType,
        params.subject.trim(),
        params.summary.trim(),
        department,
        priority,
        params.relatedStoreId || null,
        params.errorCode || null,
        params.assignedTo || null,
        params.createdBy,
        now,
        now
      );

    return {
      id,
      queueType: params.queueType,
      subject: params.subject.trim(),
      summary: params.summary.trim(),
      status: "OPEN",
      department,
      priority,
      relatedStoreId: params.relatedStoreId,
      errorCode: params.errorCode,
      assignedTo: params.assignedTo,
      createdBy: params.createdBy,
      createdAt: now,
      updatedAt: now,
    };
  }

  public listAdminCases(filter?: {
    queueType?: AdminCaseQueueType;
    status?: AdminCaseStatus;
    department?: AdminCaseDepartment;
    limit?: number;
  }): AdminCaseRecord[] {
    let query = "SELECT * FROM admin_cases WHERE 1=1";
    const params: (string | number)[] = [];

    if (filter?.queueType) {
      query += " AND queue_type = ?";
      params.push(filter.queueType);
    }
    if (filter?.status) {
      query += " AND status = ?";
      params.push(filter.status);
    }
    if (filter?.department) {
      query += " AND department = ?";
      params.push(filter.department);
    }

    query += " ORDER BY updated_at DESC LIMIT ?";
    params.push(filter?.limit ?? 150);

    const rows = this.db.prepare(query).all(...params) as unknown as Array<{
      id: string;
      queue_type: AdminCaseQueueType;
      subject: string;
      summary: string;
      status: AdminCaseStatus;
      department: AdminCaseDepartment;
      priority: "NORMAL" | "HIGH" | "URGENT";
      related_store_id: string | null;
      error_code: string | null;
      assigned_to: string | null;
      created_by: string;
      resolution_notes: string | null;
      created_at: number;
      updated_at: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      queueType: r.queue_type,
      subject: r.subject,
      summary: r.summary,
      status: r.status,
      department: r.department,
      priority: r.priority,
      relatedStoreId: r.related_store_id || undefined,
      errorCode: r.error_code || undefined,
      assignedTo: r.assigned_to || undefined,
      createdBy: r.created_by,
      resolutionNotes: r.resolution_notes || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  public updateAdminCase(
    id: string,
    updates: {
      status?: AdminCaseStatus;
      department?: AdminCaseDepartment;
      priority?: "NORMAL" | "HIGH" | "URGENT";
      assignedTo?: string;
      resolutionNotes?: string;
    }
  ): AdminCaseRecord | null {
    const existing = this.db.prepare("SELECT * FROM admin_cases WHERE id = ?").get(id) as
      | {
          id: string;
          status: AdminCaseStatus;
          department: AdminCaseDepartment;
          priority: "NORMAL" | "HIGH" | "URGENT";
          assigned_to: string | null;
          resolution_notes: string | null;
        }
      | undefined;
    if (!existing) return null;

    const updatedAt = Date.now();
    this.db
      .prepare(`
        UPDATE admin_cases
        SET status = ?, department = ?, priority = ?, assigned_to = ?, resolution_notes = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        updates.status ?? existing.status,
        updates.department ?? existing.department,
        updates.priority ?? existing.priority,
        updates.assignedTo !== undefined ? updates.assignedTo || null : existing.assigned_to,
        updates.resolutionNotes !== undefined
          ? updates.resolutionNotes.trim() || null
          : existing.resolution_notes,
        updatedAt,
        id
      );

    return this.listAdminCases({ limit: 200 }).find((c) => c.id === id) || null;
  }

  // --- Teams-Style Internal Admin Chat & Retention Engine ---

  public getAdminChatRetention(): AdminChatRetention {
    const row = this.db
      .prepare("SELECT value FROM platform_settings WHERE key = 'admin_chat_retention'")
      .get() as { value: string } | undefined;
    const val = row?.value;
    if (val === "24h" || val === "7d" || val === "30d" || val === "disabled") {
      return val;
    }
    return "24h";
  }

  public setAdminChatRetention(retention: AdminChatRetention): void {
    this.db
      .prepare(`
        INSERT INTO platform_settings (key, value, updated_at)
        VALUES ('admin_chat_retention', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `)
      .run(retention, Date.now());
  }

  public purgeExpiredAdminChat(now: number = Date.now()): number {
    const retention = this.getAdminChatRetention();
    if (retention === "disabled") return 0;

    const ttlMs =
      retention === "24h"
        ? 24 * 60 * 60 * 1000
        : retention === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;

    const cutoff = now - ttlMs;
    const res = this.db.prepare("DELETE FROM admin_chat_messages WHERE created_at < ?").run(cutoff);
    return Number(res.changes || 0);
  }

  public createAdminChatMessage(params: {
    channel: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    recipientId?: string;
    caseId?: string;
    mentions?: string[];
    message: string;
  }): AdminChatMessageRecord {
    this.purgeExpiredAdminChat();
    const id = "achat_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const createdAt = Date.now();
    this.db
      .prepare(`
        INSERT INTO admin_chat_messages (
          id, channel, sender_id, sender_name, sender_role,
          recipient_id, case_id, mentions, message, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        params.channel,
        params.senderId,
        params.senderName,
        params.senderRole,
        params.recipientId || null,
        params.caseId || null,
        params.mentions && params.mentions.length > 0 ? JSON.stringify(params.mentions) : null,
        params.message.trim(),
        createdAt
      );

    return {
      id,
      channel: params.channel,
      senderId: params.senderId,
      senderName: params.senderName,
      senderRole: params.senderRole,
      recipientId: params.recipientId,
      caseId: params.caseId,
      mentions: params.mentions,
      message: params.message.trim(),
      createdAt,
    };
  }

  public listAdminChatMessages(params: {
    channel?: string;
    caseId?: string;
    dmActorA?: string;
    dmActorB?: string;
    limit?: number;
  }): AdminChatMessageRecord[] {
    this.purgeExpiredAdminChat();
    let query = "SELECT * FROM admin_chat_messages WHERE 1=1";
    const sqlParams: (string | number)[] = [];

    if (params.caseId) {
      query += " AND case_id = ?";
      sqlParams.push(params.caseId);
    } else if (params.dmActorA && params.dmActorB) {
      query +=
        " AND channel = 'dm' AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))";
      sqlParams.push(params.dmActorA, params.dmActorB, params.dmActorB, params.dmActorA);
    } else if (params.channel) {
      query += " AND channel = ?";
      sqlParams.push(params.channel);
    }

    query += " ORDER BY created_at ASC LIMIT ?";
    sqlParams.push(params.limit ?? 120);

    const rows = this.db.prepare(query).all(...sqlParams) as unknown as Array<{
      id: string;
      channel: string;
      sender_id: string;
      sender_name: string;
      sender_role: string;
      recipient_id: string | null;
      case_id: string | null;
      mentions: string | null;
      message: string;
      created_at: number;
    }>;

    return rows.map((r) => {
      let mentions: string[] | undefined;
      if (r.mentions) {
        try {
          mentions = JSON.parse(r.mentions) as string[];
        } catch {
          mentions = undefined;
        }
      }
      return {
        id: r.id,
        channel: r.channel,
        senderId: r.sender_id,
        senderName: r.sender_name,
        senderRole: r.sender_role,
        recipientId: r.recipient_id || undefined,
        caseId: r.case_id || undefined,
        mentions,
        message: r.message,
        createdAt: r.created_at,
      };
    });
  }
}

export const dbManager = DatabaseManager.getInstance();
