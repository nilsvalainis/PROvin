/**
 * Pasūtījuma klienta saziņas atzīmes (tīrā loģika): dīlera datu sūtīšanas žurnāls un
 * Google atsauksmes lūgums. Jauns lauks - veci pasūtījumi netiek migrēti; atzīmes nav = nav sūtīts.
 */
import type { DealerSendChannel, DealerSendSituation } from "@/lib/dealer-send-message";
import { DEALER_SEND_CHANNEL_LV } from "@/lib/dealer-send-message";
import type { DealerSentFile } from "@/lib/dealer-send-extra-files";
import { formatLvCount } from "@/lib/lv-plural";
import {
  AUDIT_SEND_PDF_KIND_LV,
  isAuditSendPdfKind,
  isAuditSendSituation,
  type AuditSendPdfKind,
  type AuditSendSituation,
} from "@/lib/audits-send-message";
import { CLIENT_REPORT_LANGS, type ClientReportLang } from "@/lib/client-report-i18n";

function parseSentFiles(raw: unknown): DealerSentFile[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === "object")
    .filter((f) => typeof f.name === "string" && f.name.trim() !== "")
    .slice(0, 10)
    .map((f) => ({
      name: String(f.name).slice(0, 150),
      bytes: typeof f.bytes === "number" && Number.isFinite(f.bytes) && f.bytes >= 0 ? Math.round(f.bytes) : 0,
    }));
}

export type DealerSendRecord = {
  at: string;
  channel: DealerSendChannel;
  situation: DealerSendSituation;
  offer: boolean;
  review: boolean;
  /** Papildu faili e-pastā blakus dīlera PDF (nosaukums, izmērs); laiks = `at`. */
  files?: DealerSentFile[];
};

/** AUDITS / BUSINESS «Sūtīt atskaiti» (jaunā forma, Nils 27.11): sūtīšanas žurnāla ieraksts (bez satura). */
export type AuditSendRecord = {
  at: string;
  channel: DealerSendChannel;
  situation: AuditSendSituation;
  /** B2B diskrētais režīms. */
  b2b: boolean;
  lang: ClientReportLang;
  /** Konsultācijas bloks e-pastā (tikai B2C). */
  consult: boolean;
  /** Sūtītā PDF veids (B2B diskrētajā režīmā izvēlas formā; veciem ierakstiem nav). */
  kind?: AuditSendPdfKind;
  /** Sūtītā PDF faila nosaukums. */
  pdf?: string;
  /** Servera atskaites versija (e-pastam). */
  version?: number;
  /** Pielikumi blakus PDF (portfelis + pievienotie faili). */
  files?: DealerSentFile[];
};

export type OrderClientMarks = {
  dealerSends?: DealerSendRecord[];
  auditSends?: AuditSendRecord[];
  reviewRequestedAt?: string;
  reviewRequestChannel?: DealerSendChannel;
  /** Adminā «Nelūgt» / «Atcelt»: automātiski vairs nesūta. */
  reviewOptOutAt?: string;
  /** Atkārtots atsauksmes lūgums (admina poga «Lūgt vēlreiz», Nils 02.12). */
  reviewRepeatAt?: string;
  reviewRepeatChannel?: DealerSendChannel;
  /** Klienta reakcija (admina atzīme): sūdzējās - nekad nelūdz atsauksmi. */
  clientComplaintAt?: string;
  /** Klients atbildēja pozitīvi (pateicās) - lielāka atsauksmes iespēja. */
  clientPositiveAt?: string;
  /** Google atsauksme jau saņemta - vairs nelūdz. */
  reviewReceivedAt?: string;
};

export const CLIENT_REACTIONS = ["complaint", "positive", "review_received"] as const;
export type ClientReaction = (typeof CLIENT_REACTIONS)[number];

export function isClientReaction(v: unknown): v is ClientReaction {
  return typeof v === "string" && (CLIENT_REACTIONS as readonly string[]).includes(v);
}

const REACTION_FIELD: Record<ClientReaction, "clientComplaintAt" | "clientPositiveAt" | "reviewReceivedAt"> = {
  complaint: "clientComplaintAt",
  positive: "clientPositiveAt",
  review_received: "reviewReceivedAt",
};

/** Atzīmē vai noņem klienta reakciju. Sūdzība noņem «pozitīvi» (un otrādi). */
export function withClientReaction(
  marks: OrderClientMarks,
  reaction: ClientReaction,
  on: boolean,
  atIso: string,
): OrderClientMarks {
  const field = REACTION_FIELD[reaction];
  const next: OrderClientMarks = { ...marks };
  if (on) {
    if (!next[field]) next[field] = atIso;
    if (reaction === "complaint") delete next.clientPositiveAt;
    if (reaction === "positive") delete next.clientComplaintAt;
  } else {
    delete next[field];
  }
  return next;
}

/** Atkārtots lūgums (pirmais lūgums paliek `reviewRequestedAt`). */
export function withReviewRepeat(marks: OrderClientMarks, channel: DealerSendChannel, atIso: string): OrderClientMarks {
  return { ...marks, reviewRepeatAt: atIso, reviewRepeatChannel: channel };
}

export const DEALER_SEND_LOG_MAX = 20;

/** Atsauksmes lūgumu rinda: izpildīts vismaz pirms 2 dienām, bet ne senāk par 30 dienām. */
export const REVIEW_REQUEST_MIN_AGE_MS = 2 * 24 * 60 * 60 * 1000;
export const REVIEW_REQUEST_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function isDealerSendChannel(v: unknown): v is DealerSendChannel {
  return v === "email" || v === "whatsapp";
}

export function isDealerSendSituation(v: unknown): v is DealerSendSituation {
  return v === "ready" || v === "no_data" || v === "cancelled";
}

export function parseOrderClientMarks(raw: unknown): OrderClientMarks {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: OrderClientMarks = {};
  if (Array.isArray(r.dealerSends)) {
    const list = r.dealerSends
      .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
      .filter((x) => typeof x.at === "string" && isDealerSendChannel(x.channel) && isDealerSendSituation(x.situation))
      .map((x) => {
        const files = parseSentFiles(x.files);
        return {
          at: x.at as string,
          channel: x.channel as DealerSendChannel,
          situation: x.situation as DealerSendSituation,
          offer: x.offer === true,
          review: x.review === true,
          ...(files.length > 0 ? { files } : {}),
        };
      });
    if (list.length > 0) out.dealerSends = list;
  }
  if (Array.isArray(r.auditSends)) {
    const list = r.auditSends
      .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
      .map((x) => auditSendRecordFromRaw(x))
      .filter((x): x is AuditSendRecord => x !== null);
    if (list.length > 0) out.auditSends = list;
  }
  if (typeof r.reviewRequestedAt === "string" && r.reviewRequestedAt) out.reviewRequestedAt = r.reviewRequestedAt;
  if (isDealerSendChannel(r.reviewRequestChannel)) out.reviewRequestChannel = r.reviewRequestChannel;
  if (typeof r.reviewOptOutAt === "string" && r.reviewOptOutAt) out.reviewOptOutAt = r.reviewOptOutAt;
  if (typeof r.reviewRepeatAt === "string" && r.reviewRepeatAt) out.reviewRepeatAt = r.reviewRepeatAt;
  if (isDealerSendChannel(r.reviewRepeatChannel)) out.reviewRepeatChannel = r.reviewRepeatChannel;
  for (const k of ["clientComplaintAt", "clientPositiveAt", "reviewReceivedAt"] as const) {
    const v = r[k];
    if (typeof v === "string" && v && Number.isFinite(Date.parse(v))) out[k] = v;
  }
  return out;
}

export function withDealerSend(marks: OrderClientMarks, rec: DealerSendRecord): OrderClientMarks {
  const sends = [...(marks.dealerSends ?? []), rec].slice(-DEALER_SEND_LOG_MAX);
  const next: OrderClientMarks = { ...marks, dealerSends: sends };
  if (rec.review && !marks.reviewRequestedAt) {
    next.reviewRequestedAt = rec.at;
    next.reviewRequestChannel = rec.channel;
  }
  return next;
}

function auditSendRecordFromRaw(x: Record<string, unknown>): AuditSendRecord | null {
  if (typeof x.at !== "string" || !isDealerSendChannel(x.channel) || !isAuditSendSituation(x.situation)) return null;
  const lang = (CLIENT_REPORT_LANGS as readonly string[]).includes(String(x.lang)) ? (x.lang as ClientReportLang) : "lv";
  const files = parseSentFiles(x.files);
  const version = typeof x.version === "number" && Number.isFinite(x.version) && x.version > 0 ? Math.round(x.version) : null;
  return {
    at: x.at,
    channel: x.channel,
    situation: x.situation,
    b2b: x.b2b === true,
    lang,
    consult: x.consult === true && x.b2b !== true,
    ...(isAuditSendPdfKind(x.kind) ? { kind: x.kind } : {}),
    ...(typeof x.pdf === "string" && x.pdf.trim() ? { pdf: x.pdf.trim().slice(0, 150) } : {}),
    ...(version ? { version } : {}),
    ...(files.length > 0 ? { files } : {}),
  };
}

/** Servera maršrutiem: AUDITS sūtījuma ieraksts no pieprasījuma laukiem (`auditSend`). */
export function auditSendRecordFromInput(
  raw: { situation?: unknown; b2b?: unknown; consult?: unknown; kind?: unknown },
  ctx: {
    channel: DealerSendChannel;
    atIso: string;
    lang: ClientReportLang;
    b2b: boolean;
    version?: number;
    files?: DealerSentFile[];
    /** Sūtītā PDF faila nosaukums (serveris zina no servera PDF ceļa). */
    pdf?: string;
  },
): AuditSendRecord {
  return (
    auditSendRecordFromRaw({
      at: ctx.atIso,
      channel: ctx.channel,
      situation: isAuditSendSituation(raw.situation) ? raw.situation : "ready",
      b2b: ctx.b2b,
      lang: ctx.lang,
      consult: raw.consult === true,
      kind: raw.kind,
      ...(ctx.pdf ? { pdf: ctx.pdf } : {}),
      ...(ctx.version ? { version: ctx.version } : {}),
      ...(ctx.files ? { files: ctx.files } : {}),
    }) ?? { at: ctx.atIso, channel: ctx.channel, situation: "ready", b2b: ctx.b2b, lang: ctx.lang, consult: false }
  );
}

export function withAuditSend(marks: OrderClientMarks, rec: AuditSendRecord): OrderClientMarks {
  return { ...marks, auditSends: [...(marks.auditSends ?? []), rec].slice(-DEALER_SEND_LOG_MAX) };
}

export function lastAuditSend(marks: OrderClientMarks | null | undefined): AuditSendRecord | null {
  const list = marks?.auditSends ?? [];
  return list.length > 0 ? list[list.length - 1]! : null;
}

/** «Nosūtīts: 27.11.2026 14:32 (Labota versija, e-pasts, PROVIN Business, LV, B2B)» vai «Nav nosūtīts». */
export function auditSendStatusLine(rec: AuditSendRecord | null): string {
  if (!rec) return "Nav nosūtīts";
  const extra = [
    rec.situation === "fixed" ? "Labota versija" : "Gatava",
    DEALER_SEND_CHANNEL_LV[rec.channel].toLowerCase(),
    rec.kind ? AUDIT_SEND_PDF_KIND_LV[rec.kind] : "",
    rec.lang.toUpperCase(),
    rec.b2b ? "B2B" : "",
    rec.version ? `versija ${rec.version}` : "",
    rec.files?.length ? `+${formatLvCount(rec.files.length, "fails", "faili")}` : "",
  ].filter(Boolean);
  return `Nosūtīts: ${formatRigaDateTime(rec.at)} (${extra.join(", ")})`;
}

export function withReviewRequested(
  marks: OrderClientMarks,
  channel: DealerSendChannel,
  atIso: string,
): OrderClientMarks {
  return { ...marks, reviewRequestedAt: atIso, reviewRequestChannel: channel };
}

/** «Nelūgt» (pirms lūguma) / «Atcelt» (pēc lūguma) - ieslēgt vai noņemt. */
export function withReviewOptOut(marks: OrderClientMarks, optOut: boolean, atIso: string): OrderClientMarks {
  if (optOut) return marks.reviewOptOutAt ? marks : { ...marks, reviewOptOutAt: atIso };
  const { reviewOptOutAt: _drop, ...rest } = marks;
  void _drop;
  return rest;
}

/** Dīlera sūtījums «Datu nav - atmaksa» vai «Atcelts»: pasūtījums nav izpildīts - atsauksmi nelūdz. */
export function isOrderCancelledByClientMarks(marks: OrderClientMarks | null | undefined): boolean {
  return (marks?.dealerSends ?? []).some((s) => s.situation === "cancelled" || s.situation === "no_data");
}

export function lastDealerSend(marks: OrderClientMarks | null | undefined): DealerSendRecord | null {
  const list = marks?.dealerSends ?? [];
  return list.length > 0 ? list[list.length - 1]! : null;
}

const RIGA_SHORT = new Intl.DateTimeFormat("lv-LV", {
  timeZone: "Europe/Riga",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** «19.11 14:32» Rīgas laikā. */
export function formatRigaDayTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const parts = Object.fromEntries(RIGA_SHORT.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  return `${parts.day}.${parts.month} ${parts.hour}:${parts.minute}`;
}

const RIGA_FULL = new Intl.DateTimeFormat("lv-LV", {
  timeZone: "Europe/Riga",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** «21.11.2026 14:32» Rīgas laikā. */
export function formatRigaDateTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const parts = Object.fromEntries(RIGA_FULL.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  return `${parts.day}.${parts.month}.${parts.year} ${parts.hour}:${parts.minute}`;
}

/** Sūtījuma veids klienta žurnālā. */
export const DEALER_SEND_KIND_LV: Record<DealerSendSituation, string> = {
  ready: "Atskaite gatava",
  no_data: "Datu nav - atmaksa",
  cancelled: "Atcelts",
};

/** Rinda zem «Sūtīt klientam»: «Nosūtīts klientam: 19.11.2026 14:32 (Atskaite gatava, e-pasts)» vai «Nav nosūtīts». */
export function dealerSendStatusLine(rec: DealerSendRecord | null): string {
  if (!rec) return "Nav nosūtīts";
  const extra = [
    DEALER_SEND_KIND_LV[rec.situation],
    DEALER_SEND_CHANNEL_LV[rec.channel].toLowerCase(),
    rec.offer ? "ar piedāvājumu" : "",
    rec.review ? "ar atsauksmi" : "",
    rec.files?.length ? `+${formatLvCount(rec.files.length, "fails", "faili")}` : "",
  ].filter(Boolean);
  return `Nosūtīts klientam: ${formatRigaDateTime(rec.at)} (${extra.join(", ")})`;
}

/** Servera maršrutiem: sūtījuma ieraksts no pieprasījuma laukiem (tie paši noteikumi kā `dealer_send`). */
export function dealerSendRecordFromInput(
  raw: { situation?: unknown; offer?: unknown; review?: unknown },
  channel: DealerSendChannel,
  atIso: string,
  fallbackSituation: DealerSendSituation,
  files?: DealerSentFile[],
): DealerSendRecord {
  const situation = isDealerSendSituation(raw.situation) ? raw.situation : fallbackSituation;
  const offer = situation === "ready" && (raw.offer === true || raw.offer === "true");
  const review = situation === "ready" && (raw.review === true || raw.review === "true");
  const sent = parseSentFiles(files);
  return { at: atIso, channel, situation, offer, review, ...(sent.length > 0 ? { files: sent } : {}) };
}

/** Pēc cik ilga laika gatavi dīlera dati bez sūtījuma sarakstā kļūst sarkani. */
export const DEALER_NOT_SENT_ALERT_MS = 2 * 60 * 60 * 1000;

/**
 * «Nav nosūtīts» atzīme pasūtījumu sarakstā: dati gatavi (`readyAt`) vairāk nekā pirms 2 h,
 * bet klientam pēc tam nekas nav sūtīts.
 */
export function dealerNotSentAlert(args: {
  readyAt: string | null | undefined;
  marks: OrderClientMarks | null | undefined;
  nowMs: number;
}): boolean {
  const t = Date.parse(args.readyAt ?? "");
  if (!Number.isFinite(t)) return false;
  if (args.nowMs - t < DEALER_NOT_SENT_ALERT_MS) return false;
  return (args.marks?.dealerSends ?? []).length === 0;
}

/**
 * Vai pasūtījums gaida atsauksmes lūgumu: izpildīts (piegādāts) pirms 2-30 dienām,
 * lūgums vēl nav sūtīts, nav B2B partneris.
 */
export function isAwaitingReviewRequest(args: {
  completedAt?: string | null;
  reviewRequestedAt?: string | null;
  b2b?: boolean;
  nowMs: number;
}): boolean {
  if (args.b2b || args.reviewRequestedAt) return false;
  const t = Date.parse(args.completedAt ?? "");
  if (!Number.isFinite(t)) return false;
  const age = args.nowMs - t;
  return age >= REVIEW_REQUEST_MIN_AGE_MS && age <= REVIEW_REQUEST_MAX_AGE_MS;
}

/** «pirms 3 d.» */
export function daysAgoLabel(iso: string, nowMs: number): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = Math.max(0, Math.floor((nowMs - t) / (24 * 60 * 60 * 1000)));
  return d === 0 ? "šodien" : `pirms ${d} d.`;
}
