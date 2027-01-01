/**
 * Google (precīzs VIN) avots: tīra loģika bez tīkla (filtrs, tīrīšana, releja atbildes tulkošana rindā).
 * Relejs (relay/provin-google-vin) meklē `"VIN"` caur Serper ar stingru uzskaiti (2400 vienreizēji, 60 dienā).
 * Rezultāti ir NEUZTICAMS ārējs teksts: virsraksts/fragments tiek tikai tīrīti un rādīti kā teksts, saites tikai http/https.
 * Tos nedrīkst likt AI kontekstā vai PDF (pagaidām).
 */
import type { VinScanParse, VinScanWebHit } from "@/lib/vin-scan/types";

export const GOOGLE_VIN_SOURCE_ID = "google_vin" as const;
/** Tikai attēlošanai tekstā; īstais griests ir releja `guard.py` (TOTAL_CAP). */
export const GOOGLE_VIN_DISPLAY_CAP = 2400;
export const GOOGLE_VIN_DISPLAY_DAY_CAP = 60;
export const GOOGLE_VIN_MAX_HITS = 10;

export const GOOGLE_VIN_LIMIT_SUMMARY = `Google meklējumu limits iztērēts (${GOOGLE_VIN_DISPLAY_CAP})`;
export const GOOGLE_VIN_DAY_LIMIT_SUMMARY = `Google dienas limits sasniegts (${GOOGLE_VIN_DISPLAY_DAY_CAP}), mēģini rīt`;
export const GOOGLE_VIN_NONE_SUMMARY = "nav datu";
export const GOOGLE_VIN_FAILED_SUMMARY = "neizdevās";
export const GOOGLE_VIN_NOT_CONFIGURED_SUMMARY = "Google meklēšana nav pieslēgta";

/**
 * Vēstures pārdevēju un VIN dekodētāju lapas: VIN tajās ir tikai reklāmas/meklēšanas formā, satura par konkrēto auto nav.
 * Viens saraksts; domēns atbilst, ja tas ir šis vai tā apakšdomēns. `autodna.` tiek pārbaudīts atsevišķi (daudz TLD).
 */
export const GOOGLE_VIN_BLOCKED_DOMAINS: readonly string[] = [
  "autoistorija.lt",
  "autoistorija.lv",
  "vininfo.ee",
  "vininfo.lv",
  "vininfo.lt",
  "carvertical.com",
  "carvertical.lv",
  "carvertical.lt",
  "carvertical.ee",
  "vindecoderz.com",
  "vincheck.info",
  "vinfreecheck.com",
  "vehiclehistory.com",
  "carfax.com",
  "autocheck.com",
  "epicvin.com",
  "bumper.com",
  "faxvin.com",
  "vinaudit.com",
  "vinlookup.io",
  "vinpit.com",
  "vininspect.com",
  "vin-info.com",
  "cebia.cz",
  "cebia.sk",
  "cebia.pl",
  "cebia.com",
  "motointegrator.com",
];
const BLOCKED_LABEL_PREFIXES = ["autodna."];

export function googleVinDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isGoogleVinBlockedDomain(domain: string): boolean {
  const d = domain.toLowerCase();
  if (!d) return false;
  if (BLOCKED_LABEL_PREFIXES.some((p) => d.startsWith(p) || d.includes(`.${p}`))) return true;
  return GOOGLE_VIN_BLOCKED_DOMAINS.some((b) => d === b || d.endsWith(`.${b}`));
}

/** Tikai http/https saite; citādi "" (javascript:, data:, tukšs). Atgriež normalizētu URL. */
export function safeHttpUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const t = raw.trim();
  if (!t || t.length > 2000) return "";
  try {
    const u = new URL(t);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/** Vadības rakstzīmes laukā, garuma ierobežojums. Netiek interpretēts kā HTML (React to escapo). */
export function cleanWebText(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const t = raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function vinLiteral(vin: string, ...parts: unknown[]): boolean {
  const hay = parts.map((p) => (typeof p === "string" ? p : "")).join(" ").replace(/[\s-]/g, "").toUpperCase();
  return hay.includes(vin.toUpperCase());
}

/** Releja `results` -> drošs saraksts: VIN burtiski, bez bloķētajiem domēniem, tikai http/https, bez dublikātiem. */
export function filterGoogleVinHits(vin: string, results: unknown): VinScanWebHit[] {
  if (!Array.isArray(results)) return [];
  const out: VinScanWebHit[] = [];
  const seen = new Set<string>();
  for (const item of results) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const url = safeHttpUrl(o.link);
    if (!url) continue;
    const domain = googleVinDomain(url);
    if (!domain || isGoogleVinBlockedDomain(domain)) continue;
    if (!vinLiteral(vin, o.title, o.link, o.snippet)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    const date = cleanWebText(o.date, 40);
    out.push({
      title: cleanWebText(o.title, 200) || domain,
      domain,
      url,
      snippet: cleanWebText(o.snippet, 400),
      ...(date ? { date } : {}),
    });
    if (out.length >= GOOGLE_VIN_MAX_HITS) break;
  }
  return out;
}

function plural(n: number): string {
  return n === 1 ? "1 rezultāts" : `${n} rezultāti`;
}

/** Releja JSON (vai null, ja relejs neatbildēja) -> VIN SCAN rindas saturs. */
export function googleVinParseFromRelay(vin: string, body: unknown): VinScanParse {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b) return { status: "unknown", summary: GOOGLE_VIN_FAILED_SUMMARY };
  if (b.ok === true) {
    const hits = filterGoogleVinHits(vin, b.results);
    if (hits.length === 0) return { status: "none", summary: GOOGLE_VIN_NONE_SUMMARY };
    return { status: "found", summary: plural(hits.length), webHits: hits };
  }
  if (b.reason === "limits") {
    return {
      status: "blocked",
      summary: b.limit === "day" ? GOOGLE_VIN_DAY_LIMIT_SUMMARY : GOOGLE_VIN_LIMIT_SUMMARY,
    };
  }
  if (b.reason === "vin") return { status: "needs_input", summary: "vajag VIN" };
  return { status: "unknown", summary: GOOGLE_VIN_FAILED_SUMMARY };
}

export type GoogleVinRelayConfig = { baseUrl: string; token: string };

/**
 * Releja adrese un token. Priekšroka `GOOGLE_VIN_RELAY_URL/TOKEN`; citādi tas pats relejs un token, ko jau lieto
 * `provin-listings` (`IRISS_LISTINGS_RELAY_URL` -> `.../google-vin`), tāpēc Vercel env nav jāpievieno.
 */
export function readGoogleVinRelayConfig(env: Record<string, string | undefined> = process.env): GoogleVinRelayConfig | null {
  const own = (env.GOOGLE_VIN_RELAY_URL ?? "").trim().replace(/\/+$/, "");
  const ownToken = (env.GOOGLE_VIN_RELAY_TOKEN ?? "").trim();
  if (own && ownToken) return { baseUrl: own, token: ownToken };
  const listings = (env.IRISS_LISTINGS_RELAY_URL ?? "").trim();
  const token = (env.IRISS_LISTINGS_RELAY_TOKEN ?? "").trim();
  if (!listings || !token) return null;
  try {
    const u = new URL(listings);
    if (u.protocol !== "https:") return null;
    return { baseUrl: `${u.origin}/google-vin`, token };
  } catch {
    return null;
  }
}

export type GoogleVinStatus = { used: number; cap: number; today: number; dayCap: number };

export function parseGoogleVinStatus(body: unknown): GoogleVinStatus | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const used = num(b.used);
  const cap = num(b.cap);
  if (used == null || cap == null) return null;
  return { used, cap, today: num(b.today) ?? 0, dayCap: num(b.day_cap) ?? GOOGLE_VIN_DISPLAY_DAY_CAP };
}

/** «Google: 22 no 2400» */
export function googleVinCounterLabel(s: Pick<GoogleVinStatus, "used" | "cap">): string {
  return `Google: ${s.used} no ${s.cap}`;
}

/** Klienta puses atkārtota tīrīšana (saglabātais kešs / atbilde): der tikai tie ieraksti, kam ir http/https saite. */
export function sanitizeWebHits(raw: unknown): VinScanWebHit[] {
  if (!Array.isArray(raw)) return [];
  const out: VinScanWebHit[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const url = safeHttpUrl(o.url);
    if (!url) continue;
    const domain = cleanWebText(o.domain, 120) || googleVinDomain(url);
    const date = cleanWebText(o.date, 40);
    out.push({
      title: cleanWebText(o.title, 200) || domain,
      domain,
      url,
      snippet: cleanWebText(o.snippet, 400),
      ...(date ? { date } : {}),
    });
    if (out.length >= GOOGLE_VIN_MAX_HITS) break;
  }
  return out;
}
