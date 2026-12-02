/**
 * Pasūtījuma `orderEdits` (negadījumu kopsavilkums, nobraukuma komentārs, avotu salīdzinājums, klienta lauki)
 * droša apvienošana (Nils 02.12): tas pats princips kā darba zonai - etag + lauka līmeņa apvienošana.
 *
 * Problēma: atvērtā lapa saglabāja `orderEdits` VESELUS (visi lauki katrā PATCH), tāpēc servera ieraksts
 * (fona AI darbs ieraksta nobraukuma komentāru) tiktu pārrakstīts ar veco lapas vērtību.
 *
 * Risinājums:
 * - lapa sūta tikai laukus, ko pati mainīja kopš pēdējā zināmā servera stāvokļa (+ `orderEditsBase` - šo lauku
 *   vērtības, no kurām tā sāka);
 * - serveris: ja lauks atnāk nemainīts pret bāzi, bet serverī pa to laiku mainīts - paliek servera vērtība;
 * - serveris (fona darbs) raksta ar `expectedOrderEditsEtag` - ja pa vidu kāds saglabāja, lasa no jauna;
 * - lapa servera izmaiņas pieņem tikai laukos, ko pati nav mainījusi (`rebaseLocalOrderEdits`).
 * Admina rakstītais netiek pārrakstīts: AI darbs ieraksta tikai, ja lauks kopš darba sākuma nav mainīts.
 *
 * Tīrs fails (bez servera atkarībām) - lieto pārlūks, serveris un testi.
 */

import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";

/** Teksta lauki, kam der lauka līmeņa apvienošana (iekšējā piezīme ir objekts - tai sava loģika). */
export const ORDER_EDITS_TEXT_FIELDS = [
  "vin",
  "licensePlate",
  "listingUrl",
  "customerName",
  "customerEmail",
  "customerPhone",
  "contactMethod",
  "notes",
  "internalComment",
  "mileageComment",
  "sourcesComparisonComment",
  "clientLangOverride",
] as const;
export type OrderEditsTextField = (typeof ORDER_EDITS_TEXT_FIELDS)[number];

export type OrderEditsTextMap = Partial<Record<OrderEditsTextField, string>>;

/** Tikai teksta lauki ar string vērtību (citi / nederīgi - izmesti). */
export function pickOrderEditsText(v: unknown): OrderEditsTextMap {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>;
  const out: OrderEditsTextMap = {};
  for (const f of ORDER_EDITS_TEXT_FIELDS) {
    if (typeof o[f] === "string") out[f] = o[f] as string;
  }
  return out;
}

/** FNV-1a 32 bit (stabils pārlūkā un serverī, bez crypto). */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Satura etag (fiksēta lauku secība): mainās, kad mainās jebkurš `orderEdits` lauks (arī ne-teksta lauki).
 * Glabāt nevajag - aprēķina no melnraksta, tāpēc der arī veciem pasūtījumiem.
 */
export function orderEditsEtag(edits: OrderDraftOrderEdits | null | undefined): string {
  const t = pickOrderEditsText(edits);
  const parts = ORDER_EDITS_TEXT_FIELDS.map((f) => (t[f] === undefined ? "\u0000" : t[f]));
  const rec = (edits && typeof edits === "object" ? edits : {}) as Record<string, unknown>;
  const other = Object.keys(rec)
    .filter((k) => !(ORDER_EDITS_TEXT_FIELDS as readonly string[]).includes(k))
    .sort()
    .map((k) => [k, rec[k] ?? null]);
  const s = JSON.stringify([parts, other]);
  return `oe${s.length.toString(36)}-${fnv1a(s)}`;
}

/**
 * Serveris: ienākošā PATCH lauki pret bāzi (trīspusēji). Lauks, ko klients NAV mainījis (vienāds ar bāzi),
 * bet serverī pa to laiku mainīts, netiek ņemts - paliek servera vērtība. Lauki bez bāzes - kā līdz šim.
 * Atgriež ienākošo bez izmestajiem laukiem + izmesto sarakstu (žurnālam / testiem).
 */
export function filterOrderEditsPatchByBase(
  current: OrderDraftOrderEdits | null | undefined,
  incoming: OrderDraftOrderEdits,
  base: unknown,
): { patch: OrderDraftOrderEdits; kept: OrderEditsTextField[] } {
  const b = pickOrderEditsText(base);
  const cur = pickOrderEditsText(current);
  const out: OrderDraftOrderEdits = { ...incoming };
  const kept: OrderEditsTextField[] = [];
  for (const f of ORDER_EDITS_TEXT_FIELDS) {
    const inc = (incoming as Record<string, unknown>)[f];
    if (typeof inc !== "string" || b[f] === undefined) continue;
    const curV = cur[f] ?? "";
    if (inc === b[f] && curV !== b[f]) {
      delete (out as Record<string, unknown>)[f];
      kept.push(f);
    }
  }
  return { patch: out, kept };
}

/**
 * Pārlūks: ko sūtīt serverim - tikai lauki, kas atšķiras no pēdējā zināmā servera stāvokļa,
 * un `base` - šo lauku servera vērtības (no kurām lapa sāka).
 */
export function diffOrderEditsForPatch(
  local: OrderDraftOrderEdits | null | undefined,
  lastServer: OrderDraftOrderEdits | null | undefined,
): { patch: OrderEditsTextMap; base: OrderEditsTextMap; changed: boolean } {
  const l = pickOrderEditsText(local);
  const s = pickOrderEditsText(lastServer);
  const patch: OrderEditsTextMap = {};
  const base: OrderEditsTextMap = {};
  for (const f of ORDER_EDITS_TEXT_FIELDS) {
    if (l[f] === undefined) continue;
    if (l[f] === (s[f] ?? "")) continue;
    patch[f] = l[f];
    base[f] = s[f] ?? "";
  }
  return { patch, base, changed: Object.keys(patch).length > 0 };
}

/**
 * Pārlūks: servera jaunā versija -> lapas lauki. Lauks, ko lapa nav mainījusi (vienāds ar `lastServer`),
 * ņem servera vērtību; lapas nesaglabātie labojumi paliek. Tikai `fields` (lapas pārvaldītie lauki).
 */
export function rebaseLocalOrderEdits<T extends Partial<Record<OrderEditsTextField, string>>>(
  local: T,
  lastServer: OrderDraftOrderEdits | null | undefined,
  server: OrderDraftOrderEdits | null | undefined,
  fields: readonly OrderEditsTextField[] = ORDER_EDITS_TEXT_FIELDS,
): { next: T; adopted: OrderEditsTextField[] } {
  const ls = pickOrderEditsText(lastServer);
  const sv = pickOrderEditsText(server);
  const next = { ...local } as Record<string, string | undefined>;
  const adopted: OrderEditsTextField[] = [];
  for (const f of fields) {
    const srv = sv[f];
    if (srv === undefined) continue;
    const loc = next[f];
    const unchangedLocally = loc === undefined || loc === (ls[f] ?? "") || loc === srv;
    if (!unchangedLocally) continue;
    if (loc !== srv) {
      next[f] = srv;
      adopted.push(f);
    }
  }
  return { next: next as T, adopted };
}
