/**
 * LTAB / OCTA izziņa — „Transportlīdzekļa zaudējumu dati”.
 * Deterministisks teksta slāņa parseris: galvene, apdrošināšanas periods, CSNg tabula.
 */

import type { LtabIncidentRow } from "@/lib/admin-source-blocks";
import { formatLvDayCount } from "@/lib/lv-day-plural";
import { formatAutoRecordsDateForOutput } from "@/lib/auto-records-paste-parse";

export const LTAB_CERTIFICATE_TITLE = "Transportlīdzekļa zaudējumu dati";
export const LTAB_CERTIFICATE_SECTION_LABEL = "LTAB izziņa";
export const LTAB_CERTIFICATE_FOOTER_DEFAULT =
  "Izziņa ir sagatavota automātiski no OCTA informācijas sistēmas.";
export const LTAB_DEFAULT_COUNTRY = "Latvija";

/** Klienta PDF: īss teksts, kad izziņā negadījumu nav (04.12 makets, variants A). */
export const LTAB_PDF_NO_CLAIMS_LV = "Negadījumi nav reģistrēti";
/** Klienta PDF kājene zem izziņas bloka. */
export const LTAB_PDF_SOURCE_NOTE_LV = "Avots: LTAB, OCTA informācijas sistēma. Izziņa sagatavota automātiski.";
/** Lomu skaidrojumi (rāda tikai tās lomas, kas ir tabulā). */
export const LTAB_PDF_ROLE_NOTE_VICTIM_LV = "šī auto vadītājs nebija vainīgs.";
export const LTAB_PDF_ROLE_NOTE_GUILTY_LV = "vainīgs bija šī auto vadītājs; šī auto bojājumu apjoms nav zināms.";
export const LTAB_PDF_ROLE_VICTIM_LV = "Cietušais";
export const LTAB_PDF_ROLE_GUILTY_LV = "Vainīgais";
export const LTAB_PDF_WRITE_OFF_LV = "Vienā no gadījumiem transportlīdzeklis atzīts par norakstāmu.";

export type LtabCertificateClaim = {
  date: string;
  time: string;
  status: string;
  /** Summa kā izziņā (ar centiem), bez valūtas zīmes. */
  amount: string;
};

export type LtabCertificate = {
  issuedAt: string;
  vehicleLine: string;
  makeModel: string;
  year: string;
  plate: string;
  accidentCount: string;
  insuredFrom: string;
  insuredTo: string;
  insuredDays: string;
  claims: LtabCertificateClaim[];
  footerNote: string;
};

export function emptyLtabCertificate(): LtabCertificate {
  return {
    issuedAt: "",
    vehicleLine: "",
    makeModel: "",
    year: "",
    plate: "",
    accidentCount: "",
    insuredFrom: "",
    insuredTo: "",
    insuredDays: "",
    claims: [],
    footerNote: "",
  };
}

export function emptyLtabCertificateClaim(): LtabCertificateClaim {
  return { date: "", time: "", status: "", amount: "" };
}

/** OCTA izziņas statusi tabulā „Zaudējumu dati”. */
export const LTAB_CLAIM_STATUSES = ["Cietušais", "Atbildīgs", "Norakstāms"] as const;

const LTAB_CLAIM_STATUS_ALT = LTAB_CLAIM_STATUSES.join("|");

/**
 * pdf-parse / `normalizePdfExtractedText` salīmē ciparus (`2021 07:40` → `202107:40`,
 * `Cietušais2778.22`, `2778.2220.10.2020`). Atjauno robežas pirms CSNg parsēšanas.
 */
export function unglueLtabOctaText(raw: string): string {
  return raw
    .replace(/(\d{1,2}\.\d{1,2}\.\d{4})(\d{1,2}:\d{2}(?::\d{2})?)/g, "$1 $2")
    .replace(/(\d+[.,]\d{2})(?=\d{1,2}\.\d{1,2}\.\d{4})/g, "$1 ")
    .replace(new RegExp(`(${LTAB_CLAIM_STATUS_ALT})(?=\\d)`, "gi"), "$1 ");
}

/** Summa → centi; tukšs / nederīgs → null. */
export function ltabCertificateAmountToCents(raw: string): number | null {
  const t = raw.replace(/EUR|€/gi, "").trim();
  if (!t) return null;
  const m = t.match(/^([\d\s\u00a0\u202f']+)(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const whole = Number.parseInt(m[1]!.replace(/[^\d]/g, ""), 10);
  if (Number.isNaN(whole)) return null;
  const cents = m[2] ? Number.parseInt(m[2].padEnd(2, "0").slice(0, 2), 10) : 0;
  if (Number.isNaN(cents)) return null;
  return whole * 100 + cents;
}

export function sumLtabCertificateAmountCents(claims: LtabCertificateClaim[]): number {
  let sum = 0;
  for (const c of claims) {
    const n = ltabCertificateAmountToCents(c.amount);
    if (n != null) sum += n;
  }
  return sum;
}

export function formatLtabCentsAsEur(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${grouped},${frac} €`;
}

export function formatLtabClaimWhen(c: Pick<LtabCertificateClaim, "date" | "time">): string {
  return [c.date.trim(), c.time.trim()].filter(Boolean).join(" ");
}

export function ltabCertificateClaimHasData(c: LtabCertificateClaim): boolean {
  return Boolean(c.date.trim() || c.time.trim() || c.status.trim() || c.amount.trim());
}

export function ltabCertificateHasContent(c: LtabCertificate | null | undefined): boolean {
  if (!c) return false;
  return Boolean(
    c.issuedAt.trim() ||
      c.vehicleLine.trim() ||
      c.makeModel.trim() ||
      c.plate.trim() ||
      c.accidentCount.trim() ||
      c.insuredFrom.trim() ||
      c.claims.some(ltabCertificateClaimHasData),
  );
}

export type LtabClaimRole = "victim" | "guilty" | "writeOff" | "other";

/** OCTA statuss → loma klienta PDF («Atbildīgs» = šī auto vadītājs vainīgs). */
export function ltabClaimRole(status: string): LtabClaimRole {
  const t = status.trim().toLocaleLowerCase("lv");
  if (t === "cietušais") return "victim";
  if (t === "atbildīgs" || t === "vainīgais") return "guilty";
  if (t === "norakstāms") return "writeOff";
  return "other";
}

function parseLtabDate(raw: string): { y: number; m: number; d: number } | null {
  const m = raw.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 1900)) return null;
  return { y, m: mo, d };
}

export type LtabInsuredPeriod = { since: string; years: number; months: number; days: number };

/**
 * Apdrošināšanas periods LĪDZ IZZIŅAS DATUMAM (nevis līdz nākotnes polises beigām).
 * Ja polise beigusies pirms izziņas datuma, skaita līdz polises beigām. Bez derīga perioda - null.
 */
export function ltabCertificateInsuredPeriod(c: LtabCertificate): LtabInsuredPeriod | null {
  const from = parseLtabDate(c.insuredFrom);
  if (!from) return null;
  let end = parseLtabDate(c.issuedAt) ?? parseLtabDate(c.insuredTo);
  const policyEnd = parseLtabDate(c.insuredTo);
  const key = (x: { y: number; m: number; d: number }) => x.y * 10000 + x.m * 100 + x.d;
  if (end && policyEnd && key(policyEnd) < key(end)) end = policyEnd;
  if (!end || key(end) < key(from)) return null;
  let months = (end.y - from.y) * 12 + (end.m - from.m);
  if (end.d < from.d) months -= 1;
  if (months < 0) months = 0;
  const days = Math.round(
    (Date.UTC(end.y, end.m - 1, end.d) - Date.UTC(from.y, from.m - 1, from.d)) / 86_400_000,
  );
  return { since: c.insuredFrom.trim().split(/\s+/)[0]!, years: Math.floor(months / 12), months: months % 12, days };
}

/** «4 g. 4 mēn.», «7 mēn.», «12 d.» (LV; citas valodas tulko lv-terms šabloni). */
export function formatLtabInsuredDuration(p: LtabInsuredPeriod): string {
  if (p.years === 0 && p.months === 0) return `${p.days} d.`;
  return [p.years ? `${p.years} g.` : "", p.months ? `${p.months} mēn.` : ""].filter(Boolean).join(" ");
}

/** Klienta PDF / admin: neitrāls statuss, kad LTAB izziņā negadījumu nav. */
export const LTAB_NO_CLAIMS_STATUS_LV = "LTAB datubāzē negadījumi nav reģistrēti";
/** Klienta PDF: LTAB meklē tikai pēc LV numurzīmes - ārzemju / noņemtam auto pārbaude nav iespējama. */
export const LTAB_NOT_POSSIBLE_NO_LV_PLATE_LV = "LTAB pārbaude nav iespējama - nav Latvijas numura";

/** Izziņa ir nolasīta un tajā nav neviena negadījuma ("Negadījumu skaits: 0", nav CSNg rindu). */
export function ltabCertificateIsNoClaims(c: LtabCertificate | null | undefined): boolean {
  if (!c || !ltabCertificateHasContent(c)) return false;
  if (c.claims.some(ltabCertificateClaimHasData)) return false;
  const n = Number.parseInt(c.accidentCount.trim(), 10);
  return Number.isFinite(n) && n === 0;
}

/** `2026-11-25T09:29:16Z` -> `25.11.2026 11:29:16` (Rīgas laiks, kā LTAB izziņā). */
export function formatLtabIssuedAtFromIso(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Riga",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/**
 * Rezerves izziņa, ja LTAB lapa rādīja "nav reģistrēts neviens negadījums", bet PDF neizdevās nolasīt:
 * tikai tas, ko LTAB tiešām apstiprināja (numurs, laiks, 0 negadījumu) - bez izdomātiem auto datiem.
 */
export function buildLtabNoClaimsCertificate(plate: string, checkedAtIso: string): LtabCertificate {
  const p = plate.trim().toUpperCase();
  return {
    ...emptyLtabCertificate(),
    issuedAt: formatLtabIssuedAtFromIso(checkedAtIso),
    plate: p,
    vehicleLine: p ? `Valsts numura zīme ${p}.` : "",
    accidentCount: "0",
  };
}

export function looksLikeLtabCertificate(text: string): boolean {
  const t = text.slice(0, 20_000);
  if (/Transportlīdzekļa\s+zaudējumu\s+dati/i.test(t)) return true;
  if (/Izziņa\s+ir\s+sagatavota\s+automātiski\s+no\s+OCTA/i.test(t)) return true;
  if (/Negadījumu\s+skaits\s*:/i.test(t) && /Zaudējumu\s+dati/i.test(t)) return true;
  return false;
}

/** Summa ar centiem: „2778.22” → „2 778,22 €”. */
export function formatLtabCertificateAmountEur(raw: string): string {
  const t = raw.replace(/EUR|€/gi, "").trim();
  if (!t) return "";
  const m = t.match(/^([\d\s\u00a0\u202f]+)[.,](\d{1,2})$/);
  if (m) {
    const whole = Number.parseInt(m[1]!.replace(/[^\d]/g, ""), 10);
    if (Number.isNaN(whole)) return `${t} €`;
    const cents = m[2]!.padEnd(2, "0").slice(0, 2);
    const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return `${grouped},${cents} €`;
  }
  const digits = t.replace(/[^\d]/g, "");
  if (!digits) return t;
  const n = Number.parseInt(digits, 10);
  if (Number.isNaN(n)) return t;
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} €`;
}

export function ltabCertificateToIncidentRows(c: LtabCertificate): LtabIncidentRow[] {
  return c.claims.filter(ltabCertificateClaimHasData).map((row) => ({
    csngDate: formatAutoRecordsDateForOutput(row.date) || row.date.trim(),
    lossAmount: formatLtabCertificateAmountEur(row.amount) || row.amount.trim(),
    incidentNo: LTAB_DEFAULT_COUNTRY,
  }));
}

export function ltabCertificateToPlainText(c: LtabCertificate): string {
  if (!ltabCertificateHasContent(c)) return "";
  const lines: string[] = [];
  const title = c.issuedAt.trim()
    ? `${LTAB_CERTIFICATE_TITLE} uz ${c.issuedAt.trim()}`
    : LTAB_CERTIFICATE_TITLE;
  lines.push(title);
  if (c.vehicleLine.trim()) lines.push(c.vehicleLine.trim());
  else {
    const bits = [
      c.makeModel.trim() ? `Transportlīdzeklis ${c.makeModel.trim()}` : "",
      c.year.trim() ? `izlaiduma gads ${c.year.trim()}` : "",
      c.plate.trim() ? `Valsts numura zīme ${c.plate.trim()}` : "",
    ].filter(Boolean);
    if (bits.length) lines.push(bits.join(". ").replace(/^Transportlīdzeklis /, "Transportlīdzeklis ") + ".");
  }
  if (c.accidentCount.trim()) lines.push(`Negadījumu skaits: ${c.accidentCount.trim()}`);
  if (c.insuredFrom.trim() || c.insuredTo.trim() || c.insuredDays.trim()) {
    const from = c.insuredFrom.trim() || "-";
    const to = c.insuredTo.trim() || "-";
    const days = c.insuredDays.trim();
    const daysN = Number(days);
    const daysPhrase = Number.isFinite(daysN) ? formatLvDayCount(daysN) : `${days} dienas`;
    lines.push(days ? `Laikā no ${from} līdz ${to} apdrošināts ${daysPhrase}.` : `Laikā no ${from} līdz ${to}.`);
  }
  if (c.claims.some(ltabCertificateClaimHasData)) {
    lines.push("Zaudējumu dati:");
    for (const row of c.claims.filter(ltabCertificateClaimHasData)) {
      lines.push(
        [row.date, row.time, row.status, formatLtabCertificateAmountEur(row.amount) || row.amount]
          .filter(Boolean)
          .join(" · "),
      );
    }
  }
  if (c.footerNote.trim()) lines.push(c.footerNote.trim());
  return lines.join("\n");
}

function normalizePdfText(raw: string): string {
  return raw
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Summa izziņā: `2516.91`, `2 516.91`. */
const LTAB_CLAIM_AMOUNT_SRC = "\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+[.,]\\d{2}|\\d+[.,]\\d{2}";

/**
 * Statuss bez summas (`Atbildīgs`) - nākamā ieraksta datums `01.11.2023` izskatās pēc summas `01.11`.
 * Bez `(?!\.\d{4})` tas tiek apēsts kā summa un vesela CSNg rinda pazūd no izziņas.
 */
const CLAIM_RE = new RegExp(
  `(\\d{1,2}\\.\\d{1,2}\\.\\d{4})\\s+(\\d{1,2}:\\d{2})\\s+(${LTAB_CLAIM_STATUS_ALT})(?:\\s+(${LTAB_CLAIM_AMOUNT_SRC})(?!\\.\\d{4}))?`,
  "gi",
);

function canonicalLtabClaimStatus(raw: string): string {
  const t = raw.trim();
  const hit = LTAB_CLAIM_STATUSES.find((s) => s.toLowerCase() === t.toLowerCase());
  return hit ?? t;
}

export function extractLtabCertificate(rawText: string): LtabCertificate | null {
  const text = unglueLtabOctaText(normalizePdfText(rawText));
  if (!text || !looksLikeLtabCertificate(text)) return null;

  const cert = emptyLtabCertificate();

  const issued = text.match(
    /Transportlīdzekļa\s+zaudējumu\s+dati\s+uz\s+(\d{1,2}\.\d{1,2}\.\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?)/i,
  );
  if (issued?.[1] && issued[2]) cert.issuedAt = `${issued[1].trim()} ${issued[2].trim()}`;

  const vehicle = text.match(
    /Transportlīdzeklis\s+([^.\n]+?),\s+izlaiduma\s+gads\s+(\d{4})\.\s+Valsts\s+numura\s+z[īi]me\s+([A-Z0-9]+)/i,
  );
  if (vehicle) {
    cert.makeModel = (vehicle[1] ?? "").replace(/\s+/g, " ").trim();
    cert.year = (vehicle[2] ?? "").trim();
    cert.plate = (vehicle[3] ?? "").trim().toUpperCase();
    cert.vehicleLine =
      `Transportlīdzeklis ${cert.makeModel}, izlaiduma gads ${cert.year}. Valsts numura zīme ${cert.plate}.`;
  } else {
    const loose = text.match(/Transportlīdzeklis\s+([^\n]+)/i);
    // Tabulas galviņa «...ja transportlīdzeklis cietis vai norakstāms» nav transportlīdzekļa dati.
    const looseVal = loose?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    if (looseVal && !/^cietis\s+vai\s+norakst/i.test(looseVal)) cert.vehicleLine = `Transportlīdzeklis ${looseVal}`;
  }

  const count = text.match(/Negadījumu\s+skaits\s*:\s*(\d+)/i);
  if (count?.[1]) cert.accidentCount = count[1];

  const period = text.match(
    /Laikā\s+no\s+(\d{1,2}\.\d{1,2}\.\d{4})\s+līdz\s+(\d{1,2}\.\d{1,2}\.\d{4})\s+apdrošināts\s+(\d+)\s+dienas/i,
  );
  if (period) {
    cert.insuredFrom = formatAutoRecordsDateForOutput(period[1] ?? "") || (period[1] ?? "").trim();
    cert.insuredTo = formatAutoRecordsDateForOutput(period[2] ?? "") || (period[2] ?? "").trim();
    cert.insuredDays = (period[3] ?? "").trim();
  }

  const tableSlice = text.split(/Zaudējumu\s+dati\s*:/i)[1] ?? text;
  const tableHead = tableSlice.split(/Izziņa\s+ir\s+sagatavota/i)[0] ?? tableSlice;
  CLAIM_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = CLAIM_RE.exec(tableHead)) !== null) {
    const date = formatAutoRecordsDateForOutput(m[1] ?? "") || (m[1] ?? "").trim();
    const time = (m[2] ?? "").trim();
    const status = canonicalLtabClaimStatus(m[3] ?? "");
    const amount = (m[4] ?? "").replace(",", ".").trim();
    const key = `${date}|${time}|${amount}`;
    if (!date || seen.has(key)) continue;
    seen.add(key);
    cert.claims.push({ date, time, status, amount });
  }

  if (/Izziņa\s+ir\s+sagatavota\s+automātiski\s+no\s+OCTA/i.test(text)) {
    cert.footerNote = LTAB_CERTIFICATE_FOOTER_DEFAULT;
  }

  return ltabCertificateHasContent(cert) ? cert : null;
}

export function parseLtabCertificateRaw(raw: unknown): LtabCertificate | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const clip = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const claimsIn = Array.isArray(o.claims) ? o.claims : [];
  const claims: LtabCertificateClaim[] = claimsIn.map((row) => {
    if (!row || typeof row !== "object") return emptyLtabCertificateClaim();
    const x = row as Record<string, unknown>;
    return {
      date: clip(x.date, 40),
      time: clip(x.time, 16),
      status: clip(x.status, 80),
      amount: clip(x.amount, 40),
    };
  });
  const cert: LtabCertificate = {
    issuedAt: clip(o.issuedAt, 40),
    vehicleLine: clip(o.vehicleLine, 400),
    makeModel: clip(o.makeModel, 120),
    year: clip(o.year, 8),
    plate: clip(o.plate, 16),
    accidentCount: clip(o.accidentCount, 8),
    insuredFrom: clip(o.insuredFrom, 20),
    insuredTo: clip(o.insuredTo, 20),
    insuredDays: clip(o.insuredDays, 12),
    claims,
    footerNote: clip(o.footerNote, 240),
  };
  return ltabCertificateHasContent(cert) ? cert : undefined;
}
