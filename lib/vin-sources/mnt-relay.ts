import "server-only";

/**
 * eteenindus.mnt.ee caur PROVIN releju (Hetzner, īsts Chrome zem Xvfb).
 *
 * No Vercel mnt.ee reCAPTCHA v3 nepāriet (CapSolver / 2Captcha žetoni tiek noraidīti, AJAX dod 403).
 * Relejs atver lapu īstā pārlūkā, ļauj lapas paša grecaptcha.execute izpildīties, iesniedz VIN un
 * nolasa detaļu lapu `soidukDetailvaadeAvalik.jsf` (veiksmīgs meklējums ir JSF <redirect>, nevis
 * formas partial update). Env: MNT_RELAY_URL (pilns /mnt/lookup URL) + MNT_RELAY_TOKEN (Bearer).
 */

import { isPlausibleOdometerKm, mileageNotes, parseMntExtract } from "@/lib/vin-sources/estonia-parse";
import { translateTermLv, translateTextLv } from "@/lib/vin-sources/translate-lv";
import { logRouteError } from "@/lib/api-route-errors";
import {
  emptyVinSourceResult,
  type VinSourceFetchResult,
  type VinSourceMileageRow,
} from "@/lib/vin-sources/types";

/** Relejs: 90 s pārlūka budžets + 10 s tīklam. */
export const MNT_RELAY_TIMEOUT_MS = 100_000;
const COUNTRY_LV = "Igaunija";

export type MntRelayStatus = "found" | "not_found" | "captcha_rejected" | "blocked" | "error" | "unknown";

type Pair = { label: string; value: string };
type Table = { headers: string[]; rows: string[][] };

export type MntRelayResponse = {
  ok: boolean;
  vin: string;
  status?: MntRelayStatus;
  error?: string;
  tried?: string[];
  cached?: boolean;
  elapsedMs?: number;
  data: null | {
    found: boolean;
    message?: string;
    summary?: Record<string, unknown>;
    header?: { regMark: string; makeModel: string; vin: string };
    pairs?: Pair[];
    inspections?: Record<string, string>[];
    operations?: { date: string; action: string }[];
    mileage?: { date: string; odometerKm: number }[];
    tables?: Table[];
    page?: { text: string; tables: Table[]; pairs: Pair[] } | null;
    sourceUrl?: string;
  };
};

export function isMntRelayConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.MNT_RELAY_URL?.trim() && env.MNT_RELAY_TOKEN?.trim());
}

function isoFromEt(v: string | undefined): string {
  const raw = (v ?? "").trim();
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(raw);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return "";
}

function inspectionVerdict(raw: string): string {
  return raw.replace(/^(OK|FAIL|WARN)\s*-\s*/i, "").trim();
}

/** Releja JSON → kopīgais VinSourceFetchResult (tas pats formāts, ko dod parseMntExtract). */
export function mntRelayToResult(vin: string, body: MntRelayResponse): VinSourceFetchResult {
  const d = body.data;
  if (!d || !d.found) return emptyVinSourceResult("mnt_ee", vin, "VIN nav Igaunijas transportlīdzekļu reģistrā");

  const page = d.page ?? { text: "", tables: d.tables ?? [], pairs: d.pairs ?? [] };
  const base = parseMntExtract(vin, page, { resultConfirmed: true });

  /** Releja grafiks (d.mileage) + Läbisõit tabula (base.mileage, arī veciem releja kešiem); >2 000 000 km ignorē. */
  const fromRelay: VinSourceMileageRow[] = (d.mileage ?? [])
    .filter((m) => m.date && isPlausibleOdometerKm(Number(m.odometerKm)))
    .map((m) => ({
      date: isoFromEt(m.date) || m.date,
      odometer: String(m.odometerKm),
      country: COUNTRY_LV,
      origin: "Transpordiamet (tehniskā apskate)",
    }));
  const mileage: VinSourceMileageRow[] = [...fromRelay, ...base.mileage]
    .filter((row, i, all) => all.findIndex((r) => r.date === row.date && r.odometer === row.odometer) === i)
    .sort((a, b) => b.date.localeCompare(a.date));

  const timeline: VinSourceFetchResult["timeline"] = [];
  for (const op of d.operations ?? []) {
    const date = isoFromEt(op.date);
    if (date) timeline.push({ date, odometer: "", country: COUNTRY_LV, event: translateTextLv(op.action, "et") });
  }
  for (const insp of d.inspections ?? []) {
    const date = isoFromEt(insp["Tegemise kuupäev"]);
    if (!date) continue;
    const km = mileage.find((m) => m.date === date)?.odometer ?? "";
    const verdict = inspectionVerdict(insp["Ülevaatuse otsus"] ?? "");
    const station = insp["Ülevaatuspunkt"] ?? "";
    timeline.push({
      date,
      odometer: km,
      country: COUNTRY_LV,
      event: `Tehniskā apskate${insp["Liik"] ? ` (${translateTermLv(insp["Liik"], "et")})` : ""}: ${translateTextLv(verdict, "et") || "-"}${station ? `, ${station}` : ""}`,
    });
  }
  timeline.sort((a, b) => b.date.localeCompare(a.date));

  const notes = [...base.notes.filter((n) => !n.startsWith("Odometra pretruna:")), ...mileageNotes(mileage)];
  const dereg = (d.operations ?? []).find((o) => /kustutamine|registrist kustutatud/i.test(o.action));
  if (dereg) notes.push(`Igaunijas reģistrā: ${translateTextLv(dereg.action, "et")} (${dereg.date}).`);
  const failedInsp = (d.inspections ?? []).filter((i) => /^(FAIL|WARN)/i.test(i["Ülevaatuse otsus"] ?? ""));
  if (failedInsp.length) {
    notes.push(`Tehniskās apskates ar trūkumiem: ${failedInsp.map((i) => i["Tegemise kuupäev"]).join(", ")}.`);
  }

  const lastInsp = d.inspections?.[0];
  const lastInspLine = lastInsp
    ? `Pēdējā tehniskā apskate: ${lastInsp["Tegemise kuupäev"] ?? "-"} (${translateTextLv(inspectionVerdict(lastInsp["Ülevaatuse otsus"] ?? ""), "et") || "-"}), derīga līdz ${lastInsp["Kehtib Kuni"] ?? "-"}`
    : "";
  const statusRecords = [base.statusRecords, lastInspLine].filter(Boolean).join("\n");

  const head = d.header;
  const headerLine = head ? [head.regMark, head.makeModel].filter(Boolean).join(" - ") : "";
  const ownersSummary = [
    headerLine && `Igaunijas reģ. nr. / modelis: ${headerLine}`,
    ...(d.pairs ?? [])
      .filter((p) => /registreerimi/i.test(p.label))
      .map((p) => `${translateTermLv(p.label, "et")}: ${translateTextLv(p.value, "et")}`),
  ]
    .filter(Boolean)
    .join("\n");

  return {
    ...base,
    source: "mnt_ee",
    vin,
    found: true,
    message: `Atrasts Igaunijas reģistrā (${mileage.length} nobraukuma ieraksti${body.cached ? ", no releja keša" : ""})`,
    mileage,
    timeline,
    ownersSummary: ownersSummary || base.ownersSummary,
    statusRecords,
    notes: [...new Set(notes)],
    raw: (page.text || base.raw).slice(0, 60_000),
    fetchedAt: new Date().toISOString(),
  };
}

export type MntRelayOutcome =
  | { kind: "result"; result: VinSourceFetchResult }
  | { kind: "unavailable"; reason: string };

/**
 * Releja pagaidu kļūmes operatoram saprotamā latviešu tekstā (02.12: VIN SCAN rādīja angļu
 * «no AJAX response from mnt.ee (timeout)» / «rejected the reCAPTCHA v3 token»). «atver pārlūkā»
 * pārvieto rindu no «kļūdas» uz «saites pārlūkā» (`vinScanNeedsBrowser`): mnt.ee tur aizpilda Tampermonkey.
 */
export function mntRelayFailureText(body: Pick<MntRelayResponse, "status" | "error"> | null): string | null {
  const st = body?.status ?? "";
  const err = String(body?.error ?? "");
  if (st === "captcha_rejected") {
    return "mnt.ee reCAPTCHA šoreiz noraidīja servera pieprasījumu (Google vērtējums Hetzner IP) - atver pārlūkā vai skenē vēlreiz vēlāk";
  }
  if (st === "blocked") return "mnt.ee / Cloudflare bloķēja servera pieprasījumu - atver pārlūkā";
  if (st === "error" && /no AJAX response|timeout|timed out|Timeout \d+ms/i.test(err)) {
    return "mnt.ee neatbildēja laikā (releja pārlūks) - atver pārlūkā vai skenē vēlreiz";
  }
  if (st === "error" && /browser|Target (page|closed)|disconnected|ENOSPC/i.test(err)) {
    return "mnt.ee releja pārlūks avarēja - atver pārlūkā vai skenē vēlreiz";
  }
  return null;
}

function relayReason(status: number, body: MntRelayResponse | null): string {
  if (status === 401 || status === 403) return "mnt.ee relejs noraidīja tokenu";
  if (status === 503) return "mnt.ee relejs ir aizņemts - atver pārlūkā vai skenē vēlreiz";
  if (status === 400) return "Nederīgs VIN vai reģistrācijas numurs (mnt.ee relejs)";
  const friendly = mntRelayFailureText(body);
  if (friendly) return friendly;
  const why = body?.status
    ? `${body.status}${body.error ? `: ${body.error}` : ""}`
    : body?.error
      ? body.error
      : `HTTP ${status}`;
  return `mnt.ee relejs: ${why}`.slice(0, 240);
}

/**
 * Atgriež `result` tikai droši klasificētam atbildes veidam (found / not_found / 400).
 * 401/403/502/503, timeout un nav env - `unavailable` (fetchMnt tad neiedarbina 240 s CapSolver ķēdi).
 */
export async function fetchMntRelay(
  vin: string,
  regMark = "",
  /** noCache: relejs (`relay/provin-mnt`) lasa mnt.ee no jauna, nevis atdod 24 h keša atbildi. */
  opts: { env?: NodeJS.ProcessEnv; timeoutMs?: number; noCache?: boolean } = {},
): Promise<MntRelayOutcome> {
  const env = opts.env ?? process.env;
  const url = env.MNT_RELAY_URL?.trim() ?? "";
  const token = env.MNT_RELAY_TOKEN?.trim() ?? "";
  if (!url || !token) return { kind: "unavailable", reason: "mnt.ee relejs nav konfigurēts" };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? MNT_RELAY_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ vin, regMark: regMark || undefined, ...(opts.noCache ? { nocache: true } : {}) }),
      signal: ctrl.signal,
      cache: "no-store",
    });
    let body: MntRelayResponse | null = null;
    try {
      body = (await res.json()) as MntRelayResponse;
    } catch {
      body = null;
    }
    if (body?.ok && (body.status === "found" || body.status === "not_found")) {
      return { kind: "result", result: mntRelayToResult(vin, body) };
    }
    if (res.status === 400) {
      return { kind: "result", result: emptyVinSourceResult("mnt_ee", vin, relayReason(400, body)) };
    }
    if (!body) return { kind: "unavailable", reason: relayReason(res.status, null) };
    console.warn("[mnt.ee relay]", relayReason(res.status, body), body.tried);
    return { kind: "unavailable", reason: relayReason(res.status, body) };
  } catch (e) {
    logRouteError("vin-sources/mnt-relay", e);

    const aborted = e instanceof Error && e.name === "AbortError";
    return {
      kind: "unavailable",
      reason: aborted ? "mnt.ee relejs noildza - atver pārlūkā vai skenē vēlreiz" : "Neizdevās sasniegt mnt.ee releju",
    };
  } finally {
    clearTimeout(timer);
  }
}
