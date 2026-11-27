import dns from "node:dns/promises";
import net from "node:net";

/**
 * Checks if an IPv4 or IPv6 string belongs to private, loopback, link-local,
 * or cloud metadata IP ranges to strictly prevent SSRF attacks.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  if (!ip) return true;
  const cleanIp = ip.trim().toLowerCase();

  if (cleanIp === "localhost") return true;

  // Check if valid IP
  const ipVersion = net.isIP(cleanIp);
  if (ipVersion === 0) {
    return true; // Not a valid direct IP string -> reject direct usage
  }

  // IPv4 Checks
  if (ipVersion === 4) {
    const parts = cleanIp.split(".").map((p) => parseInt(p, 10));
    if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
      return true;
    }

    const [a, b] = parts;

    // 0.0.0.0/8 (Current network)
    if (a === 0) return true;

    // 127.0.0.0/8 (Loopback)
    if (a === 127) return true;

    // 10.0.0.0/8 (Private class A)
    if (a === 10) return true;

    // 172.16.0.0/12 (Private class B: 172.16.0.0 to 172.31.255.255)
    if (a === 172 && b >= 16 && b <= 31) return true;

    // 192.168.0.0/16 (Private class C)
    if (a === 192 && b === 168) return true;

    // 169.254.0.0/16 (Link Local & AWS/GCP/Azure Cloud Metadata 169.254.169.254)
    if (a === 169 && b === 254) return true;

    // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved)
    if (a >= 224) return true;

    // Broadcast
    if (cleanIp === "255.255.255.255") return true;

    return false;
  }

  // IPv6 Checks
  if (ipVersion === 6) {
    // Loopback ::1
    if (cleanIp === "::1" || cleanIp === "0:0:0:0:0:0:0:1") return true;
    // Unspecified ::
    if (cleanIp === "::" || cleanIp === "0:0:0:0:0:0:0:0") return true;

    // Unique Local Addresses (fc00::/7 -> fc00 to fdff)
    if (cleanIp.startsWith("fc") || cleanIp.startsWith("fd")) return true;

    // Link-Local (fe80::/10 -> fe80 to febf)
    if (
      cleanIp.startsWith("fe8") ||
      cleanIp.startsWith("fe9") ||
      cleanIp.startsWith("fea") ||
      cleanIp.startsWith("feb")
    ) {
      return true;
    }

    // IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:10.0.0.1 etc.)
    if (cleanIp.startsWith("::ffff:")) {
      const v4Part = cleanIp.slice(7);
      return isPrivateOrReservedIp(v4Part);
    }

    return false;
  }

  return true;
}

/**
 * Resolves a hostname's DNS records and verifies none point to private/SSRF IP ranges.
 */
export async function assertSafePublicDomain(domain: string): Promise<string[]> {
  const cleanDomain = domain.trim().toLowerCase();

  if (
    cleanDomain === "localhost" ||
    cleanDomain.endsWith(".local") ||
    cleanDomain.endsWith(".internal") ||
    cleanDomain.endsWith(".lan")
  ) {
    throw new Error(`Domain ${cleanDomain} is an unsafe internal or reserved hostname`);
  }

  // If domain is directly an IP literal
  if (net.isIP(cleanDomain)) {
    if (isPrivateOrReservedIp(cleanDomain)) {
      throw new Error(`Direct IP ${cleanDomain} is reserved or in a private range`);
    }
    return [cleanDomain];
  }

  try {
    const addresses: string[] = [];
    try {
      const v4s = await dns.resolve4(cleanDomain);
      addresses.push(...v4s);
    } catch {
      // No IPv4 records, continue to IPv6
    }

    try {
      const v6s = await dns.resolve6(cleanDomain);
      addresses.push(...v6s);
    } catch {
      // No IPv6 records
    }

    if (addresses.length === 0) {
      throw new Error(`No DNS records found for domain ${cleanDomain}`);
    }

    for (const addr of addresses) {
      if (isPrivateOrReservedIp(addr)) {
        throw new Error(
          `Domain ${cleanDomain} resolved to restricted/private IP address: ${addr}`
        );
      }
    }

    return addresses;
  } catch (err) {
    if (err instanceof Error) {
      throw err;
    }
    throw new Error(`DNS resolution failed for ${cleanDomain}`);
  }
}

/**
 * Generate a deterministic or cryptographically random verification token for a store domain.
 */
export function generateDomainVerificationToken(storeId: string, domain: string): string {
  // Deterministic prefix so merchant can verify even across reconnections
  const raw = `${storeId}:${domain.toLowerCase()}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, "0");
  return `cxvre_${hex}_${storeId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10)}`;
}

/**
 * Verification Method A: Check DNS TXT Record for cxvre-site-verification=[token]
 * Strict 3,000ms timeout
 */
export async function verifyDomainViaDns(
  domain: string,
  expectedToken: string
): Promise<{ verified: boolean; error?: string }> {
  try {
    await assertSafePublicDomain(domain);

    const txtRecords = await Promise.race([
      dns.resolveTxt(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("DNS query timeout (exceeded 3000ms)")), 3000)
      ),
    ]);

    const flattened = txtRecords.flat().map((record) => record.trim());
    const expectedRecord = `cxvre-site-verification=${expectedToken}`;

    const match = flattened.some(
      (rec) => rec === expectedRecord || rec.includes(expectedToken)
    );

    if (match) {
      return { verified: true };
    }

    return {
      verified: false,
      error: `TXT record "cxvre-site-verification=${expectedToken}" not found on ${domain}. Found: ${flattened.slice(0, 3).join(", ") || "none"}`,
    };
  } catch (err) {
    return {
      verified: false,
      error: err instanceof Error ? err.message : "DNS verification failed",
    };
  }
}

/**
 * Verification Method B: Check https://[domain]/.well-known/cxvre-verify.json
 * Strict 3,000ms timeout + 4KB body cap
 */
export async function verifyDomainViaWellKnown(
  domain: string,
  expectedToken: string
): Promise<{ verified: boolean; error?: string }> {
  try {
    await assertSafePublicDomain(domain);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const url = `https://${domain}/.well-known/cxvre-verify.json`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "CXVRE-Domain-Verifier/1.0 (+https://cxvre.com)",
        Accept: "application/json, text/plain",
      },
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return {
        verified: false,
        error: `HTTP ${response.status} returned from ${url}`,
      };
    }

    // Enforce 4KB body cap
    const text = await response.text();
    if (text.length > 4096) {
      return {
        verified: false,
        error: "Verification file exceeded maximum allowable payload size (4KB)",
      };
    }

    try {
      const data = JSON.parse(text) as { token?: string; cxvreVerification?: string };
      if (data.token === expectedToken || data.cxvreVerification === expectedToken) {
        return { verified: true };
      }
    } catch {
      if (text.includes(expectedToken)) {
        return { verified: true };
      }
    }

    return {
      verified: false,
      error: `Verification token mismatch in ${url}`,
    };
  } catch (err) {
    return {
      verified: false,
      error: err instanceof Error ? err.message : "HTTP verification failed",
    };
  }
}

