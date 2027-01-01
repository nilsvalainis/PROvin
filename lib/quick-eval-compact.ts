import type { CsddFormFields, TirgusFormFields } from "@/lib/admin-source-blocks";
import { iso2ToLvDisplayName } from "@/lib/country-names-lv";
import { formatDateLv, parseDateLoose, type CardTone } from "@/lib/quick-eval-cards";
import { parseOdometerKm, type QuickEvalLtabView, type QuickEvalMileageDrop, type QuickEvalMileagePoint } from "@/lib/quick-eval-summary";
import type { QuickEvalV4Row } from "@/lib/quick-eval-v4";
import type { QuickEvalSourceItem } from "@/lib/quick-eval-view";
import { vinScanV4BlockOf } from "@/lib/vin-scan/v4-view";

/**
 * Ātrā vērtējuma augšējās kartītes (makets v5, 01.01.2027): no katra avota tikai tas, kas vajadzīgs atbildei.
 * Viss pārējais ir avota lapā, ko atver kartīte. Tīra loģika (testējama), UI tikai attēlo.
 */
/** `tail` - datums aiz vērtības; `plain` - vērtība saprotama bez nosaukuma. Abus šaurā telefona kartītē saīsina. */
export type CompactLine = { k?: string; v: string; tail?: string; plain?: boolean; strong?: boolean; bad?: boolean };
export type CompactCard = {
  /** Avota atslēga: kartīte atver `avots:KEY`; «tuksie» - sarakstu bez datiem. */
  key: string;
  kind: "csdd" | "auction" | "listing" | "country" | "small";
  tone: CardTone;
  title: string;
  right: string;
  lines: CompactLine[];
  photos?: string[];
  /** Cik foto vēl ir bez redzamajiem. */
  photosMore?: number;
};

const BULLETS = / [✓✕]$/;
const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const km = (raw: string) => {
  const n = parseOdometerKm(raw);
  return n ? `${num(n)} km` : raw;
};
const clip = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);
const plural = (n: number, one: string, many: string) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;

/** Atsaukumus ātrajā vērtējumā nerāda (Nils 01.01.2027): ne avotus, ne laukus. */
export function withoutRecalls<T extends QuickEvalV4Row>(rows: readonly T[]): T[] {
  return rows
    .filter((r) => vinScanV4BlockOf(r.id) !== "atsaukumi")
    .map((r) => {
      if (!r.recalls?.length && !r.flags?.recallCount) return r;
      const { recallCount: _drop, ...flags } = r.flags ?? {};
      return { ...r, recalls: [], flags };
    });
}

export function withoutRecallFlags<F extends { text: string }>(flags: readonly F[]): F[] {
  return flags.filter((f) => !/atsaukum/i.test(f.text));
}

/** CSDD neatbildēja (nevis «auto nav LV reģistrā»): komentāru bez tā neģenerē. */
export function quickEvalCsddFailed(data: readonly { key: string }[], empty: readonly Pick<QuickEvalSourceItem, "key" | "tone">[]): boolean {
  return !data.some((x) => x.key === "csdd") && empty.some((x) => x.key === "csdd" && x.tone === "bad");
}

/** Telefonā šīm CSDD rindām nosaukumu nerāda (makets v5). */
const CSDD_PLAIN = new Set(["Marka, modelis", "Reģ. nr. · VIN", "Dzinējs"]);
const CSDD_LABEL: Record<string, string> = { "Pirmā reģistrācija": "Pirmā reģ.", "Tehniskā apskate": "Apskate" };

function csddCard(data: QuickEvalSourceItem | undefined, empty: QuickEvalSourceItem | undefined, csdd: CsddFormFields | null, loading: boolean): CompactCard {
  const base = { key: "csdd", kind: "csdd", title: "CSDD reģistrs" } as const;
  if (!data) {
    const failed = empty?.tone === "bad";
    if (loading) return { ...base, tone: "pending", right: "", lines: [{ v: "Ielasa…" }] };
    return { ...base, tone: empty?.tone ?? "none", right: "", lines: [failed ? { v: "Dati nav saņemti", bad: true } : { v: empty?.sub || "Nav datu" }] };
  }
  const lines = data.facts.map((f): CompactLine => {
    const v = f.value.replace(BULLETS, "");
    const k = CSDD_LABEL[f.label] ?? f.label;
    const until = /^līdz (.+)$/.exec(v);
    return { k: until ? `${k} līdz` : k, v: until ? until[1]! : v, ...(CSDD_PLAIN.has(k) ? { plain: true } : {}), ...(f.tone === "bad" ? { bad: true } : {}) };
  });
  const last = lastInspection(csdd);
  return { ...base, tone: data.tone, right: dayMonth(data.at), lines: [...(lines.length ? lines : [{ v: data.sub }]), ...(last ? [last] : [])] };
}

/** Pēdējās apskates vērtējums ir tikai e.csdd datos (pēc Smart-ID); CSDD API to nedod. */
function lastInspection(csdd: CsddFormFields | null): CompactLine | null {
  const rows = (csdd?.technicalInspectionHistory ?? []).filter((r) => parseDateLoose(r.date) != null);
  const last = [...rows].sort((a, b) => parseDateLoose(b.date)! - parseDateLoose(a.date)!)[0];
  if (!last) return null;
  const level = last.ratingLevel ?? last.maxDefectLevel;
  const defects = [...new Set((last.defects ?? []).map((d) => d.description.trim()).filter(Boolean))];
  const v = [level != null ? `Vērtējums ${level}` : last.ratingLabel, clip(defects.slice(0, 2).join(", "), 60)].filter(Boolean).join(" · ");
  return { k: "Pēdējā apskate", v: v || formatDateLv(last.date), ...(level != null && level > 0 ? { bad: true } : {}) };
}

function dayMonth(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? `${d.toLocaleDateString("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit" }).replace(/\.$/, "")}.` : "";
}

function listingCard(x: QuickEvalSourceItem, t: TirgusFormFields | null): CompactCard {
  const fact = (label: string) => x.facts.find((f) => f.label === label)?.value ?? "";
  const prices = (t?.priceHistory ?? []).filter((r) => Number.isFinite(r.price) && r.price > 0);
  const first = prices[prices.length - 1]?.price ?? 0;
  const diff = prices.length > 1 ? prices[0]!.price - first : 0;
  const lines: CompactLine[] = [
    ...(fact("Pārdošanā") ? [{ k: "Tirdzniecībā", v: fact("Pārdošanā"), strong: true }] : []),
    ...(fact("Cena") ? [{ k: "Cena", v: fact("Cena") }] : []),
    ...(diff ? [{ k: diff < 0 ? "Kritums" : "Kāpums", v: `${diff < 0 ? "-" : "+"}${num(Math.abs(diff))} € (${Math.round((Math.abs(diff) / first) * 100)} %)`, strong: true }] : fact("Cenas izmaiņas") ? [{ k: "Cenas izmaiņas", v: fact("Cenas izmaiņas") }] : []),
  ];
  if (lines.length < 3 && fact("Odometrs sludinājumā")) lines.push({ k: "Nobraukums", v: km(fact("Odometrs sludinājumā")) });
  return { key: x.key, kind: "listing", tone: x.tone, title: "Sludinājums", right: fact("Izveidots"), lines: lines.length ? lines : [{ v: clip(x.sub, 90) }] };
}

/** «EU», «OEM» u.c. avota birkas nav valsts. */
const countryName = (code: string) => (/^[A-Z]{2}$/.test(code) && code !== "EU" ? iso2ToLvDisplayName(code) : "");

/** Jaunākā izsole no avota; vecākās - skaitlis un avota lapa. */
function auctionCard(x: QuickEvalSourceItem): CompactCard {
  const all = [...(x.row!.auctions ?? [])].sort((a, b) => (parseDateLoose(s(b.date)) ?? 0) - (parseDateLoose(s(a.date)) ?? 0));
  const a = all[0]!;
  const place = countryName(x.row!.country) || (s(a.venue).toLowerCase() === "izsole" ? "" : s(a.venue));
  const photos = [...new Set([...all.flatMap((r) => [...(r.photoUrls ?? []), ...(r.photoUrl ? [r.photoUrl] : [])]), ...(x.row!.media?.photoUrl ? [x.row!.media.photoUrl] : [])])].filter((u) => /^(https?:)?\//.test(u));
  const total = Math.max(photos.length, x.row!.media?.photoCount ?? 0, a.photoCount ?? 0);
  const shown = photos.slice(0, total > 4 ? 3 : 4);
  const lines: CompactLine[] = [
    ...(s(a.odometer) ? [{ k: "Nobraukums", v: km(s(a.odometer)), strong: true }] : []),
    ...(s(a.price) ? [{ k: "Cena", v: s(a.price), strong: true }] : []),
    ...(s(a.damage) ? [{ k: "Bojājumi", v: clip(s(a.damage), 60) }] : []),
    ...(s(a.venue) && s(a.venue) !== place && s(a.venue).toLowerCase() !== "izsole" ? [{ k: "Vieta", v: s(a.venue) }] : []),
    { k: "Avots", v: x.title },
    ...(all.length > 1 ? [{ k: "Izsoles", v: String(all.length) }] : []),
  ];
  return { key: x.key, kind: "auction", tone: s(a.damage) ? "bad" : x.tone, title: place ? `Izsole · ${place}` : "Izsole", right: s(a.date) ? formatDateLv(s(a.date)) : "", lines, ...(shown.length ? { photos: shown, photosMore: total - shown.length } : {}) };
}

const COUNTRY_LABEL: Record<string, string> = { "Pēdējais nobraukums": "Nobraukums", "Nobraukuma ieraksti": "Ieraksti" };

/** «108 700 km (18.11.2023)» -> vērtība un datums. */
function valueTail(v: string): Pick<CompactLine, "v" | "tail"> {
  const m = /^(.+ km) \((\d{2}\.\d{2}\.\d{4})\)$/.exec(v);
  return m ? { v: m[1]!, tail: m[2]! } : { v };
}

function countryCard(x: QuickEvalSourceItem): CompactCard {
  const r = x.row;
  const readings = (r?.mileage ?? []).filter((m) => parseDateLoose(s(m.date)) != null && parseOdometerKm(s(m.odometer)));
  const years = [...(r?.mileage ?? []), ...(r?.inspections ?? [])].map((m) => parseDateLoose(s(m.date))).filter((t): t is number => t != null).map((t) => new Date(t).getUTCFullYear());
  const from = Math.min(...years);
  const to = Math.max(...years);
  const right = years.length ? (from === to ? String(to) : `${from}-${to}`) : "";
  let lines: CompactLine[];
  if (x.facts.length) {
    const rank = (tone?: string) => (tone === "bad" ? 0 : tone === "warn" ? 1 : 2);
    const keep = [x.facts[0]!, ...x.facts.slice(1).sort((a, b) => rank(a.tone) - rank(b.tone))].slice(0, 3);
    lines = keep.map((f) => ({ k: COUNTRY_LABEL[f.label] ?? f.label, ...valueTail(clip(f.value === "nav" ? "Nav" : f.value.replace(BULLETS, ""), 60)), ...(f.tone === "bad" ? { bad: true } : {}) }));
  } else {
    const last = [...readings].sort((a, b) => parseDateLoose(s(b.date))! - parseDateLoose(s(a.date))!)[0];
    const insp = [...(r?.inspections ?? [])].sort((a, b) => (parseDateLoose(s(b.date)) ?? 0) - (parseDateLoose(s(a.date)) ?? 0));
    lines = [
      ...(last ? [{ k: "Nobraukums", v: km(s(last.odometer)), tail: formatDateLv(s(last.date)) }] : []),
      ...(insp.length ? [{ k: "Apskates", v: [String(insp.length), s(insp[0]!.result) ? `pēdējā ${s(insp[0]!.result).toLowerCase()}` : ""].filter(Boolean).join(" · ") }] : []),
      ...(r?.incidents?.length ? [{ k: "Negadījumi", v: String(r.incidents.length), bad: true }] : []),
    ];
    if (lines.length < 2 && x.sub) lines.push({ v: clip(withoutSourceName(x.sub, x.title), 90) });
  }
  return { key: x.key, kind: "country", tone: lines.some((l) => l.bad) ? "bad" : x.tone, title: x.title, right, lines };
}

function ltabCard(x: QuickEvalSourceItem | undefined, ltab: QuickEvalLtabView): CompactCard {
  const n = ltab.events.length;
  const line: CompactLine =
    ltab.claims === true
      ? { v: [n ? plural(n, "zaudējums", "zaudējumi") : "Ir zaudējumi", ltab.events[n - 1]?.date ?? ""].filter(Boolean).join(" · "), strong: true }
      : { v: ltab.claims === false ? "Nav zaudējumu" : "Nav pārbaudīts" };
  return { key: "ltab", kind: "small", tone: ltab.claims === true ? "bad" : ltab.claims === false ? "ok" : "none", title: "LTAB", right: dayMonth(x?.at ?? null), lines: [line] };
}

/** Kartītes virsraksts jau nosauc avotu: «AutoDNA priekšskatījums: 70 ieraksti» -> «70 ieraksti». */
export function withoutSourceName(text: string, title: string): string {
  const name = title.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const first = name.split(/[.,\s]/)[0]!.replace(/[^\p{L}\p{N}]/gu, "");
  if (!first) return text;
  const source = `${first}(?:[.]\\p{L}{2,3})?`;
  const out = text
    .replace(new RegExp(`^${source}(?:\\s+(?:bezmaksas\\s+)?priekšskatījums)?\\s*[:·]\\s+`, "iu"), "")
    .replace(new RegExp(`\\s+${source}\\s+priekšskatījumā`, "iu"), "")
    .trim();
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : text;
}

/** Avotu kartītes maketa secībā; «VIN dekodēšana» nav dati par šo auto. */
export function buildCompactCards(input: {
  sources: { data: readonly QuickEvalSourceItem[]; empty: readonly QuickEvalSourceItem[] };
  csdd: CsddFormFields | null;
  tirgus: TirgusFormFields | null;
  ltab: QuickEvalLtabView;
  loading: boolean;
}): CompactCard[] {
  const { data, empty } = input.sources;
  const find = (key: string) => data.find((x) => x.key === key) ?? empty.find((x) => x.key === key);
  const auctions: CompactCard[] = [];
  const countries: CompactCard[] = [];
  const small: CompactCard[] = [];
  const listing: CompactCard[] = [];
  for (const x of data) {
    if (x.key === "csdd" || x.key === "ltab" || x.key === "vin_decode") continue;
    if (x.key === "listing") listing.push(listingCard(x, input.tirgus));
    else if (x.row?.auctions?.length) auctions.push(auctionCard(x));
    else if (vinScanV4BlockOf(x.key) === "arvalstu") countries.push(countryCard(x));
    else small.push({ key: x.key, kind: "small", tone: x.tone, title: x.title, right: "", lines: [{ v: clip(withoutSourceName(x.sub, x.title), 90) }] });
  }
  auctions.sort((a, b) => (parseDateLoose(b.right) ?? 0) - (parseDateLoose(a.right) ?? 0));
  const without = empty.filter((x) => x.key !== "ltab" && x.key !== "csdd");
  const failed = without.filter((x) => x.tone === "bad");
  const names = (failed.length ? failed : without).map((x) => x.title.split(/ · |, | \(/)[0]!);
  return [
    csddCard(data.find((x) => x.key === "csdd"), empty.find((x) => x.key === "csdd"), input.csdd, input.loading),
    ...auctions,
    ...listing,
    ...countries,
    ...small,
    ltabCard(find("ltab"), input.ltab),
    ...(without.length && !input.loading
      ? [{ key: "tuksie", kind: "small", tone: failed.length ? "bad" : "none", title: "Bez datiem", right: String(without.length), lines: [{ v: clip(`${failed.length ? "Neatbild: " : ""}${[...new Set(names)].slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""}`, 90) }] } satisfies CompactCard]
      : []),
  ];
}

/** Nobraukuma tabulas rindas: jaunākie augšā; krituma rinda vienmēr redzama, arī ja rādījumu ir daudz. */
export function mileageTableRows(points: readonly QuickEvalMileagePoint[], drops: readonly QuickEvalMileageDrop[], max: number): Array<{ point: QuickEvalMileagePoint; drop: number }> {
  const same = (a: QuickEvalMileagePoint, b: QuickEvalMileagePoint) => a.t === b.t && a.km === b.km;
  const all = [...points].reverse().map((point) => ({ point, drop: drops.find((d) => same(d.to, point))?.km ?? 0 }));
  if (all.length <= max) return all;
  const keep = new Set(all.filter((r) => r.drop));
  for (const r of all) if (keep.size < max) keep.add(r);
  return all.filter((r) => keep.has(r));
}

/** Režģa vieta: rinda, kolonna (no 1), rindu un kolonnu skaits. */
export type CardArea = { row: number; col: number; rows: number; cols: number };
export type CardLayout = Record<string, { desk: CardArea; phone: CardArea }>;
type LayoutCard = Pick<CompactCard, "key" | "kind">;

/** `n` kartītes vienā `width` kolonnu joslā bez atlikuma (platākās pirmās). */
function spread(n: number, width: number): number[] {
  return Array.from({ length: n }, (_, i) => Math.floor(width / n) + (i < width % n ? 1 : 0));
}

/**
 * Kartīšu izkārtojums bez tukšumiem (Nils 01.01.2027): datorā 12 kolonnas, telefonā 6.
 * CSDD un izsole ir divas rindas augstas, pārējās aizpilda vietu blakus; kas neietilpst, izstiepjas pilnās rindās zem tām.
 * `mileageKey` - nobraukuma kartīte, kas avotu sarakstā nav.
 */
export function layoutCompactCards(cards: readonly LayoutCard[], mileageKey = "nobraukums"): CardLayout {
  const out: CardLayout = {};
  const put = (view: "desk" | "phone", key: string, row: number, col: number, rows: number, cols: number) => {
    out[key] = { ...out[key], [view]: { row, col, rows, cols } } as CardLayout[string];
  };
  const fillRow = (view: "desk" | "phone", list: readonly LayoutCard[], row: number, col: number, width: number) => {
    let at = col;
    spread(list.length, width).forEach((w, i) => {
      put(view, list[i]!.key, row, at, 1, w);
      at += w;
    });
  };
  const csdd = cards.filter((c) => c.kind === "csdd");
  const auctions = cards.filter((c) => c.kind === "auction");
  const listing = cards.filter((c) => c.kind === "listing");
  const small = cards.filter((c) => c.kind === "small");
  const km: LayoutCard = { key: mileageKey, kind: "listing" };

  // Dators: ne vairāk kā trīs augstās, lai blakus paliek kolonna nobraukumam.
  const tall = [...csdd, ...auctions.slice(0, 2)];
  const rest = [km, ...listing, ...auctions.slice(2), ...cards.filter((c) => c.kind === "country"), ...small];
  const free = 4 - tall.length;
  if (rest.length <= free) fillRow("desk", [...tall, ...rest], 1, 1, 12);
  else {
    const second = rest.slice(free, free * 2);
    let left = rest.slice(free * 2);
    // Dažas liekas mazās kartītes vēl ietilpst otrajā rindā (katrai vismaz 2 kolonnas) - atsevišķas rindas nevajag.
    if (left.length && [...second, ...left].every((c) => c.kind === "small") && (second.length + left.length) * 2 <= free * 3) {
      second.push(...left);
      left = [];
    }
    const asDrawn = second.length === free && tall.length === 2; // maketa secība: CSDD, nobraukums, izsole, sludinājums
    const cols = asDrawn ? [1, 7] : tall.map((_, i) => 1 + i * 3);
    tall.forEach((c, i) => put("desk", c.key, 1, cols[i]!, 2, 3));
    if (asDrawn) for (const [row, list] of [[1, rest.slice(0, free)], [2, second]] as const) list.forEach((c, i) => put("desk", c.key, row, [4, 10][i]!, 1, 3));
    else {
      const start = 1 + tall.length * 3;
      fillRow("desk", rest.slice(0, free), 1, start, free * 3);
      fillRow("desk", second, 2, start, free * 3);
    }
    const perRow = left.every((c) => c.kind === "small") ? 6 : 4;
    let from = 0;
    spread(Math.ceil(left.length / perRow), left.length).forEach((n, i) => {
      fillRow("desk", left.slice(from, from + n), 3 + i, 1, 12);
      from += n;
    });
  }

  // Telefons: blakus CSDD divas kartītes, izsoles pilnā platumā, pārējās pa divām; nepāra pēdējā - pilnā platumā.
  const phone = rest.filter((c) => c.kind !== "auction");
  const side = phone.slice(0, 2);
  csdd.forEach((c) => put("phone", c.key, 1, 1, side.length, 3));
  side.forEach((c, i) => put("phone", c.key, i + 1, csdd.length ? 4 : 1, 1, csdd.length ? 3 : 6));
  let row = side.length + 1;
  for (const c of auctions) put("phone", c.key, row++, 1, 1, 6);
  for (let i = side.length; i < phone.length; i += 2) fillRow("phone", phone.slice(i, i + 2), row++, 1, 6);
  return out;
}
