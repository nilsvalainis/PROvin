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

export const JINA_READER_ORIGIN = "https://r.jina.ai";

const HTTP_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type SafeHttpUrlOptions = PublicHttpUrlOptions & {
  allowHost?: (hostname: string) => boolean;
};

/** CR/LF vai backslash (URL parser var tos norīt bez pamanīšanas). */
export function hasUnsafeUrlCharacters(raw: string): boolean {
  return /[\r\n\\]/.test(raw);
}

/** Derīgs publisks http(s) URL kanoniskā formā vai `null`. */
export function canonicalizeSafeHttpUrl(raw: string, options?: SafeHttpUrlOptions): string | null {
  if (hasUnsafeUrlCharacters(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!isPublicHttpUrl(trimmed, options)) return null;
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host === "r.jina.ai") return null;
  if (options?.allowHost && !options.allowHost(u.hostname)) return null;
  return u.toString();
}

export function isJinaReaderProxyUrl(raw: string): boolean {
  try {
    return new URL(raw).origin === JINA_READER_ORIGIN;
  } catch {
    return false;
  }
}

/**
 * Jina Reader: fiksēts `r.jina.ai`, mērķis ceļā pēc `/` (ne URL autoritāte).
 */
export function buildJinaReaderRequestUrl(rawTarget: string, options?: SafeHttpUrlOptions): string | null {
  const canonical = canonicalizeSafeHttpUrl(rawTarget, options);
  if (!canonical) return null;
  const relay = new URL(`${JINA_READER_ORIGIN}/${canonical}`);
  if (relay.origin !== JINA_READER_ORIGIN) return null;
  return relay.toString();
}

export type HttpFetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type JinaReaderFetchInit = {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  maxRedirects?: number;
  fetchImpl?: HttpFetchLike;
};

/** GET uz jau uzbūvētu `r.jina.ai/...` pieprasījumu; pāradresācijas paliek pie tā paša hosta. */
export async function fetchJinaProxyResponse(
  relayUrl: string,
  options: JinaReaderFetchInit = {},
): Promise<Response | null> {
  if (!isJinaReaderProxyUrl(relayUrl)) return null;
  const fetchImpl: HttpFetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const maxRedirects = options.maxRedirects ?? 3;
  let current = relayUrl;
  for (let hop = 0; ; hop += 1) {
    let res: Response;
    try {
      res = await fetchImpl(current, {
        method: "GET",
        redirect: "manual",
        signal: options.signal,
        headers: options.headers,
        cache: "no-store",
      });
    } catch {
      return null;
    }
    if (!HTTP_REDIRECT_STATUSES.has(res.status)) return res;
    void res.body?.cancel().catch(() => undefined);
    if (hop >= maxRedirects) return null;
    const location = res.headers.get("location")?.trim();
    if (!location) return null;
    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      return null;
    }
    if (next.origin !== JINA_READER_ORIGIN) return null;
    current = next.toString();
  }
}

/** GET caur Jina; mērķa URL validācija un fiksēts proxy ceļš. */
export async function fetchJinaReaderResponse(
  rawTarget: string,
  options: SafeHttpUrlOptions & JinaReaderFetchInit,
): Promise<Response | null> {
  const start = buildJinaReaderRequestUrl(rawTarget, options);
  if (!start) return null;
  return fetchJinaProxyResponse(start, options);
}

export type ManualRedirectFetchInit = {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  maxRedirects?: number;
  fetchImpl?: HttpFetchLike;
  cache?: RequestCache;
};

/** `redirect: manual` ar publiska hosta pārbaudi pēc katras pāradresācijas. */
export async function fetchPublicHttpManualRedirects(
  rawUrl: string,
  options: SafeHttpUrlOptions & ManualRedirectFetchInit,
): Promise<Response | null> {
  const maxRedirects = options.maxRedirects ?? 3;
  let current = canonicalizeSafeHttpUrl(rawUrl, options);
  if (!current) return null;
  const fetchImpl: HttpFetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  for (let hop = 0; ; hop += 1) {
    current = canonicalizeSafeHttpUrl(current, options);
    if (!current) return null;
    let res: Response;
    try {
      res = await fetchImpl(current, {
        method: "GET",
        redirect: "manual",
        signal: options.signal,
        headers: options.headers,
        cache: options.cache ?? "no-store",
      });
    } catch {
      return null;
    }
    if (!HTTP_REDIRECT_STATUSES.has(res.status)) return res;
    void res.body?.cancel().catch(() => undefined);
    if (hop >= maxRedirects) return null;
    const location = res.headers.get("location")?.trim();
    if (!location) return null;
    try {
      current = new URL(location, current).toString();
    } catch {
      return null;
    }
  }
}