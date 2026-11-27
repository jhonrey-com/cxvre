# Changelog

All notable changes to the **CXVRE** (`cxvre.com`) platform will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.4.2] - 2026-11-28

### Added
- Added Node 22 production `Dockerfile`, `.dockerignore`, `render.yaml` (with `/app/data` persistent disk and `/api/health` check), and `railway.json` for one-click deployment on Render or Railway.
- Added `"engines": { "node": ">=22.0.0" }` to `package.json` and Railway/Render deployment instructions to `README.md`.

## [1.4.1] - 2026-11-28

### Removed
- Removed all mock/sample seed stores (`scripts/seed.ts` and `npm run seed`) so new deployments start with an empty production database.
- Removed synthetic demo analytics fallback (`useDemoTelemetry`) from `MerchantAnalyticsGraph` so merchant dashboards display only live reservation records.

## [1.4.0] - 2026-11-14

### Added
- Unique short booking codes (`booking_code`) for every store with `https://book.cxvre.com/<code>` host routing in `src/middleware.ts` and `/b/[code]` fast `302` redirects to `/store/<id>?book=1`.
- Print-ready 5x7 inch / A5 portrait Table-Tent Standee template in `BookingQrModal` with Level-H QR encoding (`https://book.cxvre.com/<code>`), corner trim marks, isolated `@media print` styling, and `1500x2100 px` PNG download.
- Multi-layer cookie-free anti-bot protection (`GET /api/security/challenge`, SHA-256 Web Crypto Proof-of-Work, off-screen honeypot trap, minimum 1.5s dwell check, burst cooldowns, and accessible math/pattern fallback card) on booking, feedback, and merchant registration forms.
- Language switcher (`cURL`, `Node.js / TS`, `Python`) with verified request payloads, headers, and webhook signature checks on `/developers` and `/merchant/developers`, backed by `tests/integration/developer-docs.test.ts`.

### Changed
- Replaced the boxed `CLAUSE ##` banner on `/legal/*` pages (`LegalDocumentShell.tsx`) with sticky numbered section headings on the right-hand policy pane while keeping the left Table of Contents intact.
- Updated `/legal/privacy` and `/legal/cookies` to document the cookie-free, tracker-free background anti-bot verification check.
- Trimmed `scripts/seed.ts` to 2 clean sample stores (one cafe and one PC gaming lounge) for end-to-end beta testing.

## [1.3.0] - 2026-11-14

### Added
- User & Merchant step-by-step guide page (`/guide`) with sliding audience toggle animation (`?role=user` and `?role=merchant`), smooth panel glide transition, EN/FIL copy matching live UI (`Reception Desk`, 16-character Reservation Codes), and links from the footer, `/merchant/login`, and `/merchant/register`.
- Merchant One-Click Booking QR Code generator (`BookingQrModal`) in `/merchant/dashboard` and `/merchant/settings` with `1024x1280` PNG standee download, print-ready layout, and `?book=1` deep-link auto-open on `/store/[id]`.
- Optional Direct Static QR Reservation Fee / Downpayment workflow: merchants can upload a static payment QR (`PNG`/`JPG`/`WEBP`, max 2MB) and policy note in `/merchant/settings`, customers see the fee with a `Save QR` button and attach a binary-validated payment screenshot (`max 4MB`) in `BookingModal`, and merchants can view receipts and mark payments verified in `/merchant/dashboard`. Payment screenshots are wiped automatically upon completion, cancellation, or expiration.
- Screenshot attachment uploads (up to 3 `PNG`/`JPG`/`WEBP`/`GIF` images, 3MB each / 9MB total) on `/feedback` with binary magic-byte validation and inline lightbox viewing in the admin Feedback tab.
- Category-adaptive item catalog tag presets (`Food & Cafes`, `Gaming Cafes`, `Laundromats`, `Salons`, `Clinics/Studios/Other`) plus custom plain tags, filtering out food-only tags on non-food venues.

### Changed
- Standardized live store availability into 4 clear states across schemas, search ranking, badge SVG/JSON, store cards, profile badges, and merchant controls: `AVAILABLE` (Green), `LIMITED` (Amber), `BUSY` (Orange), and `FULL` (Red), while normalizing legacy `WAITLIST`/`CLOSED` database values.
- Redesigned global footer into a balanced 5-column layout (`Brand`, `Explore Cities`, `Platform`, `For Businesses`, `Legal & Safety`), removed `suggestions@cxvre.com` from the Platform column, and stacked the business invite input so placeholders never truncate.
- Fixed mobile registration wizard stepper tiles and restricted the `"Desktop Recommended"` notice banner on `/merchant/register` to mobile viewports (`< 768px`) with a dismiss button.
- Updated `/legal/terms`, `/legal/privacy`, and `/legal/safety` to cover non-custodial direct QR reservation fees, automatic payment screenshot deletion, and screenshot upload checks.
- Removed decorative eyebrow pill badges above headings across `/legal`, `/merchant/dashboard`, `/merchant/register/complete`, and the moderation console.

## [1.1.2] - 2026-11-14

### Changed
- Switched `CXVRE/cxvre-platform` to private visibility and updated `.agent/RULES.md`, `.gitignore`, `README.md`, and `CONTRIBUTING.md` for private repository storage.

## [1.1.1] - 2026-11-14

### Changed
- Added plain-language writing standard and replaced stiff corporate phrasing across documentation, legal pages, and UI labels.
- Updated `CONTRIBUTING.md` to clarify that patch (`X.Y.Z`) releases preserve the fix count directly.

## [1.1.0] - 2026-11-14

### Changed
- Updated repository policy (`CONTRIBUTING.md`, `README.md`, `SECURITY.md`) to a fork-only, read-only `main` release line (no external pull requests or direct pushes).
- Removed GitHub Issues forwarding from `/api/feedback`, removed `.github/ISSUE_TEMPLATE/`, removed `GITHUB_ISSUES_TOKEN` from `.env.example`, and removed GitHub Issue links from `/feedback`.
- Routed product suggestions and feature recommendations exclusively to `suggestions@cxvre.com` across `/feedback`, the global footer, and legal/security contact disclosures.
- Added Semantic Versioning (`MAJOR.MINOR.PATCH`) and release cadence documentation in `CONTRIBUTING.md`.

## [1.0.0] - 2026-11-14

### Added
- Zero-account geospatial discovery feed with location proximity search, category filtering, live availability indicators, and paginated SSR-backed directory loading.
- Direct end-to-end encrypted consumer reservation flow and real-time E2EE live messaging between reservees and merchants.
- Industry-adaptive merchant dashboard (`RESTAURANT`, `CAFE`, `GAMING_CAFE`, `SALON`, `CLINIC`, `LAUNDRY`, `HOTEL`, `COWORKING`, and custom categories) with customizable catalogs, media highlights, and multi-branch umbrella portfolio management.
- Dual-tier merchant settings and account management (`/merchant/account` and `/merchant/settings`) supporting passphrase rotation, Recovery Kit export, global session sign-out, store lifecycle states (`ACTIVE`, `PAUSED`, `FOR_SALE`, `PERMANENTLY_CLOSED`), and dual-verified permanent store deletion.
- Merchant Developer API (`/api/v1/merchant/reservations`, `/api/v1/merchant/availability`, `/api/v1/merchant/bookings`, `/api/v1/merchant/catalog`, `/api/v1/merchant/badge`) and integration guides (`/developers`, `/merchant/developers`).
- Public feedback and bug report portal (`/feedback`) with anonymized GitHub Issues forwarding and pre-filled issue templates.
- Granular component fault isolation (`SectionErrorBoundary`) with structured reference error codes (`CXV-*-*`), branded error boundaries, and production service-worker cache warming.
- Internal moderation console with RFC 6238 TOTP 2FA, single-use backup codes, role-based access control, shift attendance logging, structured case queues, and ephemeral internal team communications.

### Security
- Client-side hybrid envelope encryption (`RSA-OAEP-2048` + `AES-256-GCM`), `PBKDF2-SHA256` key wrapping, and pure-TypeScript cryptographic fallback for non-HTTPS local LAN testing.
- Split-key `scrypt` authentication with `HttpOnly`, `SameSite=Lax`, HMAC-SHA256 signed session cookies and SQLite-backed brute-force lockouts.
- Strict Developer API guardrails enforcing scoped keys (`bookings:read`, `availability:write`, `catalog:read`), max 30 requests/minute rate limits, daily UTC quotas, concurrency limits, and optional IP allowlists.
- SSRF protections on merchant domain verification and webhook targets, plus strict YouTube/Vimeo embed allowlisting.

### Compliance
- Zero plain-text consumer PII persistence with transient relay buffers purged upon acknowledgment or TTL expiration.
- Long-form, synchronized policy documentation (`/legal/privacy`, `/legal/terms`, `/legal/cookies`, `/legal/safety`) with top-synced sticky scroll-spy navigation.
- Mandatory clickwrap assertions and Safe Harbor notice-and-takedown workflow (`/legal/takedown`) aligned with the Philippine Data Privacy Act (RA 10173), E-Commerce Act (RA 8792), and Internet Transactions Act (RA 11967).
