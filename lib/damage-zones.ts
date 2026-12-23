/**
 * Bojājumu zonas — ielasīšana pēc avota SADALAS, nevis pēc konkrēta VIN detaļu saraksta.
 * Siluets: kreisā/labā × priekšpuse/aizmugure/jumts. Etiķetes: avota teksts kā ir (buferis, durvis, lukturi…).
 */
import {
  buildPanelDamageSilhouetteSvg,
  isDamagePanelId,
  panelsFromOneLabel,
  type DamagePanelId,
} from "@/lib/damage-silhouette-panels";
import { reattachLatvianPdfDiacritics } from "@/lib/pdf-text-normalize";

export type DamageZoneId =
  | "front"
  | "front_left"
  | "front_right"
  | "left"
  | "right"
  | "rear"
  | "rear_left"
  | "rear_right"
  | "roof";

export type DamageZoneHit = {
  id: DamageZoneId;
  label: string;
};

const ZONE_LABEL: Record<DamageZoneId, string> = {
  front: "Priekšpuse",
  front_left: "Kreisā sāna priekšpuse",
  front_right: "Labā sāna priekšpuse",
  left: "Kreisais sāns",
  right: "Labais sāns",
  rear: "Aizmugure",
  rear_left: "Kreisā sāna aizmugure",
  rear_right: "Labā sāna aizmugure",
  roof: "Jumts",
};

const LV_WORD = "A-Za-zĀāČčĒēĢģĪīĶķĻļŅņŠšŪūŽž";
/** JS `\b` nestrādā pēc ā/č/… — tie nav ASCII `\w`. */
const LV_WORD_END = `(?![${LV_WORD}])`;

/** Jauns ieraksts: Labā/Kreisā/Aizmugure/Jumts; Priekšpuse — tikai ja tā nav „sāna priekšpuse”. */
const DAMAGE_AREA_SPLIT_RE = new RegExp(
  `(?=\\s+(?:Lab(?:ā|ais)|Kreis(?:ā|ais)|Aizmugure|Jumts)${LV_WORD_END})|(?<!s[āa]na)(?=\\s+Priekšpuse${LV_WORD_END})|(?:\\s+[-–—•]\\s+)`,
  "i",
);

const ZONE_LIST_HEADING_RE =
  /Boj[āa]jumu\s+zonas?|Boj[āa]t[āa]s\s+(?:deta[ļl]as|zonas)|Boj[āa]t[āa]\s+puse|Fiks[eē]tie\s+boj[āa]jumi/i;

const GROUP_LIST_HEADING_RE = /Deta[ļl]u\s+grupa|Boj[āa]jumu\s+grupas/i;

/** AutoDNA lapas kājene / galvene (LV, EN, LT) - drošības tīkls, ja tā nav izņemta pirms parsēšanas. */
const AUTODNA_PAGE_FOOTER_SRC = String.raw`P[āa]rbaudiet\s+zi[ņn]ojuma|QR[\s-]*(?:kod|code)|Check\s+the\s+authenticity|Patikrinkite\s+ataskaitos|Auto\s+V[ēe]stures\s+Atskaite|Vehicle\s+History\s+Report|(?<![0-9a-z])(?=[0-9a-f-]*[a-f])(?:[0-9a-f]-?){24,}(?![0-9a-z])|(?<![A-Za-zĀāČčĒēĢģĪīĶķĻļŅņŠšŪūŽž])(?:Lapa|Page|Puslapis)\s*\d+(?!\d)`;

/** PDF kājene, CarVertical «līdzīgs ieraksts», mūsu kopsavilkuma virsraksts — nav bojājumu grupa. */
const DAMAGE_META_CUT_RE = new RegExp(
  String.raw`${AUTODNA_PAGE_FOOTER_SRC}|VIN\s*numurs|Ģenerē[sš]anas\s+datums|Derīguma\s+termiņ|"?Boj[āa]jumu"?\s+sadaļas\s+skaidrojums|carVertical|\d+\s+līdzīg[sz]\s+ierakst|līdzīg[sz]\s+ierakst|(?:NEGADĪJUMU\s+VĒSTUR|BOJĀJUMU\s+VĒSTURES\s+KOPSAVILKUM)|Fiks[eē]tie\s+incidenti|datu\s+saskaņotība`,
  "i",
);

const DAMAGE_GROUP_STOP_RE = new RegExp(
  String.raw`Boj[āa]jumu\s+zona|Boj[āa]t[āa]s\s+deta[ļl]as|Valsts|Summa|Rezult[āa]ts|Aptuven|VIN\s*numurs|Ģenerē[sš]anas|līdzīg[sz]\s+ierakst|(?:NEGADĪJUMU\s+VĒSTUR|BOJĀJUMU\s+VĒSTURES\s+KOPSAVILKUM)|Fiks[eē]tie\s+incidenti|${AUTODNA_PAGE_FOOTER_SRC}|\d{1,2}\.\d{4}|$`,
  "i",
);

/** Avota grupas bieži salīmējas bez atdalītāja; pēc daļas/detaļas sākas nākamā. */
const DAMAGE_GROUP_GLUE_RE = new RegExp(
  `(da[ļl]as|deta[ļl]as)(?:\\s+\\d{1,2})?\\s+(?=[A-ZĀČĒĢĪĶĻŅŠŪŽ])`,
  "g",
);

const DAMAGE_LABEL_MAX_LEN = 90;

/** `BuferisAizmugure`, `detaļasĀrējais` - PDF bieži salīmē nākamo birku bez atstarpes. */
const DAMAGE_CAMEL_GLUE_RE = new RegExp(
  `([${LV_WORD}0-9]*[a-zāčēģīķļņšūž0-9])(?=[A-ZĀČĒĢĪĶĻŅŠŪŽ])`,
  "g",
);

const PART_HINT_RE =
  /\/|bufer|durv|luktur|apgaismoj|sp[āa]rns|kapot|p[āa]rsegs|bag[āa]ž|stikl|rest|slieksn|arka|panel|motora/i;

const CATEGORY_CHUNK_RE =
  /\s+(?=(?:Ārēj[āa]s\s+virsb|Ārējais|Virsbūves\s+[āa]rēj|Virsbūves\s+konstrukcij|Transportlīdzekļu|Balstiekārtas|Piekares|Dzesēšanas)\b)/i;

export function unglueDamageLabelText(raw: string): string {
  return raw.replace(DAMAGE_CAMEL_GLUE_RE, "$1 ");
}

export function normalizeDamageLabel(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CANONICAL_ZONE_NORM = new Set(Object.values(ZONE_LABEL).map((l) => normalizeDamageLabel(l)));

export function clipVendorDamageField(raw: string): string {
  let t = reattachLatvianPdfDiacritics(raw).replace(/\s+/g, " ").trim();
  if (!t) return "";
  const cut = t.search(DAMAGE_META_CUT_RE);
  if (cut >= 0) t = t.slice(0, cut);
  t = t.replace(/\b[A-HJ-NPR-Z0-9]{17}\b/g, " ");
  t = unglueDamageLabelText(t.replace(/\s+/g, " ").replace(/[;·,./:\s-]+$/g, "").trim());
  return t.replace(/\s+/g, " ").trim();
}

function isDamageLabelNoise(s: string): boolean {
  const t = s.trim();
  if (t.length < 2 || t.length > DAMAGE_LABEL_MAX_LEN) return true;
  return DAMAGE_META_CUT_RE.test(t) || /^[A-HJ-NPR-Z0-9]{11,17}$/.test(t.replace(/\s/g, ""));
}

export function classifyDamageSegment(seg: string): DamageZoneId[] {
  const t = reattachLatvianPdfDiacritics(seg).replace(/\s+/g, " ").trim().toLowerCase();
  if (!t) return [];
  if (/jumts|virs-?virsb[ūu]ve/.test(t)) return ["roof"];

  const left = /kreis/.test(t);
  const right = new RegExp(`lab(?:ais|[āa])${LV_WORD_END}`).test(t) || /pa\s+labi/.test(t);
  const front = /priek[šs]/.test(t);
  const rear = /aizmugur|bag[āa]žniek/.test(t);

  const cornerFront =
    /s[āa]na\s+priek|priek[šs]ēj[āa]\s+da[ļl]a|priek[šs]ējais\s+sp[āa]rns|lukturis\s+priek/.test(t);
  const cornerRear = /s[āa]na\s+aizmugur|aizmugurēj[āa]\s+da[ļl]a|aizmugurējais\s+sp[āa]rns/.test(t);
  const sidePanel =
    new RegExp(`(?<![${LV_WORD}])(?:puse|s[āa]ns)${LV_WORD_END}`).test(t) && !cornerFront && !cornerRear;

  if (left && (rear || cornerRear)) return ["rear_left"];
  if (right && (rear || cornerRear)) return ["rear_right"];
  if (left && (front || cornerFront) && !sidePanel) return ["front_left"];
  if (right && (front || cornerFront) && !sidePanel) return ["front_right"];
  if (left) return ["left"];
  if (right) return ["right"];
  if (front) return ["front"];
  if (rear) return ["rear"];
  if (/motora\s+p[āa]rsegs/.test(t)) return ["front"];
  return [];
}

function uniqueDamageLabels(parts: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const t = p.replace(/^[-–—•]\s*/, "").trim();
    if (t.length < 2 || ZONE_LIST_HEADING_RE.test(t) || GROUP_LIST_HEADING_RE.test(t)) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

function splitCategoryChunks(seg: string): string[] {
  return seg
    .split(CATEGORY_CHUNK_RE)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

function peelLeadingZoneWord(seg: string): string[] {
  const t = seg.replace(/\s+/g, " ").trim();
  if (!t) return [];
  const words = t.split(" ");
  if (words.length < 2) return [t];
  for (let n = Math.min(4, words.length - 1); n >= 1; n--) {
    const head = words.slice(0, n).join(" ");
    const tail = words.slice(n).join(" ");
    if (!isCanonicalDamageZoneLabel(head)) continue;
    if (tail.startsWith("/")) return [t];
    return [head, ...splitCategoryChunks(tail)];
  }
  return splitCategoryChunks(t);
}

/** Avota birkas (CarVertical `Zona / Detaļa`, AutoDNA `- zona`) — jebkuras nākamās daļas, ne tikai šī VIN. */
export function splitDamageSegments(raw: string): string[] {
  const t = clipVendorDamageField(raw);
  if (!t || t === "—") return [];
  const parts = t.split(DAMAGE_AREA_SPLIT_RE).flatMap((s) => peelLeadingZoneWord(s));
  return uniqueDamageLabels(parts);
}

export function parseDamageZoneHits(raw: string): DamageZoneHit[] {
  const t = reattachLatvianPdfDiacritics(raw).replace(/\s+/g, " ").trim();
  if (!t) return [];
  const hits: DamageZoneHit[] = [];
  const seen = new Set<DamageZoneId>();
  const push = (id: DamageZoneId) => {
    if (seen.has(id)) return;
    seen.add(id);
    hits.push({ id, label: ZONE_LABEL[id] });
  };
  const segs = splitDamageSegments(t);
  for (const seg of segs.length > 0 ? segs : [t]) {
    for (const id of classifyDamageSegment(seg)) push(id);
  }
  if (hits.length === 0) {
    for (const id of classifyDamageSegment(t)) push(id);
  }
  return hits;
}

/** Sarakstam — avota birkas (buferis, durvis, lukturi), siluetam — parseDamageZoneHits. */
export function damageZoneDisplayLabels(raw: string): string[] {
  const segs = splitDamageSegments(raw);
  if (segs.length > 0) return segs;
  return parseDamageZoneHits(raw).map((h) => h.label);
}

export function damageGroupDisplayLabels(raw: string): string[] {
  return splitLooseLabels(raw);
}

export function damageZoneCanonicalLabels(ids: DamageZoneId[]): string[] {
  return ids.map((id) => ZONE_LABEL[id]);
}

export function isCanonicalDamageZoneLabel(label: string): boolean {
  return CANONICAL_ZONE_NORM.has(normalizeDamageLabel(label));
}

export function isDamageGroupLikeLabel(label: string): boolean {
  const t = label.trim();
  if (!t || /\//.test(t)) return false;
  const n = normalizeDamageLabel(t);
  const groupish = /(?:virsbuv.*(?:arej|konstrukcij)|arej.*virsbuv|apgaismoj|balstiekart|piekar|dzesesan)/.test(n);
  if (!groupish) return false;
  if (classifyDamageSegment(t).length > 0 && !/apgaismoj|virsbuv|balstiekart|piekar/i.test(t)) return false;
  return true;
}

export function isVendorPartLabel(label: string): boolean {
  const t = label.trim();
  if (!t || isCanonicalDamageZoneLabel(t) || isDamageGroupLikeLabel(t)) return false;
  if (PART_HINT_RE.test(t)) return true;
  if (classifyDamageSegment(t).length > 0 && !/\//.test(t)) return false;
  return true;
}

function damageGroupSynonymKey(label: string): string {
  const n = normalizeDamageLabel(label);
  if (/(?:virsbuv.*arej|arej.*virsbuv)/.test(n)) return "body_outer";
  if (/virsbuv.*konstrukcij/.test(n)) return "body_struct";
  if (/apgaismoj/.test(n)) return "lighting";
  if (/(?:balstiekart|piekar)/.test(n)) return "suspension";
  return n;
}

export function mergeSynonymDamageGroupLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    const t = raw.trim();
    if (!t) continue;
    const k = damageGroupSynonymKey(t);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

function splitLooseLabels(raw: string): string[] {
  const clipped = clipVendorDamageField(raw);
  if (!clipped || clipped === "—") return [];
  const t = clipped.replace(DAMAGE_GROUP_GLUE_RE, "$1 · ");
  const parts = t
    .split(/\s*(?:[•·;,]|\n|(?:\s+[-–—]\s+)|(?:\s+\/\s+))\s*/)
    .map((s) => s.replace(/^[-–—•]\s*/, "").replace(/\s+\d{1,2}$/, "").trim())
    .filter((s) => s.length > 1 && !ZONE_LIST_HEADING_RE.test(s) && !GROUP_LIST_HEADING_RE.test(s) && !isDamageLabelNoise(s));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const k = p.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

const ZONE_LIST_EXTRACT_RE = new RegExp(
  String.raw`(?:Boj[āa]jumu\s+zonas?|Boj[āa]t[āa]s\s+(?:deta[ļl]as|zonas)|Boj[āa]t[āa]\s+puse)\s*[:\-–]?\s*([\s\S]{0,800}?)(?=Deta[ļl]u\s+grupa|Boj[āa]jumu\s+grupas|Valsts|Summa|Rezult[āa]ts|Aptuven|${AUTODNA_PAGE_FOOTER_SRC}|\d{1,2}\.\d{4}|$)`,
  "i",
);

export function extractZoneListFromBlock(block: string): string {
  const m = block.match(ZONE_LIST_EXTRACT_RE);
  return clipVendorDamageField(m?.[1] ?? "");
}

export function extractGroupListFromBlock(block: string): string {
  const m = block.match(
    new RegExp(
      `(?:Deta[ļl]u\\s+grupa|Boj[āa]jumu\\s+grupas)\\s*[:\\-–]?\\s*([\\s\\S]{0,800}?)(?=${DAMAGE_GROUP_STOP_RE.source})`,
      "i",
    ),
  );
  return clipVendorDamageField(m?.[1] ?? "");
}

const ZONE_ORDER: DamageZoneId[] = [
  "front",
  "front_left",
  "front_right",
  "left",
  "right",
  "roof",
  "rear_left",
  "rear_right",
  "rear",
];

/**
 * Avota precizitāte: ja birka nosauc detaļu — tikai tā detaļa;
 * ja tikai zona (Priekšpuse, Aizmugure) — tikai tas sektors, ne buferis/kapote/bagāžnieks.
 */
export function resolveDamageMarks(
  active: Iterable<string>,
  labels: Iterable<string> = [],
): { panels: DamagePanelId[]; zones: DamageZoneId[] } {
  const panels = new Set<DamagePanelId>();
  const zones = new Set<DamageZoneId>();
  const labelList = [...labels].map((s) => s.trim()).filter(Boolean);

  for (const id of active) {
    if (isDamagePanelId(id)) panels.add(id);
  }

  if (labelList.length === 0) {
    for (const id of active) {
      if ((ZONE_ORDER as readonly string[]).includes(id)) zones.add(id as DamageZoneId);
    }
    return { panels: [...panels], zones: [...zones] };
  }

  for (const label of labelList) {
    const named = panelsFromOneLabel(label);
    if (named.size > 0) {
      for (const p of named) panels.add(p);
    } else {
      for (const z of classifyDamageSegment(label)) zones.add(z);
    }
  }
  return { panels: [...panels], zones: [...zones] };
}

/** Siluets no augšas; bojātās vietas - sarkanas šķērssvītras uz kopīgā auto zīmējuma. */
export function buildDamageZoneSilhouetteSvg(
  active: Iterable<DamageZoneId | DamagePanelId>,
  uid: string,
  labels: Iterable<string> = [],
): string {
  return buildPanelDamageSilhouetteSvg(resolveDamageMarks(active, labels), uid);
}
