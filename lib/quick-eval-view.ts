import { buildCheckcarVinReportUrl, CHECKCAR_VIN_HOME_URL, normalizeVinForServiceUrls } from "@/lib/admin-vin-urls";
import { answerHasOwnText } from "@/lib/listing-peek-answer";
import { LISTING_PEEK_CLOSED_REASON_LABEL } from "@/lib/listing-peek-closed-reason";
import type { ListingPeekLibrary } from "@/lib/listing-peek-library";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";
import { quickEvalAutoView, type QuickEvalAutoStatus, type QuickEvalAutoView } from "@/lib/quick-eval-auto-core";
import { buildSourceCards, csddCardFacts, type CardTone, type QuickEvalCardInput, type SourceCardModel } from "@/lib/quick-eval-cards";
import type { QuickEvalDoc } from "@/lib/quick-eval-store";
import {
  buildQuickEvalMileagePoints,
  type QuickEvalMileageDrop,
  type QuickEvalMileagePoint,
  type QuickEvalLtabView,
  type QuickEvalProblemLine,
  type QuickEvalSignal,
  quickEvalHasInspectionData,
  QUICK_EVAL_COMMENT_VERSION,
} from "@/lib/quick-eval-summary";
import { buildQuickEvalV4View, prettyVehicleTitle, quickEvalMileageReadings, quickEvalVehicleName, type QuickEvalV4Row, type QuickEvalV4View } from "@/lib/quick-eval-v4";
import { buildVinScanV4Layout, vinScanV4Notice } from "@/lib/vin-scan/v4-view";

/** Ātro vērtējumu saraksta un lapas skats no saglabātajiem datiem (tīra loģika, bez tīkla). */

export type QuickEvalDataState = "loading" | "removed" | "ready" | "empty";

export const QUICK_EVAL_DATA_LABEL: Record<QuickEvalDataState, string> = {
  loading: "Dati ielasās",
  removed: "Sludinājums izņemts",
  ready: "Dati gatavi",
  empty: "Nav datu",
};

type PeekLike = Pick<ListingPeekEntry, "vin">;
type VinScanView = { at: string; indicators: NonNullable<QuickEvalDoc["vinScan"]>["indicators"] } | null;

export type QuickEvalBasics = {
  title: string;
  year: string;
  vin: string;
  plate: string;
  input: QuickEvalCardInput | null;
  cards: SourceCardModel[];
  v4: QuickEvalV4View;
  points: QuickEvalMileagePoint[];
  /** Ir apskašu dati (citādi «tehniskās apskates vēsturē ir pazīmes» nedrīkst teikt). */
  hasInspections: boolean;
  autoView: QuickEvalAutoView;
  state: QuickEvalDataState;
  /** Ir no kā rakstīt komentāru: kaut viens avots ar datiem vai vismaz zināms modelis. */
  hasBasis: boolean;
};

export function quickEvalBasics(args: {
  peek: PeekLike;
  doc: QuickEvalDoc | null;
  listingUrl: string;
  /** Ar kopīgo VIN SCAN kešu papildinātais skats; sarakstā - tikai paša vērtējuma. */
  vinScan?: VinScanView;
  now: number;
}): QuickEvalBasics {
  const { peek, doc, listingUrl, now } = args;
  const blocks = doc?.sourceBlocks ?? null;
  const parts = (doc?.seed?.parts ?? {}) as Record<string, string | undefined>;
  const vin = doc?.vin || peek.vin || "";
  const input: QuickEvalCardInput | null = blocks
    ? {
        blocks,
        parts,
        sourceAt: doc?.sourceAt ?? {},
        seedAt: doc?.seed?.at ?? null,
        peekVin: peek.vin ?? "",
        listingUrl,
        ltab: doc?.ltab ?? null,
        ccVinCount: doc?.ccVin?.count ?? null,
        now,
      }
    : null;
  const cards = input ? buildSourceCards(input) : [];
  const v4 = buildQuickEvalV4View({
    blocks,
    parts,
    sourceAt: doc?.sourceAt ?? {},
    seedAt: doc?.seed?.at ?? null,
    listingUrl,
    vinScan: args.vinScan === undefined ? (doc?.vinScan ?? null) : args.vinScan,
    ccVin: doc?.ccVin ?? null,
    ccVinUrl: buildCheckcarVinReportUrl(normalizeVinForServiceUrls(vin)) ?? CHECKCAR_VIN_HOME_URL,
  });
  const csdd = blocks ? csddCardFacts(blocks.csdd, peek.vin ?? "", now) : [];
  const fact = (label: string) => csdd.find((f) => f.label === label)?.value ?? "";
  const plateVin = fact("Reģ. nr. · VIN").replace(/ \(VIN.*$/, "").split(" · ")[0]?.trim() ?? "";
  const autoView = quickEvalAutoView(doc?.auto ?? null, now);
  const sources = quickEvalSources(cards, v4.rows);
  const history = sources.data.some((d) => !NOT_HISTORY.has(d.key));
  const points = buildQuickEvalMileagePoints(quickEvalMileageReadings(v4.rows, blocks?.csdd.mileageHistory ?? []));
  // Vispirms paša vērtējuma avoti: kopīgo VIN SCAN kešu saraksts neredz, un nosaukums abās vietās nedrīkst atšķirties.
  const ownName = quickEvalVehicleName({ csdd: blocks?.csdd, rows: doc?.vinScan?.indicators ?? [], listingUrl });
  const name = ownName.from && ownName.from !== "make" ? ownName : v4;
  return {
    title: prettyVehicleTitle(name.title) || hostOf(listingUrl) || "Auto",
    year: fact("Izlaiduma gads") || name.year || v4.year,
    vin,
    plate: plateVin.length === 17 ? "" : plateVin,
    input,
    cards,
    v4,
    points,
    hasInspections: quickEvalHasInspectionData(points, blocks?.csdd),
    autoView,
    state: doc?.summary?.listingRemoved ? "removed" : autoView === "running" ? "loading" : history ? "ready" : "empty",
    hasBasis: history || (name === ownName ? true : v4.named),
  };
}

/** VIN dekodēšana un markas atsaukumi atbild vienmēr - tie vēl nav dati par šo auto. */
const NOT_HISTORY = new Set(["vin_decode", "eu_safety_gate"]);

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ── Avoti ─────────────────────────────────────────────────────────────

export type QuickEvalSourceItem = {
  key: string;
  title: string;
  /** Viena rinda: galvenais atradums vai kāpēc datu nav. */
  sub: string;
  at: string | null;
  tone: CardTone;
  link: string | null;
  facts: SourceCardModel["facts"];
  more: string;
  /** Seed daļa «Ielasīt vēlreiz». */
  retry: string | null;
  /** Pilnā VIN SCAN rinda (izsoles, foto, apskates). */
  row: QuickEvalV4Row | null;
};

/** Ātrā vērtējuma kartītes un v4 rindas, kas ir viens un tas pats avots. */
const CARD_ROW: Record<string, string> = { listing: "listing_history", csdd: "csdd" };

/** Visi avoti vienā sarakstā: vispirms ar datiem, atsevišķi bez datiem. Avots abās vietās neparādās. */
export function quickEvalSources(cards: readonly SourceCardModel[], rows: readonly QuickEvalV4Row[]): { data: QuickEvalSourceItem[]; empty: QuickEvalSourceItem[] } {
  const data: QuickEvalSourceItem[] = [];
  const empty: QuickEvalSourceItem[] = [];
  const layout = buildVinScanV4Layout(rows);
  const found = [...(layout.csdd ? [layout.csdd] : []), ...layout.groups.flatMap((g) => g.items)];
  const used = new Set<string>();
  for (const c of cards) {
    const rowId = CARD_ROW[c.id] ?? c.id;
    const row = found.find((r) => r.id === rowId) ?? null;
    used.add(rowId);
    const item: QuickEvalSourceItem = {
      key: c.id,
      title: c.title,
      sub: c.facts.length ? c.facts.slice(0, 2).map((f) => `${f.label}: ${f.value}`).join(" · ") : row ? row.summary : c.message || "Nav datu",
      at: c.fetchedAt,
      tone: c.facts.length ? c.tone : row ? "ok" : c.tone,
      link: c.link,
      facts: c.facts,
      more: c.message ?? "",
      retry: c.retryPart,
      row,
    };
    (c.facts.length || row ? data : empty).push(item);
  }
  const fromRow = (r: QuickEvalV4Row, sub: string, tone: CardTone): QuickEvalSourceItem => ({
    key: r.id,
    title: r.label,
    sub,
    at: r.scannedAt ?? null,
    tone,
    link: r.openUrl || null,
    facts: [],
    more: "",
    retry: "vin_scan",
    row: r,
  });
  for (const r of found) if (!used.has(r.id)) data.push(fromRow(r, r.summary, "ok"));
  for (const r of [...layout.errors, ...layout.pending, ...layout.empty]) {
    if (used.has(r.id)) continue;
    const n = vinScanV4Notice(r);
    empty.push(fromRow(r, [n.status, n.detail].filter(Boolean).join(" · "), n.error ? "bad" : "none"));
  }
  return { data, empty };
}

// ── Signālu rindas ────────────────────────────────────────────────────

const SHORT_TITLE: Record<string, string> = {
  mileage_drop: "Nobraukums nesakrīt",
  ltab_claims: "Negadījums",
  model_problems: "Modeļa vājās vietas",
  foreign_history: "Ievests no ārvalstīm",
  mileage_sparse: "Maz nobraukuma rādījumu",
  long_on_sale: "Ilgi pārdošanā",
  archive_material: "Arhīvā ir agrāki materiāli",
  no_lv_registry: "Nav Latvijas reģistra datu",
};

const km = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km`;

/** Rindas nosaukums un vērtība labajā pusē. Km un datumus redz tikai operators; ar roku labotu nosaukumu nemaina. */
export function quickEvalSignalRow(
  sig: QuickEvalSignal,
  ctx: { drops: readonly QuickEvalMileageDrop[]; ltab: QuickEvalLtabView; problems: readonly QuickEvalProblemLine[] },
): { title: string; value: string } {
  const title = sig.edited ? sig.title : (SHORT_TITLE[sig.id] ?? sig.title);
  if (sig.id === "mileage_drop") {
    const worst = Math.max(0, ...ctx.drops.map((d) => d.km));
    return { title, value: worst ? `-${km(worst)}` : "" };
  }
  if (sig.id === "ltab_claims") {
    const n = ctx.ltab.events.length;
    return { title: !sig.edited && n > 1 ? "Negadījumi" : title, value: n > 1 ? `${n}` : (ctx.ltab.events[0]?.date ?? "") };
  }
  if (sig.id === "model_problems") {
    const nodes = [...new Set(ctx.problems.filter((p) => p.node === "engine" || p.node === "gearbox").map((p) => (p.node === "engine" ? "dzinējs" : "kārba")))].join(", ");
    return { title, value: nodes.charAt(0).toUpperCase() + nodes.slice(1) };
  }
  if (sig.id === "no_data") return { title, value: "0 rādījumu" };
  return { title, value: "" };
}

// ── Saraksts ──────────────────────────────────────────────────────────

/** Cik ilgi klients gaida: «4 min», «31 h», «3 d». */
export function quickEvalWaiting(createdAt: string, now: number): string {
  const ms = now - Date.parse(createdAt);
  if (!Number.isFinite(ms)) return "";
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 72 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

/** Saraksta augša: cik klientu gaida un cik ilgi gaida vecākais neatbildētais. */
export function quickEvalWaitingSummary(open: readonly Pick<ListingPeekEntry, "createdAt">[], now: number): string {
  const times = open.map((e) => Date.parse(e.createdAt)).filter(Number.isFinite);
  const late = times.filter((t) => now - t >= 24 * 3600_000).length;
  return [
    `${open.length} gaida atbildi`,
    ...(times.length ? [`visilgāk ${quickEvalWaiting(new Date(Math.min(...times)).toISOString(), now)}`] : []),
    ...(late ? [`ilgāk par 24 h: ${late}`] : []),
  ].join(" · ");
}

const BOUGHT: Record<string, string> = {
  "PROVIN AUDITS": "Nopirka AUDITU",
  "PROVIN MINI": "Nopirka MINI",
  "Dīlera dati": "Nopirka dīlera datus",
};

export function quickEvalBoughtLabel(product: string | null | undefined): string {
  return (product && BOUGHT[product]) || "Pārnests uz pasūtījumu";
}

export type QuickEvalListRow = {
  id: string;
  title: string;
  vin: string;
  sub: string;
  end: string;
  dot: "ok" | "warn" | "muted";
  group: "answer" | "loading" | "";
  status: ListingPeekEntry["status"];
  phone: string;
  listingUrl: string;
  /** Atbilde nosūtīta (pabeigt drīkst uzreiz; citādi vajag iemeslu). */
  answered: boolean;
  /** Pēc 3 dienām bez pirkuma: sarakstā un vērtējumā parādās «Atgādināt». */
  remind: boolean;
};

export function quickEvalListRow(args: {
  peek: ListingPeekEntry;
  basics: Pick<QuickEvalBasics, "title" | "vin" | "plate" | "state">;
  listingUrl: string;
  /** Pasūtījuma produkts, ja vērtējums pārnests uz apmaksātu pasūtījumu. */
  bought: string | null;
  exported: boolean;
  /** Ir nenosūtīts komentāra melnraksts (sk. `quickEvalDraft`). */
  hasDraft?: boolean;
  /** Pagājušas 3 dienas pēc atbildes, nekas nav nopirkts, atgādinājums vēl nebija. */
  remind?: boolean;
  now: number;
}): QuickEvalListRow {
  const { peek, basics } = args;
  const open = peek.status === "new" || peek.status === "in_progress";
  const via = peek.commentSentAt ? (peek.commentVia === "whatsapp" ? "WhatsApp" : "E-pasts") : peek.closedReason ? LISTING_PEEK_CLOSED_REASON_LABEL[peek.closedReason] : "Bez atbildes";
  const channel = peek.phone ? "E-pasts, WhatsApp" : "E-pasts";
  const sub = args.exported
    ? quickEvalBoughtLabel(args.bought) + (peek.commentSentAt ? ` · ${via}` : "")
    : open
      ? `${args.hasDraft ? "Melnraksts · " : ""}${QUICK_EVAL_DATA_LABEL[basics.state]} · ${channel}`
      : peek.status === "rejected"
        ? "Noraidīts"
        : `Atbildēts · ${via}${args.remind ? " · Var atgādināt" : ""}`;
  return {
    id: peek.id,
    title: basics.title,
    vin: basics.vin,
    sub,
    end: open ? quickEvalWaiting(peek.createdAt, args.now) : dayLv(peek.commentSentAt || peek.createdAt),
    dot: args.exported ? "ok" : !open || basics.state === "loading" ? "muted" : basics.state === "ready" ? "ok" : "warn",
    group: open ? (basics.state === "loading" ? "loading" : "answer") : "",
    status: peek.status,
    phone: peek.phone,
    listingUrl: args.listingUrl,
    answered: Boolean(peek.commentSentAt),
    remind: Boolean(args.remind),
  };
}

function dayLv(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit" }) : "";
}

/** Gaidošie: vecākais augšā; pārējie: jaunākais augšā. */
export function sortQuickEvalPeeks<T extends Pick<ListingPeekEntry, "status" | "createdAt">>(rows: readonly T[]): T[] {
  const open = (r: T) => r.status === "new" || r.status === "in_progress";
  return [...rows].sort((a, b) => {
    if (open(a) !== open(b)) return open(a) ? -1 : 1;
    const d = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return open(a) ? d : -d;
  });
}

// ── Automātika ────────────────────────────────────────────────────────

export const QUICK_EVAL_STEPS = [
  ["plate_vin", "Numurs un VIN"],
  ["free_sources", "Bezmaksas avoti"],
  ["vin_scan", "VIN SCAN"],
  ["auctions", "Izsoles"],
  ["previews", "Priekšskati"],
  ["ecsdd", "e.csdd"],
  ["ltab", "LTAB"],
  ["analysis", "Analīze"],
] as const;

export function quickEvalStepsDone(status: QuickEvalAutoStatus | null | undefined): number {
  return QUICK_EVAL_STEPS.filter(([id]) => {
    const st = status?.steps[id]?.state;
    return st && st !== "running";
  }).length;
}

/**
 * Nenosūtītais komentāra teksts, ko turpināt: lapas pašsaglabātais (`summary.comment`, arī vecie ieraksti ar `summary_save`)
 * vai asistenta melnraksts (`commentDraft`) - jaunākais uzvar. Šablona sākumteksts nav melnraksts, tāpat teksts, kurā
 * ir tikai standarta piedāvājuma rindkopa (01.01.2027: saraksts rādīja «Melnraksts», bet lauks bija tukšs). Nosūtītu tekstu neņem.
 */
export function quickEvalDraft(
  peek: Pick<ListingPeekEntry, "commentSentAt" | "commentDraft" | "commentDraftAt">,
  stored: { text: string; source: string; at: string } | null | undefined,
  lib: ListingPeekLibrary,
): { text: string; source: "ai" | "manual"; at: string } | null {
  const sentAt = Date.parse(peek.commentSentAt ?? "");
  const own = stored && stored.source !== "template" && answerHasOwnText(stored.text, lib) ? stored : null;
  if (own && Number.isFinite(sentAt) && Date.parse(own.at) <= sentAt) return null;
  const draft = peek.commentDraft && answerHasOwnText(peek.commentDraft, lib) ? peek.commentDraft : "";
  const draftNewer = draft && (!own || Date.parse(peek.commentDraftAt ?? "") > Date.parse(own.at));
  if (draftNewer) return { text: peek.commentDraft!, source: "manual", at: peek.commentDraftAt ?? "" };
  return own ? { text: own.text, source: own.source === "ai" ? "ai" : "manual", at: own.at } : null;
}

const COMMENT_IN_FLIGHT_MS = 3 * 60_000;
const COMMENT_AI_RETRY_MS = 60 * 60_000;
const COMMENT_MAX_TRIES = 3;

/**
 * Vai automātikai jāraksta komentārs (Nils 01.01.2027: atverot vērtējumu, tam jau jābūt - arī bez CSDD datiem).
 * `due` - jāraksta, `running` - tikko iesākts, `no` - nevajag vai tekstam jau pieskāries cilvēks.
 */
export function quickEvalCommentTask(args: {
  peek: Pick<ListingPeekEntry, "status" | "commentSentAt" | "commentDraft" | "commentDraftAt">;
  doc: Pick<QuickEvalDoc, "summary"> | null;
  basics: Pick<QuickEvalBasics, "state" | "hasBasis" | "cards">;
  library: ListingPeekLibrary;
  hasAi: boolean;
  now: number;
}): "due" | "running" | "no" {
  const { peek, doc, basics, library, now } = args;
  if (!doc || peek.commentSentAt || (peek.status !== "new" && peek.status !== "in_progress")) return "no";
  if (basics.state === "loading" || basics.state === "removed" || !basics.hasBasis) return "no";
  if (peek.commentDraft && answerHasOwnText(peek.commentDraft, library)) return "no";
  const text = doc.summary?.comment;
  const mark = doc.summary?.commentAuto;
  const age = mark ? now - Date.parse(mark.at) : Infinity;
  if (!text || !answerHasOwnText(text.text, library)) return !mark ? "due" : age < COMMENT_IN_FLIGHT_MS ? "running" : mark.tries < COMMENT_MAX_TRIES ? "due" : "no";
  // Cits laiks nekā automātikas zīmei: tekstu labojis vai ģenerējis operators.
  if (!mark || mark.at !== text.at) return "no";
  if (!mark.csdd && quickEvalHasCsdd(basics)) return "due";
  // Vecāka automātikas versija (vispārīgs teksts): nesūtītu, cilvēka neaiztiktu tekstu uzraksta no jauna vienreiz.
  if ((mark.v ?? 1) < QUICK_EVAL_COMMENT_VERSION) return "due";
  return text.source === "template" && args.hasAi && mark.tries < COMMENT_MAX_TRIES && age > COMMENT_AI_RETRY_MS ? "due" : "no";
}

export function quickEvalHasCsdd(basics: Pick<QuickEvalBasics, "cards">): boolean {
  return basics.cards.some((c) => c.id === "csdd" && c.facts.length > 0);
}
