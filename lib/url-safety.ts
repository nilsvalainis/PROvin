/**
 * Kopīga http(s) URL hostname drošība (SSRF): IP literāļi, localhost, privātie diapazoni.
 * Tas pats modelis kā PR #1634 (lib/url-safety.ts).
 */

export function parseIpv4Octets(host: string): [number, number, number, number] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const parts = host.split(".").map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return null;
  return parts as [number, number, number, number];
}

function stripIpv6Brackets(hostname: string): string {
  const h = hostname.trim().toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) return h.slice(1, -1);
  return h;
}

function isBlockedIpv6Literal(hostname: string): boolean {
  const h = stripIpv6Brackets(hostname);
  if (!h.includes(":")) return false;
  if (h === "::1" || h === "0:0:0:0:0:0:0:1") return true;
  if (h.startsWith("fe80:")) return true;
  const head = h.split(":").find((p) => p.length > 0) ?? "";
  if (/^f[c-d]/i.test(head)) return true;
  const mappedDotted = h.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mappedDotted && parseIpv4Octets(mappedDotted[1]!)) return true;
  if (h.includes("::ffff:")) return true;
  return true;
}

/** Noraida IP literāļus, localhost, hostus bez punkta un .local/.internal. */
export function isBlockedUrlHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") || host.endsWith(".internal")) return true;

  const bare = stripIpv6Brackets(host);
  const v4 = parseIpv4Octets(bare);
  if (v4) return true;

  if (bare.includes(":") || host.startsWith("[")) return isBlockedIpv6Literal(host);

  if (!host.includes(".")) return true;

  return false;
}

export type PublicHttpUrlOptions = {
  httpsOnly?: boolean;
};

/** Derīgs publisks http(s) URL bez IP un lokāliem hostiem. */
export function isPublicHttpUrl(raw: string, options?: PublicHttpUrlOptions): boolean {
  const t = raw.trim();
  if (!t) return false;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return false;
  }
  if (options?.httpsOnly) {
    if (u.protocol !== "https:") return false;
  } else if (u.protocol !== "http:" && u.protocol !== "https:") {
    return false;
  }
  if (u.username || u.password) return false;
  return !isBlockedUrlHostname(u.hostname);
}

export const MAX_SCRAPE_LISTING_URL_LEN = 2048;