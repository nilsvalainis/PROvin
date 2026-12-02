/**
 * Lauku / rindu līmeņa PDF slēdži avotu blokiem (Nils 02.12.2026: «jebkurš ielasītais vai aizpildītais
 * lauks ir labojams un ieslēdzams/izslēdzams PDF»).
 *
 * Glabāšana: `pdfVisibility.fields` (tas pats workspace melnraksts, kas bloku slēdžiem) - karte
 * `atslēga -> boolean`. Saglabā tikai atšķirību no noklusējuma, lai melnraksts paliek mazs.
 *
 * Atslēgas:
 * - lauks: `<bloks>:<lauks>` (piem. `csdd:color`, `cc_vin:ownersCount`);
 * - grupa / apakšsadaļa: `<bloks>:<grupa>` (piem. `cc_vin:specs`);
 * - tabulas rinda: `<bloks>:<tabula>#<paraksts>` - paraksts no rindas satura (stabils pret secības maiņu
 *   un atkārtotu ielasi; ja rindu labo, slēdzis atgriežas noklusējumā - ieslēgts).
 *
 * Pielietošana: `applyPdfFieldToggles(blocks, fields)` tikai klienta PDF būvei - izslēgtie lauki kļūst
 * tukši, izslēgtās rindas tiek izņemtas, tāpēc visi esošie PDF būvētāji tos vienkārši neredz
 * (arī vienotā nobraukuma / negadījumu tabula).
 */

/** Grupas, kas klienta PDF pēc noklusējuma NAV (operators var ieslēgt). */
export const PDF_FIELD_DEFAULT_OFF: ReadonlySet<string> = new Set([
  // Nils 02.12: CheckCar specifikācija adminā - pēc noklusējuma nerādīt PDF, bet ar opciju ieslēgt.
  "cc_vin:specs",
  // 28.11 (Nils): servisa ierakstus no izsoļu arhīva PDF nedrukā (dīlera dati nāk caur API) - tagad ar opciju.
  "cc_vin:services",
]);

export type PdfFieldToggles = Record<string, boolean>;

const MAX_KEYS = 4000;
const MAX_KEY_LEN = 240;

export function pdfFieldDefaultOn(key: string): boolean {
  return !PDF_FIELD_DEFAULT_OFF.has(key);
}

/** Vai lauks / rinda / grupa iet klienta PDF. */
export function pdfFieldOn(toggles: PdfFieldToggles | null | undefined, key: string): boolean {
  const v = toggles?.[key];
  if (typeof v === "boolean") return v;
  return pdfFieldDefaultOn(key);
}

/** Jauna karte ar vienu izmaiņu; noklusējumam vienāda vērtība netiek glabāta. */
export function setPdfFieldToggle(
  toggles: PdfFieldToggles | null | undefined,
  key: string,
  on: boolean,
): PdfFieldToggles {
  const next: PdfFieldToggles = { ...(toggles ?? {}) };
  if (on === pdfFieldDefaultOn(key)) delete next[key];
  else next[key] = on;
  return next;
}

/** Saglabāta JSON normalizācija (tikai boolean vērtības, ierobežots izmērs). */
export function normalizePdfFieldToggles(raw: unknown): PdfFieldToggles | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: PdfFieldToggles = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== "boolean" || !k || k.length > MAX_KEY_LEN) continue;
    if (v === pdfFieldDefaultOn(k)) continue;
    out[k] = v;
    if (++n >= MAX_KEYS) break;
  }
  return n > 0 ? out : undefined;
}

/** Rindas satura paraksts (bez PDF/UI karodziņiem). */
export function pdfRowSig(row: unknown): string {
  if (row == null) return "0";
  if (typeof row !== "object") return hash(String(row));
  const o = row as Record<string, unknown>;
  const parts: string[] = [];
  for (const k of Object.keys(o).sort()) {
    if (k === "includeInPdf" || k === "pdfHidden") continue;
    const v = o[k];
    if (v == null || v === "") continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      parts.push(`${k}=${String(v).trim()}`);
    } else {
      try {
        parts.push(`${k}=${JSON.stringify(v)}`);
      } catch {
        /* cikliski dati - izlaiž */
      }
    }
  }
  return hash(parts.join("\u0001"));
}

export function pdfRowKey(prefix: string, row: unknown): string {
  return `${prefix}#${pdfRowSig(row)}`;
}

function hash(s: string): string {
  // FNV-1a 32 bit + garums - pietiek rindu atšķiršanai vienas tabulas ietvaros.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}${s.length.toString(36)}`;
}

/** Izfiltrē izslēgtās rindas (`prefix#paraksts`). */
export function filterPdfRows<T>(
  toggles: PdfFieldToggles | null | undefined,
  prefix: string,
  rows: T[] | undefined,
): T[] | undefined {
  if (!rows || !toggles) return rows;
  if (!Object.keys(toggles).some((k) => k.startsWith(`${prefix}#`))) return rows;
  return rows.filter((r) => pdfFieldOn(toggles, pdfRowKey(prefix, r)));
}

/** Izslēgtos virknes laukus padara tukšus (`block:field`). */
export function blankPdfFields<T extends object>(
  toggles: PdfFieldToggles | null | undefined,
  block: string,
  obj: T,
  fields: readonly (keyof T & string)[],
): T {
  if (!toggles) return obj;
  let out: T | null = null;
  for (const f of fields) {
    if (pdfFieldOn(toggles, `${block}:${f}`)) continue;
    const cur = (obj as Record<string, unknown>)[f];
    if (cur === undefined) continue;
    out ??= { ...obj };
    (out as Record<string, unknown>)[f] = Array.isArray(cur) ? [] : typeof cur === "string" ? "" : undefined;
  }
  return out ?? obj;
}

/** Vai kartē ir kaut viena izmaiņa ar šo prefiksu. */
export function hasPdfTogglesFor(toggles: PdfFieldToggles | null | undefined, block: string): boolean {
  if (!toggles) return false;
  const p = `${block}:`;
  return Object.keys(toggles).some((k) => k.startsWith(p));
}
