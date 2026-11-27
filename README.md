# CXVRE (`cxvre.com`)

Open-source local venue discovery and end-to-end encrypted booking platform built with Next.js and native Node.js SQLite.

CXVRE connects visitors with local restaurants, cafes, gaming venues, clinics, salons, hotels, and neighborhood services across the Philippines—without requiring customer accounts, tracking cookies, or storing plain-text customer details on the server.

---

## Core Capabilities

- **Zero-Account Geospatial Discovery:** Location-aware venue discovery with proximity sorting, category presets, 4-state live availability (`AVAILABLE`, `LIMITED`, `BUSY`, `FULL`), and SSR-backed pagination.
- **End-to-End Encrypted Reservations & Live Chat:** Booking payloads and reservation chat messages are encrypted in the browser using Web Crypto (`RSA-OAEP-2048`, `AES-256-GCM`, `HKDF-SHA256`) and purged automatically after completion or expiration.
- **Merchant Console & Printable Standees:** Multi-branch management, customizable service catalogs, highlight photos, Level-H QR counter standees (`book.cxvre.com/<code>`), optional direct QR reservation fees, passphrase rotation, Recovery Kit export, and store lifecycle controls (`ACTIVE`, `PAUSED`, `FOR_SALE`, `PERMANENTLY_CLOSED`).
- **Developer APIs & POS Integration:** Scoped Bearer API keys (`bookings:read`, `availability:write`, `catalog:read`) with rate limiting (up to 30 req/min), daily UTC quotas, IP allowlists, HMAC-SHA256 webhooks, SSE live streams, embeddable badges, and docs at `/developers`.
- **Cookie-Free Anti-Bot Shield:** Background SHA-256 Proof-of-Work, off-screen honeypot fields, dwell-time checks, burst cooldowns, and an accessible math/pattern fallback—using zero cookies and zero third-party trackers.
- **Regulatory Alignment:** Built for the Philippine Data Privacy Act (RA 10173), E-Commerce Act (RA 8792), and Internet Transactions Act (RA 11967), with synchronized legal policies and Safe Harbor takedown workflows.

---

## Technology Stack

- **Framework:** Next.js 14 (App Router, TypeScript strict mode)
- **Database:** Native Node.js SQLite (`node:sqlite` in WAL mode)
- **Cryptography:** Web Crypto API (`RSA-OAEP-2048`, `AES-256-GCM`, `PBKDF2`, `HKDF`) + `node:crypto` (`scrypt`, `HMAC-SHA256`, RFC 6238 TOTP)
- **Styling:** Tailwind CSS + Lucide icons

---

## Local Setup

### Prerequisites

- Node.js 22 LTS (or 20+ LTS with `node:sqlite` support)
- npm

### Installation & Development

```bash
git clone https://github.com/jhonrey-com/cxvre.git
cd cxvre
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Full 6-Stage Verification Matrix

```bash
npm run verify
```

This runs:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run lint` (`next lint`)
3. `npm run test:unit`
4. `npm run test:integration`
5. `npm run test:perf`
6. `npm run build`

---

## Deploying on Railway or Render

CXVRE uses native Node.js 22 SQLite (`node:sqlite`) and stores data at `/app/data/cxvre.db`. The repository includes `Dockerfile`, `render.yaml`, and `railway.json` preconfigured for Node 22 with health checks at `/api/health`.

### Render (Blueprint)
1. Open [Render Blueprint Deploy](https://render.com/deploy?repo=https://github.com/jhonrey-com/cxvre).
2. Set `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, and `ADMIN_ROUTE_HASH` (a random 64-character hex string).
3. `render.yaml` automatically provisions a 1 GB persistent disk at `/app/data` and generates signing secrets.

### Railway
1. Create a new project from GitHub repo `jhonrey-com/cxvre` (Railway auto-detects `railway.json` and `Dockerfile`).
2. Attach a **Volume** mounted at `/app/data`.
3. Set `DATABASE_PATH=/app/data/cxvre.db`, `SESSION_HMAC_SECRET`, `ADMIN_RECOVERY_SECRET`, `ADMIN_MUTATION_SECRET`, `ADMIN_ROUTE_HASH`, and your public domain URL in `NEXT_PUBLIC_SITE_URL` / `NEXT_PUBLIC_APP_URL`.

---

## License, Releases & Contacts

- **License:** [MIT](./LICENSE)
- **Changelog:** See [CHANGELOG.md](./CHANGELOG.md) for version history and SemVer release notes.
- **Contributing:** See [CONTRIBUTING.md](./CONTRIBUTING.md) for local verification steps and release versioning rules.
- **Product Suggestions:** Send feature ideas and feedback via `/feedback` or email `suggestions@cxvre.com`.
- **Security Disclosures:** See [SECURITY.md](./SECURITY.md) or email `security@cxvre.com`.
