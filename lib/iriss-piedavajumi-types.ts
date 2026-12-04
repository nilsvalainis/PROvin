/**
 * j70: IRISS sadaļa «Piedāvājumi» (tikai Admin). Atsevišķs ieraksts, nejaucas ar Pasūtījumu `offers[]`.
 * 1 auto = 1 piedāvājums. Vecie dati netiek pārnesti (Nila atbilde 14).
 * Glabājas tajā pašā IRISS krātuvē (`piedavajumi/<id>.json`), JSON tiek normalizēts lasot.
 */

import type { IrissPdAuto1Blocks } from "@/lib/iriss-piedavajumi-auto1";
import type { IrissPdEquipmentSummary } from "@/lib/iriss-pd-equipment-summary";

export const IRISS_PD_STATUSES = ["requested", "draft", "sent", "approved", "declined", "expired", "cancelled"] as const;
export type IrissPdStatus = (typeof IRISS_PD_STATUSES)[number];

export const IRISS_PD_STATUS_LV: Record<IrissPdStatus, string> = {
  requested: "Pieprasīts",
  draft: "Melnraksts",
  sent: "Nosūtīts",
  approved: "Apstiprināts",
  declined: "Noraidīts",
  expired: "Beidzies termiņš",
  cancelled: "Atcelts",
};

/** Saraksta filtru čipiem īsāks teksts (maketā «Beidzies»). */
export const IRISS_PD_STATUS_FILTER_LV: Record<IrissPdStatus, string> = {
  ...IRISS_PD_STATUS_LV,
  expired: "Beidzies",
};

export const IRISS_PD_STATUS_HINT_LV: Record<IrissPdStatus, string> = {
  requested: "Klients pieprasīja - admins aizpilda",
  draft: "Admins veido, klientam nav redzams",
  sent: "Klientam pieejams, gaida atbildi",
  approved: "Automātiski Pasūtījums un Autoparka auto «Rezervēts»",
  declined: "Klients atteicās vai admins atzīmēja",
  expired: "Pēc manuālā termiņa - «Izveidot jaunu uz šī bāzes»",
  cancelled: "Apstiprināts darījums atcelts - auto atpakaļ «Pārdošanā», pasūtījums «Aktīvs»",
};

/** Statusi, kuros auto ir «aizņemts» (1 auto = 1 piedāvājums). */
export const IRISS_PD_TAKEN_STATUSES: readonly IrissPdStatus[] = ["requested", "draft", "sent", "approved"];
/** Statusi, kuros termiņš var beigties automātiski. */
export const IRISS_PD_OPEN_STATUSES: readonly IrissPdStatus[] = ["requested", "draft", "sent"];

export const IRISS_PD_VAT_MODES = ["deductible", "margin", "unknown"] as const;
export type IrissPdVatMode = (typeof IRISS_PD_VAT_MODES)[number];

export const IRISS_PD_VAT_LV: Record<IrissPdVatMode, string> = {
  deductible: "PVN atskaitāms",
  margin: "Ar PVN (marža)",
  unknown: "Nav zināms",
};

export function isIrissPdVatMode(v: unknown): v is IrissPdVatMode {
  return typeof v === "string" && (IRISS_PD_VAT_MODES as readonly string[]).includes(v);
}

export const IRISS_PD_SOURCES = ["autoparks", "logistics", "auto1", "autobid", "openlane", "ecarstrade", "mobilede", "autoscout24", "manual"] as const;
export type IrissPdSource = (typeof IRISS_PD_SOURCES)[number];

export const IRISS_PD_SOURCE_LV: Record<IrissPdSource, string> = {
  autoparks: "Autoparks",
  logistics: "Loģistika",
  auto1: "Auto1",
  autobid: "Autobid",
  openlane: "Openlane",
  ecarstrade: "eCarsTrade",
  mobilede: "mobile.de",
  autoscout24: "AutoScout24",
  manual: "Ar roku",
};

/** 02.12 (10): avots un «Auto1 dati ielasīti» vienā žetonā («Auto1 ✓», «mobile.de · Auto1 ✓»). */
export function irissPdSourceChipLabel(source: IrissPdSource, hasAuto1: boolean | undefined): string {
  const label = IRISS_PD_SOURCE_LV[source];
  if (!hasAuto1) return label;
  return source === "auto1" ? `${label} ✓` : `${label} · Auto1 ✓`;
}

/** Auto1 bloki (maketa 05/06 numerācija 1-5). */
export const IRISS_PD_BLOCK_IDS = ["paint", "tech", "equipment", "damage", "vin"] as const;
export type IrissPdBlockId = (typeof IRISS_PD_BLOCK_IDS)[number];

export const IRISS_PD_BLOCK_LV: Record<IrissPdBlockId, string> = {
  paint: "Ārpuses krāsas karte",
  tech: "Tehniskie dati",
  equipment: "Aprīkojums · Serviss · Tehniskā apskate",
  damage: "Bojājumu kopsavilkums",
  vin: "Dati pēc VIN",
};

export type IrissPdToggle = { pdf: boolean; link: boolean };
export type IrissPdVisibility = { group: IrissPdToggle; blocks: Record<IrissPdBlockId, IrissPdToggle> };

export type IrissPdPhoto =
  /** Autoparka /STOCK bilde (Dropbox id), `ref` = "autoparks:<id>". */
  | { kind: "dropbox"; ref: string; id: string }
  /** P4 (20.11): bilde no vecā /p/ piedāvājuma pasūtījumā (Blob caur IRISS krātuvi). */
  | { kind: "order"; orderId: string; offerId: string; attId: string }
  /** Izsoles bilde (https). Klientam vienmēr caur mūsu starpniekceļu - izsoles adrese netiek rādīta. */
  | { kind: "url"; url: string };

export type IrissPdVehicle = {
  title: string;
  vin: string;
  year: string;
  firstRegistration: string;
  mileageKm: string;
  fuel: string;
  transmission: string;
  powerKw: string;
  engine: string;
  color: string;
  body: string;
  /** j75: atrašanās vieta (piem. «Vācija»), klients redz. */
  location: string;
};

export type IrissPdClient = {
  name: string;
  phone: string;
  email: string;
  /** IRISS pasūtījuma (klienta) id. Tad piedāvājums redzams arī šī klienta pasūtījumā. */
  orderId: string;
};

/** j75: ķeksīša rinda (šablons vai admina pievienota). */
export type IrissPdCheckItem = { text: string; on: boolean };

/**
 * j75: redaktora klientam redzamais saturs (maketa 01-redaktors): Aprīkojuma izcēlumi, Kopsavilkums
 * (Cenā iekļauts / nav iekļauts) un Novērtējums klientam (fakti + vienkāršs teksts, bez formatēšanas).
 */
export type IrissPdContent = {
  highlights: string[];
  highlightsOn: boolean;
  included: IrissPdCheckItem[];
  excluded: IrissPdCheckItem[];
  summaryOn: boolean;
  facts: IrissPdCheckItem[];
  visual: string;
  technical: string;
  note: string;
  assessmentOn: boolean;
};

export const IRISS_PD_MAX_HIGHLIGHTS = 24;
export const IRISS_PD_MAX_CHECK_ITEMS = 24;

/** Šabloni (Nila standarta teksts «Cena norādīta ar pilnu pirmspārdošanas sagatavošanu...»). */
export const IRISS_PD_INCLUDED_TEMPLATE: readonly IrissPdCheckItem[] = [
  { text: "Pilna pirmspārdošanas sagatavošana", on: true },
  { text: "Pārbaudes serviss", on: true },
  { text: "Atvešana uz Latviju", on: true },
  { text: "Garantija 3 mēn.", on: false },
];
export const IRISS_PD_EXCLUDED_TEMPLATE: readonly IrissPdCheckItem[] = [
  { text: "CSDD reģistrācija", on: true },
  { text: "Ceļa nodoklis", on: true },
  { text: "Tehniskā apskate (~200-250 €)", on: true },
  { text: "Apdrošināšana (OCTA)", on: false },
];
/** Fakti pēc noklusējuma neieķeksēti - admins atzīmē tikai pārbaudīto. */
export const IRISS_PD_FACTS_TEMPLATE: readonly IrissPdCheckItem[] = [
  { text: "2 atslēgas", on: false },
  { text: "Servisa grāmatiņa", on: false },
  { text: "TA derīga", on: false },
  { text: "Nav avārijas vēstures", on: false },
  { text: "Otrs riteņu komplekts", on: false },
  { text: "Pārkrāsots (kosmētiski)", on: false },
];

/**
 * Jauna piedāvājuma saturs: šabloni, sadaļas rāda klientam.
 * `legacy` - ierakstam, kas veidots pirms j75 (JSON bez `content`): šabloni ir, bet klientam nekas jauns neparādās,
 * kamēr admins sadaļu neieslēdz (jau nosūtītās saites nemainās).
 */
export function defaultIrissPdContent(legacy = false): IrissPdContent {
  const items = (t: readonly IrissPdCheckItem[]) => t.map((x) => ({ ...x }));
  return {
    highlights: [],
    highlightsOn: !legacy,
    included: items(IRISS_PD_INCLUDED_TEMPLATE),
    excluded: items(IRISS_PD_EXCLUDED_TEMPLATE),
    summaryOn: !legacy,
    facts: items(IRISS_PD_FACTS_TEMPLATE),
    visual: "",
    technical: "",
    note: "",
    assessmentOn: !legacy,
  };
}

export type IrissPdHistoryEntry = { at: string; by: string; text: string };

/**
 * Nils 07.11: klienta ziņas publiskajā saitē (jautājums, noraidījuma iemesls) un admina iekšējās piezīmes/atbildes.
 * Admina piezīme klientam NETIEK sūtīta un saitē nav redzama (atbildi Nils sūta pats).
 */
export const IRISS_PD_MESSAGE_KINDS = ["question", "decline", "note"] as const;
export type IrissPdMessageKind = (typeof IRISS_PD_MESSAGE_KINDS)[number];
export type IrissPdMessage = {
  id: string;
  at: string;
  from: "client" | "admin";
  kind: IrissPdMessageKind;
  by: string;
  text: string;
  /** Nils 07.11: admina atbilde redzama klientam saitē (tikai ar atzīmi «Rādīt klientam saitē»; e-pasts netiek sūtīts). */
  public?: boolean;
  /** Nils 14.11: klienta jautājums atzīmēts kā atbildēts (ar pogu vai atbildot). Bez lauka - vecais noteikums. */
  answeredAt?: string;
  answeredBy?: string;
  /** Nils 14.11: «Atjaunot kā neatbildētu» - jautājums atkal atvērts, arī ja pēc tā ir admina atbilde. */
  reopenedAt?: string;
};

export const IRISS_PD_MAX_MESSAGES = 100;
export const IRISS_PD_QUESTION_MAX = 1000;
export const IRISS_PD_DECLINE_REASON_MAX = 500;
export const IRISS_PD_NOTE_MAX = 2000;

export type IrissPiedavajums = {
  id: string;
  /** Secīgs numurs (PD-0001). */
  number: number;
  status: IrissPdStatus;
  createdAt: string;
  updatedAt: string;
  /* ---- Iekšējais (klients neredz) ---- */
  source: IrissPdSource;
  /** "autoparks:<id>" vai "". */
  sourceRef: string;
  /** Izsoles saite. */
  sourceUrl: string;
  /** Auto1 stock nr. / Openlane auction id u.c. (1 auto = 1 piedāvājums). */
  sourceKey: string;
  /** Cik lauku aizpildīja imports (vēsturei un «Atpazīts» rindai). */
  importedFieldCount: number;
  purchasePrice: string;
  /** j75: loģistikas un sagatavošanas izmaksas (iekšēji, maržai). */
  logisticsCost: string;
  prepCost: string;
  /** Nils 27.10 cenu bloks: IRISS komisija (EUR, tikai cipari). Klientam kopā = iepirkums + loģistika + sagatavošana + komisija. */
  commission: string;
  /** PVN režīms: atskaitāms / ar PVN (marža) / nav zināms. Klients redz tikai režīma nosaukumu pie cenas. */
  vatMode: IrissPdVatMode;
  internalNotes: string;
  /* ---- Klients redz ---- */
  vehicle: IrissPdVehicle;
  photos: IrissPdPhoto[];
  /** Gala cena klientam (EUR, brīvs teksts kā citur IRISS). */
  price: string;
  /** Derīgs līdz (YYYY-MM-DD, Rīgas dienas beigas). Obligāts nosūtīšanai, bez noklusējuma. */
  validUntil: string;
  client: IrissPdClient;
  auto1: IrissPdAuto1Blocks | null;
  auto1ImportedAt: string;
  visibility: IrissPdVisibility;
  content: IrissPdContent;
  /** Nils 20.11: «Automašīnas komplektācijas kopsavilkums (pēc VIN)» (AI, admins var labot). */
  equipmentSummaryLv: IrissPdEquipmentSummary | null;
  /* ---- Saite, lēmums, saistītie ieraksti ---- */
  /** Publiskās saites tokens (privātajā krātuvē; saitē - tikai tas). TODO: lēmums: migrācija uz hash-only. */
  linkToken: string;
  decidedAt: string;
  /** Pasūtījums, kas izveidots/rezervēts pēc apstiprinājuma. */
  approvedOrderId: string;
  /** No kura (beigušā/noraidītā) piedāvājuma veidots. */
  basedOnId: string;
  history: IrissPdHistoryEntry[];
  /** Klienta jautājumi / noraidījuma iemesls + admina iekšējās piezīmes (vecākā pirmā). */
  messages: IrissPdMessage[];
  /** «Noraidīts» ar klienta pogu saitē (nevis admina atzīmi) - tad saitē rāda noraidīto stāvokli. */
  declinedByClient: boolean;
  /** Nils 20.11 (audits 1): «Atcelt darījumu» apstiprinātam PD - kad un iemesls (iekšēji, klients neredz). */
  cancelledAt?: string;
  cancelReason?: string;
  /**
   * P4 (Nils 20.11): kas izveidoja («env-admin» vai darbinieka id). Darbinieks labo tikai savus;
   * vecajiem ierakstiem tukšs (= administratora).
   */
  createdById: string;
  createdByName: string;
};

export type IrissPdListRow = {
  id: string;
  number: number;
  status: IrissPdStatus;
  title: string;
  vin: string;
  clientName: string;
  clientOrderId: string;
  source: IrissPdSource;
  sourceRef: string;
  sourceKey: string;
  /** Izsoles saite (avota etiķete sarakstā pēc platformas). Vecās indeksa rindās var nebūt. */
  sourceUrl?: string;
  hasAuto1: boolean;
  /** Cena klientam; ja `price` tukšs - cenu bloka summa (iepirkums + izmaksas + komisija). */
  price: string;
  validUntil: string;
  approvedOrderId: string;
  cover: IrissPdPhoto | null;
  updatedAt: string;
  /** Neatbildēti klienta jautājumi (sarakstā - zīme «Jautājums»). */
  openQuestions: number;
  /** Audits 20.11: klients apstiprināja, bet Autoparka auto jau bija rezervēts/pārdots (sarakstā - zīme). */
  carConflict?: boolean;
  /** P4: veidotājs (saraksts «Mani» / «Visi»). Vecās indeksa rindās nav. */
  createdById?: string;
  createdByName?: string;
};

export const IRISS_PD_MAX_PHOTOS = 60;
export const IRISS_PD_MAX_HISTORY = 200;

export function irissPdNumberLabel(n: number): string {
  return `PD-${String(Math.max(0, Math.floor(n))).padStart(4, "0")}`;
}

export function isIrissPdStatus(v: unknown): v is IrissPdStatus {
  return typeof v === "string" && (IRISS_PD_STATUSES as readonly string[]).includes(v);
}

export function isIrissPdSource(v: unknown): v is IrissPdSource {
  return typeof v === "string" && (IRISS_PD_SOURCES as readonly string[]).includes(v);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSafeIrissPdId(id: unknown): id is string {
  return typeof id === "string" && UUID_RE.test(id);
}

/** Publiskās saites tokens: 24 base64url rakstzīmes. */
export function isSafeIrissPdToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{24}$/.test(token);
}

/**
 * Nila noklusējums (26.10): visi Auto1 bloki ieslēgti gan PDF, gan saitē, izņemot «Bojājumu kopsavilkums» (4) - izslēgts.
 */
export function defaultIrissPdVisibility(): IrissPdVisibility {
  const on: IrissPdToggle = { pdf: true, link: true };
  return {
    group: { ...on },
    blocks: {
      paint: { ...on },
      tech: { ...on },
      equipment: { ...on },
      damage: { pdf: false, link: false },
      vin: { ...on },
    },
  };
}

export function emptyIrissPdVehicle(): IrissPdVehicle {
  return { title: "", vin: "", year: "", firstRegistration: "", mileageKm: "", fuel: "", transmission: "", powerKw: "", engine: "", color: "", body: "", location: "" };
}

export function emptyIrissPdClient(): IrissPdClient {
  return { name: "", phone: "", email: "", orderId: "" };
}

export function emptyIrissPiedavajums(id: string, nowIso: string): IrissPiedavajums {
  return {
    id,
    number: 0,
    status: "draft",
    createdAt: nowIso,
    updatedAt: nowIso,
    source: "manual",
    sourceRef: "",
    sourceUrl: "",
    sourceKey: "",
    importedFieldCount: 0,
    purchasePrice: "",
    logisticsCost: "",
    prepCost: "",
    commission: "",
    vatMode: "unknown",
    internalNotes: "",
    vehicle: emptyIrissPdVehicle(),
    photos: [],
    price: "",
    validUntil: "",
    client: emptyIrissPdClient(),
    auto1: null,
    auto1ImportedAt: "",
    visibility: defaultIrissPdVisibility(),
    content: defaultIrissPdContent(),
    equipmentSummaryLv: null,
    linkToken: "",
    decidedAt: "",
    approvedOrderId: "",
    basedOnId: "",
    history: [],
    messages: [],
    declinedByClient: false,
    createdById: "",
    createdByName: "",
  };
}

/** Klienta teksti piedāvājuma saitē (publiskā lapa nelieto `messages/**` - tāpat kā `/p/`). */
export const IRISS_PD_CLIENT_LV = {
  approve: "Apstiprināt",
  decline: "Noraidīt",
  ask: "Uzdot jautājumu",
  askLabel: "Jūsu jautājums",
  askPlaceholder: "Piemēram, par komplektāciju, piegādi vai apskati",
  askSend: "Nosūtīt jautājumu",
  askSent: "Jautājums nosūtīts. Atbildēsim tuvākajā laikā.",
  askDuplicate: "Šis jautājums jau ir nosūtīts.",
  askEmpty: "Ierakstiet jautājumu.",
  yourQuestions: "Jūsu jautājumi",
  thread: "Jautājumi un atbildes",
  reply: "Dzintarzeme Auto atbilde",
  confirmApproveTitle: "Apstiprināt piedāvājumu?",
  confirmApproveNote: "Pēc apstiprināšanas auto tiks rezervēts, un mēs sazināsimies ar Jums.",
  confirmApprove: "Jā, apstiprinu",
  confirmDeclineTitle: "Noraidīt piedāvājumu?",
  confirmDeclineNote: "Pēc noraidīšanas piedāvājumu vairs nevarēs apstiprināt.",
  reasonLabel: "Iemesls (nav obligāti)",
  reasonPlaceholder: "Piemēram, cena, nobraukums vai cits auto",
  confirmDecline: "Jā, noraidu",
  cancel: "Atcelt",
  sending: "Sūta...",
  contactRequired: "Ievadiet vārdu un tālruni.",
  approvedTitle: "Piedāvājums apstiprināts",
  approvedNote: "Sazināsimies ar Jums",
  declinedTitle: "Piedāvājums noraidīts",
  declinedNote: "Paldies par atbildi. Ja pārdomājat, uzdodiet jautājumu vai sazinieties ar mums.",
  closed: "Piedāvājums vairs nav spēkā.",
  tooMany: "Pārāk daudz mēģinājumu. Mēģiniet vēlāk.",
  sendFailed: "Neizdevās nosūtīt. Mēģiniet vēlreiz.",
} as const;

/** Klienta saite: `/p/d/<token>` (zem esošā /p ceļa - tā pati noindex/no-store apstrāde). */
export function irissPdPublicPath(token: string): string {
  return `/p/d/${token}`;
}
