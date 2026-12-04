/**
 * Dīlera PDF «Signāli ārpus dīlera datiem» (Nils 27.11) - persistences lauks pasūtījuma workspace.
 * Bez citu moduļu importa, lai admin-source-blocks hidratācija neieiet ciklā.
 * Vecie pasūtījumi bez lauka paliek `undefined` (nekāda migrācija, sadaļa izslēgta).
 */

/** Signālu tipi - viens ieraksts uz tipu neatkarīgi no avotu skaita. Secība = PDF secība. */
export const DEALER_SIGNAL_KINDS = [
  "mileage_mismatch",
  "special_status",
  "incidents",
  "us_history",
  "auction_photos",
  "archive_photos",
  "foreign_registry",
  "extra_history",
] as const;
export type DealerSignalKind = (typeof DEALER_SIGNAL_KINDS)[number];

/**
 * Brīvs admina ieraksts (Nils 01.12, B13): paša nosaukums + teksts, var būt vairāki. Automātika tos neveido
 * un «Pārģenerēt no datiem» neizdzēš. Atšķir pēc `id`.
 */
export const DEALER_SIGNAL_CUSTOM_KIND = "custom" as const;
export type DealerSignalItemKind = DealerSignalKind | typeof DEALER_SIGNAL_CUSTOM_KIND;
/** Cik brīvu ierakstu drīkst būt vienā pasūtījumā. */
export const DEALER_SIGNAL_CUSTOM_MAX = 12;
export const DEALER_SIGNAL_TITLE_MAX = 80;

export type DealerSignalItem = {
  /** Signāla tips; `custom` - brīvs admina ieraksts ar `id`. */
  kind: DealerSignalItemKind;
  /** Tikai `custom`: unikāls ieraksta identifikators. */
  id?: string;
  /**
   * Admina labotais nosaukums (LV, Nils 01.12). Tukšs = standarta nosaukums klienta valodā.
   * `custom` ierakstam - tā vienīgais nosaukums.
   */
  title?: string;
  /** Labotā nosaukuma AI tulkojums (kā `tr` tekstam); derīgs, kamēr `src` sakrīt ar pašreizējo `title`. */
  trTitle?: DealerSignalTranslations;
  /** Ķeksis: vai rinda nonāk PDF. */
  checked: boolean;
  /** Admina labots secinājums (LV). Tukšs = standarta teksts klienta valodā. */
  text?: string;
  /**
   * Labotā teksta AI tulkojums (Nils 27.11): ko admins redzēja priekšskatā, tas nonāk PDF.
   * Derīgs tikai, kamēr `src` sakrīt ar pašreizējo `text`.
   */
  tr?: DealerSignalTranslations;
  /**
   * Admina pievienots ar «+ Pievienot signālu» (Nils 27.11), arī ja automātika to neatrada.
   * «Pārģenerēt no datiem» manuālos neizdzēš.
   */
  manual?: true;
  /**
   * Admina izvēlētā krāsa (Nils 27.11): sarkans / oranžs / parasts. Nav - noklusējums pēc tipa.
   * «Pārģenerēt no datiem» to saglabā.
   */
  tone?: DealerSignalTone;
  /**
   * Tikai `special_status` (Nils 29.11): konkrētais statusa veids no avota datiem (totālā bojāeja, zādzība,
   * līzings u.c.). Nav - veids nav zināms (neitrāls oranžs formulējums, bez pārspīlējuma).
   */
  variant?: DealerSignalStatusVariant;
  /**
   * Tikai `auction_photos` / `archive_photos` (Nils 02.12): aptuvenais pieejamo bilžu skaits no datiem
   * (izsoļu arhīvs, maksas atskaišu priekšskati). Seko datiem kā `variant`; standarta tekstā «~14 foto».
   */
  photos?: number;
};

/** Signāli, kuru standarta tekstā var būt aptuvenais bilžu skaits. */
export const DEALER_SIGNAL_PHOTO_KINDS = ["auction_photos", "archive_photos"] as const;
export type DealerSignalPhotoKind = (typeof DEALER_SIGNAL_PHOTO_KINDS)[number];

export function isDealerSignalPhotoKind(v: unknown): v is DealerSignalPhotoKind {
  return v === "auction_photos" || v === "archive_photos";
}

/** Bilžu skaits: vesels pozitīvs skaitlis (līdz 9999) vai `undefined`. */
export function normalizeDealerSignalPhotoCount(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 1) return undefined;
  return Math.min(Math.floor(n), 9999);
}

/**
 * Īpašā statusa veidi (Nils 29.11): ne visi vienādi smagi. Nosaka tikai pēc pozitīva avota ieraksta,
 * nekad neizdomā. `other` - avots nosauc statusu, kas neietilpst pārējos (piem. lemon, krusa, ugunsgrēks).
 */
export const DEALER_SIGNAL_STATUS_VARIANTS = [
  "total_loss",
  "rebuilt",
  "flood",
  "theft",
  "commercial",
  "other",
  "unknown",
  "leasing",
  "lien",
] as const;
export type DealerSignalStatusVariant = (typeof DEALER_SIGNAL_STATUS_VARIANTS)[number];
const VARIANT_SET = new Set<string>(DEALER_SIGNAL_STATUS_VARIANTS);

export function isDealerSignalStatusVariant(v: unknown): v is DealerSignalStatusVariant {
  return typeof v === "string" && VARIANT_SET.has(v);
}

/** Signāla krāsa PDF un priekšskatā (Nils 29.11: arī zils). Secība = admina apļu secība. */
export const DEALER_SIGNAL_TONES = ["red", "orange", "blue", "green", "neutral"] as const;
export type DealerSignalTone = (typeof DEALER_SIGNAL_TONES)[number];
const TONE_SET = new Set<string>(DEALER_SIGNAL_TONES);

export function isDealerSignalTone(v: unknown): v is DealerSignalTone {
  return typeof v === "string" && TONE_SET.has(v);
}

export const DEALER_SIGNAL_TR_LANGS = ["en", "ru", "de"] as const;
export type DealerSignalTrLang = (typeof DEALER_SIGNAL_TR_LANGS)[number];
export type DealerSignalTranslations = Partial<Record<DealerSignalTrLang, { src: string; text: string }>>;

export type DealerSignalsState = {
  /**
   * «Ir PDF». Nils 29.11: pasūtījumam bez saglabāta stāvokļa sadaļa ir ieslēgta pēc noklusējuma
   * (sk. `dealerSignalsEffective`); admina izslēgtais slēdzis paliek izslēgts.
   */
  enabled: boolean;
  items: DealerSignalItem[];
  /**
   * Tipi, kas bija datos, kad admins pēdējo reizi labojis (Nils 29.11). Jauni atrastie tipi (ne šajā sarakstā)
   * pievienojas automātiski ar ķeksi; admina noņemtie / izmainītie netiek pārrakstīti.
   * Nav - vecie ieraksti: zināmi ir tie, kas jau ir `items`.
   */
  known?: DealerSignalKind[];
};

const KIND_SET = new Set<string>(DEALER_SIGNAL_KINDS);

export function isDealerSignalKind(v: unknown): v is DealerSignalKind {
  return typeof v === "string" && KIND_SET.has(v);
}

const CUSTOM_ID_RE = /^[a-z0-9_-]{1,40}$/i;

/** Ieraksta atslēga: tips standarta signālam, `custom:<id>` brīvajam. Unikāla stāvoklī. */
export function dealerSignalItemKey(item: Pick<DealerSignalItem, "kind" | "id">): string {
  return item.kind === DEALER_SIGNAL_CUSTOM_KIND ? `${DEALER_SIGNAL_CUSTOM_KIND}:${item.id ?? ""}` : item.kind;
}

export const DEALER_SIGNAL_TEXT_MAX = 300;

/** Tīrs stāvoklis: zināmie tipi, viens uz tipu, kanoniskā secībā. Nederīgs -> `undefined`. */
export function parseDealerSignals(raw: unknown): DealerSignalsState | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const byKind = new Map<DealerSignalKind, DealerSignalItem>();
  const custom: DealerSignalItem[] = [];
  for (const it of Array.isArray(rec.items) ? rec.items : []) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    const text = typeof r.text === "string" ? r.text.trim().slice(0, DEALER_SIGNAL_TEXT_MAX) : "";
    const tr = text ? parseTranslations(r.tr) : undefined;
    const title = typeof r.title === "string" ? r.title.trim().slice(0, DEALER_SIGNAL_TITLE_MAX) : "";
    const trTitle = title ? parseTranslations(r.trTitle) : undefined;
    const common = {
      checked: r.checked === true,
      ...(title ? { title } : {}),
      ...(trTitle ? { trTitle } : {}),
      ...(text ? { text } : {}),
      ...(tr ? { tr } : {}),
      ...(isDealerSignalTone(r.tone) ? { tone: r.tone } : {}),
    };
    if (r.kind === DEALER_SIGNAL_CUSTOM_KIND) {
      const id = typeof r.id === "string" ? r.id.trim() : "";
      if (!CUSTOM_ID_RE.test(id) || custom.some((c) => c.id === id) || custom.length >= DEALER_SIGNAL_CUSTOM_MAX) continue;
      custom.push({ kind: DEALER_SIGNAL_CUSTOM_KIND, id, manual: true, ...common });
      continue;
    }
    if (!isDealerSignalKind(r.kind) || byKind.has(r.kind)) continue;
    byKind.set(r.kind, {
      kind: r.kind,
      checked: r.checked === true,
      ...(title ? { title } : {}),
      ...(trTitle ? { trTitle } : {}),
      ...(text ? { text } : {}),
      ...(tr ? { tr } : {}),
      ...(r.manual === true ? { manual: true as const } : {}),
      ...(isDealerSignalTone(r.tone) ? { tone: r.tone } : {}),
      ...(r.kind === "special_status" && isDealerSignalStatusVariant(r.variant) ? { variant: r.variant } : {}),
      ...(isDealerSignalPhotoKind(r.kind) && normalizeDealerSignalPhotoCount(r.photos) ? { photos: normalizeDealerSignalPhotoCount(r.photos) } : {}),
    });
  }
  const knownRaw = Array.isArray(rec.known) ? new Set(rec.known.filter(isDealerSignalKind)) : null;
  return {
    enabled: rec.enabled === true,
    items: [...DEALER_SIGNAL_KINDS.filter((k) => byKind.has(k)).map((k) => byKind.get(k)!), ...custom],
    ...(knownRaw ? { known: DEALER_SIGNAL_KINDS.filter((k) => knownRaw.has(k)) } : {}),
  };
}

function parseTranslations(raw: unknown): DealerSignalTranslations | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const out: DealerSignalTranslations = {};
  for (const lang of DEALER_SIGNAL_TR_LANGS) {
    const v = rec[lang];
    if (!v || typeof v !== "object") continue;
    const e = v as Record<string, unknown>;
    const src = typeof e.src === "string" ? e.src.trim().slice(0, DEALER_SIGNAL_TEXT_MAX) : "";
    const text = typeof e.text === "string" ? e.text.trim().slice(0, DEALER_SIGNAL_TEXT_MAX * 2) : "";
    if (src && text) out[lang] = { src, text };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Persistences lauks - tikai ja stāvoklis ir, lai esošie melnraksti paliek neskarti. */
export function dealerSignalsSnapshotField(
  state: DealerSignalsState | null | undefined,
): { dealerSignals?: DealerSignalsState } {
  return state != null ? { dealerSignals: state } : {};
}
