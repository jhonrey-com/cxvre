# Contributing & Release Notes

`jhonrey-com/cxvre` is the open-source repository for the CXVRE (`cxvre.com`) platform.

## Local Verification Matrix

Run all checks locally before opening a pull request or tagging a release:

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:integration
npm run test:perf
npm run build
```

Or run the unified verification script:

```bash
npm run verify
```

## Versioning & Release Cadence

CXVRE follows **Semantic Versioning (`MAJOR.MINOR.PATCH` / `X.Y.Z`)** tracked in `package.json` and documented in `CHANGELOG.md`:

- **Major (`(X+1).0.0`)**: Breaking architectural changes, protocol revisions, or major platform milestones. Resets both `MINOR` and `PATCH` to `0`.
- **Minor (`X.(Y+1).0`)**: Backward-compatible feature additions, new UI modules, or non-breaking capability additions. Resets `PATCH` to `0`.
- **Patch (`X.Y.(Z+1)`)**: Bug fixes, copy refinements, UI polish, and small adjustments. Published directly as `X.Y.Z` so the release history preserves the exact fix count.

All changes must update `package.json` and `CHANGELOG.md` before tagging.

## Contact Channels

- **Product Suggestions:** `suggestions@cxvre.com` or `/feedback`
- **Security Disclosures:** `security@cxvre.com` (see [SECURITY.md](./SECURITY.md))
