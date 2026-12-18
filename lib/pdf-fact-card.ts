/**
 * PDF faktu karte - tas pats vizuālais kods kā dīlera „Transportlīdzekļa informācija”.
 */

import { isPdfEmptyPlaceholder } from "@/lib/pdf-odometer-display";
import { buildPdfDataGridHtml } from "@/lib/pdf-data-grid";
import { capitalizeFactValue } from "@/lib/vin-sources/translate-lv";
import { buildPdfBigcardHtml, buildPdfBigcardsHtml, pdfBigcardIconForLabel } from "@/lib/pdf-bigcard";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const FACT_LINE_RE = /^([^:]{2,60}):\s+(.+)$/;

const DROP_FACT_KEYS = new Set(["euronorma", "dpf", "sekundārais statuss"]);

export type PdfKvRow = {
  k: string;
  v: string;
  /** Gatavs HTML (CSDD datumi u.c.). Ja nav, izvada escape(v). */
  vHtml?: string;
};

export function parsePdfFactCardRows(text: string, unlabeledKey: string): { k: string; v: string }[] {
  const rows: { k: string; v: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const m = FACT_LINE_RE.exec(line);
    if (m) {
      rows.push({ k: m[1]!.trim(), v: m[2]!.trim().replace(/\.+$/, "") });
      continue;
    }
    rows.push({ k: unlabeledKey, v: line.replace(/\.+$/, "") });
  }
  return rows;
}

function factKeyNorm(k: string): string {
  return k.replace(/:$/, "").trim().toLocaleLowerCase("lv");
}

function stripOwnerCountNote(value: string): string {
  const n = value.trim().match(/^(\d{1,2})\b/);
  return n ? n[1]! : value.trim();
}

/** Dānijas / reģistra rindu tīrīšana atskaitē: bez birkām, bez iekavām pie skaita, lielais burts. */
export function polishPdfFactCardRows(rows: readonly { k: string; v: string }[]): { k: string; v: string }[] {
  const out: { k: string; v: string }[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const key = factKeyNorm(row.k);
    if (DROP_FACT_KEYS.has(key)) continue;
    let k = row.k.replace(/:$/, "").trim();
    let v = row.v.trim();
    if (key === "dānijas īpašnieku skaits" || key === "īpašnieku skaits dānijā") {
      k = "Īpašnieku skaits Dānijā";
      v = stripOwnerCountNote(v);
    } else if (key === "īpašnieku skaits" && /^\d{1,2}\b/.test(v) && /\(/.test(v)) {
      v = stripOwnerCountNote(v);
    }
    if (key === "izmantošanas veids" && /privāta\s+pasažieru\s+pārvadāšana/i.test(v)) {
      v = "Privāti";
    }
    v = capitalizeFactValue(fixLvOwnerCountNoun(v));
    if (!k || !v || isPdfEmptyPlaceholder(v)) continue;
    // 26.11 (Mercedes SE→DK→LV): car.info «Pēdējais zināmais reģistrācijas numurs» un «Īpašais statuss» ir gan statusā,
    // gan automātiskajās piezīmēs - kartītē tikai vienreiz.
    const vNorm = v.replace(/\s+/g, " ").replace(/[.]+$/, "").toLocaleLowerCase("lv");
    const dupKey = `${factKeyNorm(k)}|${vNorm}`;
    if (seen.has(dupKey)) continue;
    // 04.12 (Traficom): tas pats fakts «Ierobežojumi» un vēlreiz «Piezīmes» - piezīmēs otrreiz nerāda.
    if (factKeyNorm(k) === "piezīmes" && seen.has(`*|${vNorm}`)) continue;
    seen.add(dupKey);
    seen.add(`*|${vNorm}`);
    out.push({ k, v });
  }
  return out;
}

/** «1 īpašnieki» → «1 īpašnieks», «21 īpašnieki» → «21 īpašnieks» (latviešu skaitļa locījums). */
export function fixLvOwnerCountNoun(value: string): string {
  return value.replace(/\b(\d{1,3})\s+īpašniek(?:i|s)\b/giu, (_m, n: string) => {
    const k = Number(n);
    return `${n} ${k % 10 === 1 && k % 100 !== 11 ? "īpašnieks" : "īpašnieki"}`;
  });
}

/** Īpašnieki + statusi + karogi vienā kv tabulā, bez komentāru kastēm. */
export function collectRegistryFactCardRows(input: {
  ownersSummary?: string;
  statusRecords?: string;
  autoNotes?: string;
}): { k: string; v: string }[] {
  return polishPdfFactCardRows([
    ...parsePdfFactCardRows(input.ownersSummary ?? "", "Īpašnieku skaits"),
    ...parsePdfFactCardRows(input.statusRecords ?? "", "Statuss"),
    ...parsePdfFactCardRows(input.autoNotes ?? "", "Piezīmes"),
  ]);
}

export function splitPdfKvPairRows<T>(rows: readonly T[]): { left: T[]; right: T[] } {
  const mid = Math.ceil(rows.length / 2);
  return { left: rows.slice(0, mid), right: rows.slice(mid) };
}

function kvTableHtml(rows: readonly PdfKvRow[]): string {
  if (rows.length === 0) return "";
  const body = rows
    .map((r) => `<tr><td>${escapeHtml(r.k)}</td><td>${r.vHtml ?? escapeHtml(r.v)}</td></tr>`)
    .join("");
  return `<table class="pdf-v1-kv"><tbody>${body}</tbody></table>`;
}

/**
 * 04.12 (Nils): viena tīrīšana visām etiķešu tabulām - bez tukšām vērtībām («-», «—», «null»), etiķete ar lielo
 * burtu (piegādātāju lauki «pirmā reģistrācija» -> «Pirmā reģistrācija»), tā pati rinda divreiz netiek rādīta.
 */
export function cleanPdfKvRows<T extends PdfKvRow>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    const v = (r.v ?? "").replace(/\s+/g, " ").trim();
    if (!r.vHtml && (!v || /^(-|—|–|null|undefined|n\/a)$/i.test(v))) continue;
    const k = (r.k ?? "").replace(/\s+/g, " ").trim();
    // Domēni / zīmoli (lkf.ee, e.csdd) paliek kā rakstīti.
    const label = k && !/^[a-z0-9-]+\.[a-z]{2,}\b/.test(k) ? k.charAt(0).toLocaleUpperCase("lv") + k.slice(1) : k;
    const key = `${label.toLowerCase()}\u0000${r.vHtml ?? v}`;
    if (seen.has(key)) continue;
    // «Kopējā jauda» un «Iekšdedzes motora jauda» ar vienu vērtību (nav hibrīds) - viens fakts, viena rinda.
    const powerKey = /\bkW\b/.test(v) ? `kw\u0000${v.toLowerCase()}` : "";
    if (powerKey && seen.has(powerKey)) continue;
    if (powerKey) seen.add(powerKey);
    seen.add(key);
    out.push({ ...r, k: label });
  }
  return out;
}

/** Visi fakti kopīgajā datu režģī (CSDD stila kartiņas, 09.12 makets 4B); nosaukums vēsturisks. */
export function buildPdfKvPairHtml(rawRows: readonly PdfKvRow[]): string {
  return buildPdfDataGridHtml(cleanPdfKvRows(rawRows));
}

/** Viena kolonna - gariem reģistra faktiem (Somija), kur divas kolonnas kļūst nesalasāmas. */
export function buildPdfKvStackHtml(rows: readonly PdfKvRow[]): string {
  return kvTableHtml(rows);
}

/**
 * 18.12 (Nils): avota «Ātrā pārbaude» - CSDD stila lielās kartītes ar līniju ikonu (kopīgā .pdf-bigcard).
 * Saturs tas pats (etiķete + vērtība); garai vērtībai mazāks burts.
 */
export function buildPdfFactBigcardsHtml(rawRows: readonly PdfKvRow[]): string {
  const rows = cleanPdfKvRows(rawRows);
  if (rows.length === 0) return "";
  const cards = rows.map((r) => {
    const v = r.v.replace(/\s+/g, " ").trim();
    const long = v.length > 22;
    return buildPdfBigcardHtml({
      icon: pdfBigcardIconForLabel(r.k),
      labelHtml: escapeHtml(r.k),
      valueHtml: long ? `<span class="pdf-bigcard__v-long">${escapeHtml(v)}</span>` : (r.vHtml ?? escapeHtml(v)),
    });
  });
  return buildPdfBigcardsHtml(cards, "pdf-fact-bigcards");
}

export function buildPdfFactCardHtml(
  rows: { k: string; v: string }[],
  title = "Transportlīdzekļa informācija",
  opts?: { columns?: 1 | 2; cards?: boolean },
): string {
  if (rows.length === 0) return "";
  const head = title.trim()
    ? `<p class="pdf-subhead">${escapeHtml(title.trim())}</p>`
    : "";
  const body = opts?.cards ? buildPdfFactBigcardsHtml(rows) : opts?.columns === 1 ? buildPdfKvStackHtml(rows) : buildPdfKvPairHtml(rows);
  return `${head}${body}`;
}
