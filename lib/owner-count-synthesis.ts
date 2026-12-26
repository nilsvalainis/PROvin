/**
 * Īpašnieku skaits no visiem avotiem — reconcilē pa valstīm, neskaita AutoDNA+CarVertical kopā.
 */

import { carinfoBlockMarketCountry } from "@/lib/vin-sources/carinfo-market";
import {
  SOURCE_BLOCK_LABELS,
  adminSourceBlockLabel,
  type CitiAvotiBlockState,
  type ClientManualVendorBlockPdf,
  type CsddFormFields,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import type { AsvBlockState } from "@/lib/asv-report";
import { carfaxOwnerStats } from "@/lib/carfax-report";
import type { CcVinBlockState } from "@/lib/cc-vin-report";

export type OwnerCountryId = "latvia" | "sweden" | "denmark" | "estonia" | "finland" | "germany" | "belgium" | "netherlands" | "france" | "italy" | "czechia" | "austria" | "other";

export type OwnerCountCandidate = {
  country: OwnerCountryId;
  count: number;
  source: string;
  /** Mazāks = uzticamāks (oficiālais reģistrs pirms vendor atskaites). */
  priority: number;
  /** No `count` - cik bija dīleri (juridiski īpašnieki; CARFAX). Rāda „9 (t. sk. 4 dīleri)”. */
  dealerCount?: number;
};

export type OwnerCountSynthesis = {
  chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>>;
  candidates: OwnerCountCandidate[];
  /** Kartītes trešā rinda, piem. „Latvijā: 2 | Zviedrijā: 6”. Tukšs, ja nav skaitļu. */
  noteLine: string;
  /** Summa pa valstīm (Latvija + Zviedrija, …) — neskaita to pašu tirgu divreiz. */
  totalCount: number;
};

const COUNTRY_LOCATIVE: Record<OwnerCountryId, string> = {
  latvia: "Latvijā",
  sweden: "Zviedrijā",
  denmark: "Dānijā",
  estonia: "Igaunijā",
  finland: "Somijā",
  germany: "Vācijā",
  belgium: "Beļģijā",
  netherlands: "Nīderlandē",
  france: "Francijā",
  italy: "Itālijā",
  czechia: "Čehijā",
  austria: "Austrijā",
  other: "ārvalstīs",
};

const COUNTRY_ISO: Record<OwnerCountryId, string> = {
  latvia: "LV",
  sweden: "SE",
  denmark: "DK",
  estonia: "EE",
  finland: "FI",
  germany: "DE",
  belgium: "BE",
  netherlands: "NL",
  france: "FR",
  italy: "IT",
  czechia: "CZ",
  austria: "AT",
  other: "",
};

const DISPLAY_ORDER: OwnerCountryId[] = ["latvia", "sweden", "denmark", "estonia", "finland", "germany", "belgium", "netherlands", "france", "italy", "czechia", "austria", "other"];

const TITLE = {
  autodna: SOURCE_BLOCK_LABELS.autodna,
  carvertical: SOURCE_BLOCK_LABELS.carvertical,
  carfax: SOURCE_BLOCK_LABELS.carfax,
  carinfo: SOURCE_BLOCK_LABELS.carinfo,
  tjekbil: SOURCE_BLOCK_LABELS.tjekbil,
  mnt: SOURCE_BLOCK_LABELS.mnt_ee,
  lkf: SOURCE_BLOCK_LABELS.lkf_ee,
  traficomFi: SOURCE_BLOCK_LABELS.traficom_fi,
  citi: SOURCE_BLOCK_LABELS.citi_avoti,
  ccVin: SOURCE_BLOCK_LABELS.cc_vin,
} as const;

function parsePositiveCount(raw: string): number | null {
  const n = Number.parseInt(raw.replace(/\s+/g, ""), 10);
  if (!Number.isFinite(n) || n < 1 || n > 99) return null;
  return n;
}

/** Explicit „N īpašnieki” / „īpašnieku skaits: N” — ne „N īpašnieku maiņas”. */
export function extractExplicitOwnerCount(text: string): number | null {
  const cleaned = text.replace(/\d{1,2}\s*īpašniek[aāu]?\s*maiņ[aāu]?/gi, " ");
  const patterns = [
    /dānijas\s+īpašnieku\s+skaits[:\s]+(\d{1,2})/i,
    /īpašnieku\s+skaits\s+dānijā[:\s]+(\d{1,2})/i,
    /īpašnieku\s+skaits\s+somijā[:\s]+(\d{1,2})/i,
    /(?:aplēstais\s+)?īpašnieku\s+skaits[:\s]+(\d{1,2})/i,
    /(\d{1,2})\s*īpašnieki(?:\s|\(|$)/i,
    /number of owners[:\s]+(\d{1,2})/i,
    /\bowners?[:\s]+(\d{1,2})\b/i,
  ];
  for (const re of patterns) {
    const m = re.exec(cleaned);
    if (m?.[1]) {
      const n = parsePositiveCount(m[1]);
      if (n != null) return n;
    }
  }
  const lone = cleaned.trim();
  if (/^\d{1,2}$/.test(lone)) return parsePositiveCount(lone);
  return null;
}

/**
 * CSDD ir vienīgais avots Latvijas īpašnieku skaitam.
 * Nepietiek ar lauku „īpašnieku skaits Latvijā”, ja reģistrācijas nav
 * (neimportēts auto, „Dati nav pieejami”, sludinājuma valsts Latvija).
 */
export function csddHasLatvianRegistryRecord(csdd?: CsddFormFields | null): boolean {
  if (!csdd) return false;
  if (csdd.registrationNumber.trim()) return true;
  if ((csdd.ownerRegistrationEvents ?? []).some((e) => e.date.trim() || e.label.trim())) return true;
  if ((csdd.technicalInspectionHistory ?? []).some((r) => r.date.trim())) return true;
  if (
    (csdd.mileageHistory ?? []).some(
      (r) => r.date.trim() && /latvij|\blv\b/i.test(r.country),
    )
  ) {
    return true;
  }
  const status = csdd.registrationStatus.trim();
  // «nav reģistrēts» (arī pēc numuru salīdzināšanas, 17.12) nav LV reģistra ieraksts.
  if (status && !/dati\s+nav\s+pieejami|\bnav\s+reģistrēts\b/i.test(status)) return true;
  return false;
}

/** Teikumi, kuros ir īpašnieku skaits — ne viss atskaites teksts. */
export function ownerCountFocusText(text: string): string {
  const t = (text ?? "").trim();
  if (!t) return "";
  const parts = t.split(/(?<=[.!?])\s+|\n+/);
  const hits = parts.map((p) => p.trim()).filter((p) => p && extractExplicitOwnerCount(p) != null);
  return hits.join(" ").trim();
}

/** car.info tirgus -> īpašnieku valsts; cits tirgus ir dublikāts tās valsts reģistram (zemāka prioritāte). */
function carinfoOwnerCountry(market: string): { country: OwnerCountryId; priority: number } {
  if (!market || market === "Zviedrija") return { country: "sweden", priority: 0 };
  if (market === "Dānija") return { country: "denmark", priority: 1 };
  if (market === "Somija") return { country: "finland", priority: 1 };
  return { country: "other", priority: 2 };
}

export function inferOwnerCountry(text: string, sourceHint?: string): OwnerCountryId {
  const hint = (sourceHint ?? "").trim();
  if (hint === TITLE.carinfo || /zviedrijas\s+re[gģ]istr/i.test(hint)) return "sweden";
  if (hint === TITLE.tjekbil || /dānijas\s+re[gģ]istr|tjekbil/i.test(hint)) return "denmark";
  if (hint === TITLE.mnt || hint === TITLE.lkf || /mnt\.ee|lkf\.ee/i.test(hint)) return "estonia";
  if (hint === TITLE.traficomFi || /somijas\s+re[gģ]istr|traficom/i.test(hint)) return "finland";

  const blob = ownerCountFocusText(text).toLowerCase();
  if (!blob) return "other";
  if (/zviedr|sweden|sverige/.test(blob)) return "sweden";
  if (/dānij|denmark|danmark/.test(blob)) return "denmark";
  if (/igaun|estonia|eesti/.test(blob)) return "estonia";
  if (/somij|finland|suomi/.test(blob)) return "finland";
  if (/vācij|vacij|germany|deutschland/.test(blob)) return "germany";
  // 17.12 (Golf no Beļģijas): kartītē bija «Ārvalstīs 1» bez paskaidrojuma.
  if (/beļģij|belģij|belgium|belgi[eë]|belgique/.test(blob)) return "belgium";
  if (/nīderland|netherlands|nederland/.test(blob)) return "netherlands";
  if (/francij|france/.test(blob)) return "france";
  if (/itālij|italij|italy|italia/.test(blob)) return "italy";
  if (/čehij|cehij|czech|česk/.test(blob)) return "czechia";
  if (/austrij|austria|österreich/.test(blob)) return "austria";
  return "other";
}

function pushCandidate(
  out: OwnerCountCandidate[],
  country: OwnerCountryId,
  count: number | null,
  source: string,
  priority: number,
  dealerCount?: number,
): void {
  if (count == null) return;
  out.push({ country, count, source, priority, ...(dealerCount && dealerCount > 0 ? { dealerCount } : {}) });
}

function choosePerCountry(candidates: OwnerCountCandidate[]): Partial<Record<OwnerCountryId, OwnerCountCandidate>> {
  const chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>> = {};
  for (const id of DISPLAY_ORDER) {
    const group = candidates.filter((c) => c.country === id);
    if (group.length === 0) continue;
    group.sort((a, b) => a.priority - b.priority || b.count - a.count);
    chosen[id] = group[0];
  }
  /** Ja ir konkrētas ārvalsts reģistrs, vendor „ārvalstīs” kopsumma ir tas pats stāsts — nerāda otru skaitli. */
  if (DISPLAY_ORDER.some((id) => id !== "latvia" && id !== "other" && chosen[id])) {
    delete chosen.other;
  }
  return chosen;
}

export function formatOwnerCountBannerNoteParts(
  chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>>,
): string[] {
  const parts: string[] = [];
  for (const id of DISPLAY_ORDER) {
    const row = chosen[id];
    if (!row) continue;
    parts.push(`${COUNTRY_LOCATIVE[id]}: ${row.count}${dealerSuffix(row.dealerCount)}`);
  }
  return parts;
}

/** PDF kartītes valstu fakti — lokatīvs + skaits, bez ISO. */
export type OwnerCountCountryStat = {
  iso: string;
  name: string;
  count: number;
  dealerCount?: number;
};

/** „ (t. sk. 4 dīleri)” - tukšs, ja dīleru nav vai nav zināms. */
export function dealerSuffix(dealerCount: number | undefined): string {
  if (!dealerCount || dealerCount <= 0) return "";
  return ` (t. sk. ${dealerCount} ${dealerCount === 1 ? "dīleris" : "dīleri"})`;
}

export function formatOwnerCountCountryStats(
  chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>>,
): OwnerCountCountryStat[] {
  const out: OwnerCountCountryStat[] = [];
  for (const id of DISPLAY_ORDER) {
    const row = chosen[id];
    if (!row) continue;
    out.push({
      iso: COUNTRY_ISO[id],
      name: COUNTRY_LOCATIVE[id],
      count: row.count,
      ...(row.dealerCount ? { dealerCount: row.dealerCount } : {}),
    });
  }
  return out;
}

/** Variants I: pirmā valsts treknajā rindā, pārējās piezīmē. */
export function formatOwnerCountTileFacts(
  chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>>,
): { value: string; note: string } {
  const stats = formatOwnerCountCountryStats(chosen);
  if (stats.length === 0) return { value: "", note: "" };
  const fact = (s: OwnerCountCountryStat) => `${s.name} ${s.count}${dealerSuffix(s.dealerCount)}`;
  return {
    value: fact(stats[0]!),
    note: stats.slice(1).map(fact).join(", "),
  };
}

export function formatOwnerCountBannerNote(
  chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>>,
): string {
  return formatOwnerCountBannerNoteParts(chosen).join(" | ");
}

export function ownerCountTotal(chosen: Partial<Record<OwnerCountryId, OwnerCountCandidate>>): number {
  let n = 0;
  for (const id of DISPLAY_ORDER) {
    n += chosen[id]?.count ?? 0;
  }
  return n;
}

export function formatOwnerCountAiContext(synthesis: OwnerCountSynthesis): string {
  if (synthesis.candidates.length === 0) return "";
  const lines = [
    "Kartītes rinda (īpašnieku skaits): " +
      (synthesis.totalCount > 0
        ? `${synthesis.totalCount} — ${synthesis.noteLine || "nav sadalījuma"}`
        : "nav skaitļu"),
    "Avotu kandidāti — reconcilē pa valstīm; NEsummē AutoDNA+CarVertical+reģistru par to pašu tirgu:",
  ];
  for (const c of synthesis.candidates) {
    const picked = synthesis.chosen[c.country];
    const used = picked?.source === c.source && picked.count === c.count;
    const dealers =
      c.dealerCount && c.dealerCount > 0
        ? ` (t. sk. dīleri ${c.dealerCount}, pārējie īpašnieki ${c.count - c.dealerCount})`
        : "";
    lines.push(
      `- ${c.source} → ${COUNTRY_LOCATIVE[c.country]}: ${c.count}${dealers}${used ? " (izvēlēts)" : " (nav saskaitīts klāt)"}`,
    );
  }
  return lines.join("\n");
}

const OWNER_CHANGE_EVENT_RE =
  /main[īi]tas?\s+[īi]pa[sš]umties|[īi]pa[sš]nieka\s+mai[nņ]|ownership\s+change|owner\s+change/i;

/** Mēneša atslēga `YYYY-MM` no `dd.mm.yyyy` / `yyyy-mm-dd` / `mm.yyyy` / `yyyy-mm`; `null`, ja nav. */
export function ownerEventMonthKey(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim().replace(/\.$/, "");
  if (!t) return null;
  const pad = (m: string) => m.padStart(2, "0");
  let m = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) return `${m[3]}-${pad(m[2]!)}`;
  m = t.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?/);
  if (m) return `${m[1]}-${pad(m[2]!)}`;
  m = t.match(/^(\d{1,2})[./](\d{4})$/);
  if (m) return `${m[2]}-${pad(m[1]!)}`;
  return null;
}

const LATVIA_COUNTRY_RE = /^\s*(?:latvij|latvia|\blv\b|lettland|латви)/i;

/**
 * Latvijas periods pēc CSDD: sākuma mēnesis (`firstRegistrationLatvia` vai īpašnieku vēstures
 * „Pirmā reģistrācija Latvijā”, citādi agrākais CSDD īpašnieku notikums) un visu CSDD maiņu mēneši.
 */
function csddLatviaPeriod(csdd: CsddFormFields | null | undefined): {
  startMonth: string | null;
  csddMonths: Set<string>;
} {
  const events = (csdd?.ownerRegistrationEvents ?? []).filter((e) => e.date.trim());
  const csddMonths = new Set<string>();
  for (const e of events) {
    const k = ownerEventMonthKey(e.date);
    if (k) csddMonths.add(k);
  }
  let startMonth = ownerEventMonthKey(csdd?.firstRegistrationLatvia);
  if (!startMonth) {
    const firstLv = events.find((e) => /pirm[āa]\s+reģistr[āa]cija\s+latvij/i.test(e.label));
    startMonth = ownerEventMonthKey(firstLv?.date);
  }
  if (!startMonth && csddMonths.size > 0) startMonth = [...csddMonths].sort()[0]!;
  return { startMonth, csddMonths };
}

/**
 * CarVertical / AutoDNA laikposma „Mainītas īpašumtiesības” - ja nav „N īpašnieki”.
 * Ar `csdd`: tikai ārvalstu posms - bez notikumiem Latvijā, Latvijas periodā (no CSDD pirmās
 * reģistrācijas Latvijā mēneša) un tajā pašā mēnesī kā CSDD maiņa; CV un AutoDNA viena mēneša
 * ieraksts ir viens notikums (dublikāts, ne saskaitāms).
 */
export function countVendorOwnershipChangeEvents(
  blocks: ClientManualVendorBlockPdf[] | null | undefined,
  csdd?: CsddFormFields | null,
): number {
  if (csdd === undefined) {
    let n = 0;
    for (const b of blocks ?? []) {
      for (const t of b.vehicleHistoryTimeline ?? []) {
        if (OWNER_CHANGE_EVENT_RE.test(t.description ?? "")) n += 1;
      }
    }
    return n;
  }
  const { startMonth, csddMonths } = csddLatviaPeriod(csdd);
  const seen = new Set<string>();
  let n = 0;
  for (const b of blocks ?? []) {
    for (const t of b.vehicleHistoryTimeline ?? []) {
      if (!OWNER_CHANGE_EVENT_RE.test(t.description ?? "")) continue;
      if (LATVIA_COUNTRY_RE.test(t.country ?? "")) continue;
      const month = ownerEventMonthKey(t.date);
      if (month) {
        if (startMonth && month >= startMonth) continue;
        if (csddMonths.has(month)) continue;
      }
      const key = month ?? `${(t.date ?? "").trim()}|${(t.description ?? "").trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      n += 1;
    }
  }
  return n;
}

function collectFromVendorPdf(
  blocks: ClientManualVendorBlockPdf[] | null | undefined,
): OwnerCountCandidate[] {
  const out: OwnerCountCandidate[] = [];
  for (const b of blocks ?? []) {
    const title = (b.title ?? "").trim();
    if (title === TITLE.carinfo) {
      const c = carinfoOwnerCountry(b.marketCountry ?? "");
      pushCandidate(out, c.country, extractExplicitOwnerCount(b.ownersSummary ?? ""), title, c.priority);
      continue;
    }
    if (title === TITLE.tjekbil) {
      pushCandidate(out, "denmark", extractExplicitOwnerCount(b.ownersSummary ?? ""), title, 0);
      continue;
    }
    if (title === TITLE.mnt) {
      pushCandidate(out, "estonia", extractExplicitOwnerCount(b.ownersSummary ?? ""), title, 0);
      continue;
    }
    if (title === TITLE.lkf) {
      pushCandidate(out, "estonia", extractExplicitOwnerCount(b.ownersSummary ?? ""), title, 1);
      continue;
    }
    if (title === TITLE.traficomFi) {
      pushCandidate(out, "finland", extractExplicitOwnerCount(b.ownersSummary ?? ""), title, 0);
      continue;
    }
    if (title === TITLE.carfax) {
      // CARFAX: „Īpašnieku skaits: 9 (Zviedrija; t. sk. 4 dīleri)” - kopskaits ar dīleriem (Nila lēmums 25.11).
      const text = b.ownersSummary ?? "";
      const dealers = Number(text.match(/t\.\s*sk\.\s*(\d{1,2})\s*dīler/i)?.[1] ?? 0);
      pushCandidate(out, inferOwnerCountry(text, title), extractExplicitOwnerCount(text), title, 2, dealers);
      continue;
    }
    if (title === TITLE.autodna || title === TITLE.carvertical || title === TITLE.citi) {
      const text = [b.ownersSummary, b.comments].filter(Boolean).join("\n");
      const count = extractExplicitOwnerCount(text);
      const country = inferOwnerCountry(text, title);
      pushCandidate(out, country, count, title, country === "other" ? 3 : 2);
    }
  }
  return out;
}

/** Tukšās kartītes iemesls - nekad „Nav ierakstu”, ja ir reģistrāciju maiņas. */
export function explainMissingOwnerCount(input: {
  csddForm?: CsddFormFields | null;
  manualVendorBlocks?: ClientManualVendorBlockPdf[] | null;
}): { value: string; note: string } {
  const changes = countVendorOwnershipChangeEvents(input.manualVendorBlocks);
  const lvEvents = (input.csddForm?.ownerRegistrationEvents ?? []).filter(
    (e) => e.date.trim() || e.label.trim(),
  ).length;
  if (changes > 0) {
    return {
      value: "Skaits nav fiksēts",
      note: `Avotos ir vismaz ${changes} reģistrāciju maiņas`,
    };
  }
  if (lvEvents > 0) {
    return {
      value: "Skaits nav fiksēts",
      note: "CSDD ir reģistrācijas ieraksti, bet īpašnieku skaits nav norādīts",
    };
  }
  if (!csddHasLatvianRegistryRecord(input.csddForm)) {
    const csdd = input.csddForm;
    const namedAbsent = Boolean(
      csdd?.comments.trim() ||
        csdd?.rawUnprocessedData.trim() ||
        /dati\s+nav\s+pieejami/i.test(csdd?.registrationStatus ?? ""),
    );
    if (namedAbsent) {
      return {
        value: "Nav LV reģistra",
        note: "Auto nav reģistrēts Latvijā; ārvalstu īpašnieku skaits avotos nav norādīts",
      };
    }
    return {
      value: "Nav ierakstu",
      note: "Avotos nav fiksēta īpašnieku skaita",
    };
  }
  return {
    value: "Skaits nav fiksēts",
    note: "Avotos nav fiksēta īpašnieku skaita",
  };
}

export function synthesizeOwnerCountsFromPdfInput(input: {
  csddForm?: CsddFormFields | null;
  ccVinBlock?: CcVinBlockState | null;
  asvBlock?: AsvBlockState | null;
  manualVendorBlocks?: ClientManualVendorBlockPdf[] | null;
  citiAvoti?: CitiAvotiBlockState | null;
}): OwnerCountSynthesis {
  const candidates: OwnerCountCandidate[] = [];
  if (csddHasLatvianRegistryRecord(input.csddForm)) {
    pushCandidate(
      candidates,
      "latvia",
      extractExplicitOwnerCount(input.csddForm?.ownerCountLatvia ?? ""),
      "CSDD",
      0,
    );
  }
  candidates.push(...collectFromVendorPdf(input.manualVendorBlocks));
  const citiText = (input.citiAvoti?.sections ?? [])
    .map((s) => s.comments)
    .filter(Boolean)
    .join("\n");
  if (citiText.trim()) {
    const country = inferOwnerCountry(citiText, TITLE.citi);
    pushCandidate(candidates, country, extractExplicitOwnerCount(citiText), TITLE.citi, 3);
  }
  const ccCount = extractExplicitOwnerCount(input.ccVinBlock?.ownersCount ?? "");
  if (ccCount != null) {
    const country = inferOwnerCountry(
      [input.ccVinBlock?.ownersCount, input.ccVinBlock?.comments].filter(Boolean).join("\n"),
      TITLE.ccVin,
    );
    pushCandidate(candidates, country, ccCount, TITLE.ccVin, 2);
  }
  const asvCount = extractExplicitOwnerCount(input.asvBlock?.ownersCount ?? "");
  if (asvCount != null) {
    pushCandidate(candidates, "other", asvCount, "ASV", 2);
  }
  const changeCount = countVendorOwnershipChangeEvents(input.manualVendorBlocks, input.csddForm ?? null);
  if (changeCount > 0 && !candidates.some((c) => c.source === TITLE.carvertical || c.source === TITLE.autodna)) {
    pushCandidate(candidates, "other", changeCount, TITLE.carvertical, 3);
  }
  const chosen = choosePerCountry(candidates);
  return {
    chosen,
    candidates,
    noteLine: formatOwnerCountBannerNote(chosen),
    totalCount: ownerCountTotal(chosen),
  };
}

export function synthesizeOwnerCountsFromBlocks(blocks: WorkspaceSourceBlocks): OwnerCountSynthesis {
  const candidates: OwnerCountCandidate[] = [];
  if (csddHasLatvianRegistryRecord(blocks.csdd)) {
    pushCandidate(candidates, "latvia", extractExplicitOwnerCount(blocks.csdd.ownerCountLatvia), "CSDD", 0);
  }

  const registry: Array<{
    key: "carinfo" | "tjekbil" | "mnt_ee" | "lkf_ee" | "traficom_fi";
    country: OwnerCountryId;
    priority: number;
  }> = [
    { key: "carinfo", country: "sweden", priority: 0 },
    { key: "tjekbil", country: "denmark", priority: 0 },
    { key: "mnt_ee", country: "estonia", priority: 0 },
    { key: "lkf_ee", country: "estonia", priority: 1 },
    { key: "traficom_fi", country: "finland", priority: 0 },
  ];
  for (const r of registry) {
    const b = blocks[r.key];
    // car.info Dānijas u.c. tirgus lapa nav Zviedrijas īpašnieku skaits (03.12, Saab DK→LV).
    const c = r.key === "carinfo" ? carinfoOwnerCountry(carinfoBlockMarketCountry(b)) : r;
    pushCandidate(
      candidates,
      c.country,
      extractExplicitOwnerCount(b.ownersSummary),
      r.key === "carinfo" ? adminSourceBlockLabel("carinfo", blocks) : SOURCE_BLOCK_LABELS[r.key],
      c.priority,
    );
  }

  for (const key of ["autodna", "carvertical"] as const) {
    const b = blocks[key];
    const text = b.comments;
    const country = inferOwnerCountry(text, SOURCE_BLOCK_LABELS[key]);
    pushCandidate(candidates, country, extractExplicitOwnerCount(text), SOURCE_BLOCK_LABELS[key], 2);
  }

  const carfaxStats = carfaxOwnerStats(blocks.carfax.report);
  if (carfaxStats.total > 0) {
    const text = `Īpašnieku skaits: ${carfaxStats.total} (${carfaxStats.country})`;
    pushCandidate(
      candidates,
      inferOwnerCountry(text, TITLE.carfax),
      carfaxStats.total,
      TITLE.carfax,
      2,
      carfaxStats.dealers,
    );
  }

  const citiText = (blocks.citi_avoti.sections ?? [])
    .map((s) => s.comments)
    .filter(Boolean)
    .join("\n");
  if (citiText.trim()) {
    const country = inferOwnerCountry(citiText, TITLE.citi);
    pushCandidate(candidates, country, extractExplicitOwnerCount(citiText), TITLE.citi, 3);
  }

  const cc = blocks.cc_vin;
  const ccCount = extractExplicitOwnerCount(cc.ownersCount) ?? extractExplicitOwnerCount(cc.comments);
  if (ccCount != null) {
    pushCandidate(
      candidates,
      inferOwnerCountry([cc.ownersCount, cc.comments].join("\n"), TITLE.ccVin),
      ccCount,
      TITLE.ccVin,
      2,
    );
  }
  const asv = blocks.asv;
  const asvCount = extractExplicitOwnerCount(asv.ownersCount) ?? extractExplicitOwnerCount(asv.comments);
  if (asvCount != null) {
    pushCandidate(candidates, "other", asvCount, "ASV", 2);
  }
  if (!candidates.some((c) => c.source === TITLE.carvertical || c.source === TITLE.autodna)) {
    const changeCount = countVendorOwnershipChangeEvents([
      {
        title: TITLE.carvertical,
        mileageRows: [],
        incidentRows: [],
        comments: "",
        vehicleHistoryTimeline: blocks.carvertical.vehicleHistoryTimeline,
      },
      {
        title: TITLE.autodna,
        mileageRows: [],
        incidentRows: [],
        comments: "",
        vehicleHistoryTimeline: blocks.autodna.vehicleHistoryTimeline,
      },
    ], blocks.csdd ?? null);
    if (changeCount > 0) pushCandidate(candidates, "other", changeCount, TITLE.carvertical, 3);
  }

  const chosen = choosePerCountry(candidates);
  return {
    chosen,
    candidates,
    noteLine: formatOwnerCountBannerNote(chosen),
    totalCount: ownerCountTotal(chosen),
  };
}
