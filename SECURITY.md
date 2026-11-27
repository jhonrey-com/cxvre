# Security Policy

## Architecture & Data Guarantees

CXVRE (`cxvre.com`) is designed around zero-account consumer discovery and client-side end-to-end encryption:

- **Hybrid Envelope Encryption:** Consumer reservations are encrypted in the browser using ephemeral `AES-256-GCM` keys wrapped with the venue's `RSA-OAEP-2048` public key.
- **Split-Key Authentication:** Merchant passphrases never leave the browser; only a derived `authKey` is verified server-side with `scrypt` and constant-time comparison.
- **Transient Relay Storage:** Encrypted reservation payloads are automatically purged upon merchant acknowledgment or expiration.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `1.1.x` | Yes       |
| `1.0.x` | Security fixes only |

## Reporting a Vulnerability

**Do not open public issues or pull requests for security vulnerabilities.**

Please report suspected vulnerabilities privately to **security@cxvre.com** with:

- A clear description of the affected endpoint, component, or cryptographic flow.
- Steps to reproduce or a minimal proof of concept.
- Potential impact assessment.

We acknowledge reports promptly and coordinate disclosure once a verified fix is released. For non-security product suggestions or feature recommendations, please email **suggestions@cxvre.com** instead.
