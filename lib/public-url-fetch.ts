import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Servera `fetch` adresēm, kas nāk no klienta, darbinieka vai sludinājuma: tikai publiski http(s) hosti,
 * un katru pāradresāciju pārbauda no jauna. IP adreses, iekšējie vārdi un nestandarta porti netiek atvērti.
 */
export class PublicUrlError extends Error {
  constructor(reason: "url_not_public" | "too_many_redirects") {
    super(reason);
    this.name = "PublicUrlError";
  }
}

const INTERNAL_SUFFIX = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)$/;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function isPrivateIpv4(ip: string): boolean {
  const [a = 0, b = 0, c = 0] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

/** IPv6 -> 8 grupas (arī `::ffff:1.2.3.4` pieraksts). */
function ipv6Groups(ip: string): number[] {
  let s = ip.toLowerCase().split("%")[0]!;
  const v4 = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number) as [number, number, number, number];
    s = `${s.slice(0, v4.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = "", tail] = s.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const fill = tail === undefined ? [] : Array<string>(Math.max(0, 8 - h.length - t.length)).fill("0");
  return [...h, ...fill, ...t].map((g) => Number.parseInt(g, 16) || 0);
}

export function isPrivateIpAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPrivateIpv4(ip);
  if (kind !== 6) return true;
  const g = ipv6Groups(ip);
  const embedded = `${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`;
  const zeros = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (zeros(5) && (g[5] === 0xffff || g[5] === 0)) return isPrivateIpv4(embedded);
  if (g[0] === 0x64 && g[1] === 0xff9b) return isPrivateIpv4(embedded);
  // Tikai globālais unicast (2000::/3); fc00::/7, fe80::/10, ff00::/8 u.c. nav publiski.
  return (g[0]! & 0xe000) !== 0x2000;
}

/** Adreses formas pārbaude bez tīkla. `URL` jau pārvērš `127.1`, `0x7f…` un decimālo IP parastā IPv4. */
export function isPublicHttpUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== "80" && u.port !== "443") return false;
  const host = u.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host.includes(".") || host.startsWith("[") || isIP(host)) return false;
  return !INTERNAL_SUFFIX.test(host);
}

type HostLookup = (host: string) => Promise<readonly { address: string }[]>;

const systemLookup: HostLookup = (host) => dnsLookup(host, { all: true });

export type FetchPublicUrlOptions = {
  maxRedirects?: number;
  /** Papildu nosacījums katram solim (piem. tikai atļautie attēlu hosti). */
  allow?: (url: string) => boolean;
  /** Testiem. */
  lookup?: HostLookup;
};

/** DNS pārbaudei nav savas noildzes - tā nedrīkst aizturēt izsaucēju ilgāk par šo (vai par paša `signal`). */
const LOOKUP_TIMEOUT_MS = 3_000;

async function boundedLookup(host: string, lookup: HostLookup, signal?: AbortSignal | null): Promise<readonly { address: string }[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const stop = new Promise<readonly { address: string }[]>((resolve, reject) => {
    // Neatbildējis DNS nav «publisks» - citādi ar lēnu atbildi pārbaudi varētu apiet.
    timer = setTimeout(() => reject(new PublicUrlError("url_not_public")), LOOKUP_TIMEOUT_MS);
    onAbort = () => resolve([]);
    if (signal?.aborted) resolve([]);
    else signal?.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([lookup(host).catch(() => []), stop]);
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  }
}

async function assertPublic(url: string, opts: FetchPublicUrlOptions, signal?: AbortSignal | null): Promise<void> {
  if (!isPublicHttpUrl(url) || (opts.allow && !opts.allow(url))) throw new PublicUrlError("url_not_public");
  // DNS kļūda nav drošības lēmums: tad arī pats `fetch` neizdosies ar parasto tīkla kļūdu.
  const found = await boundedLookup(new URL(url).hostname, opts.lookup ?? systemLookup, signal);
  if (found.some((r) => isPrivateIpAddress(r.address))) throw new PublicUrlError("url_not_public");
}

export async function fetchPublicUrl(url: string, init: RequestInit = {}, opts: FetchPublicUrlOptions = {}): Promise<Response> {
  const max = opts.maxRedirects ?? 5;
  let current = url.trim();
  for (let hop = 0; ; hop += 1) {
    await assertPublic(current, opts, init.signal);
    const res = await fetch(current, { ...init, redirect: "manual" });
    const location = REDIRECT_STATUSES.has(res.status) ? res.headers.get("location")?.trim() : "";
    if (!location) return res;
    void res.body?.cancel().catch(() => undefined);
    if (hop >= max) throw new PublicUrlError("too_many_redirects");
    let next: string;
    try {
      next = new URL(location, current).toString();
    } catch {
      throw new PublicUrlError("url_not_public");
    }
    current = next;
  }
}
