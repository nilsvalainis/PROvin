"use client";

import { useIosDialogBack } from "@/components/admin/ios/useIosBack";
import { AdminSendErrorLine } from "@/components/admin/AdminSendErrorLine";
import { adminErrorLv } from "@/lib/admin-error-lv";
import { dealerEmailSignalRows, type EmailSignalRow } from "@/lib/email/dealer-email-signals";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { runBgSendWithConfirms } from "@/lib/admin-bg-jobs-client";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { useHoldAdminOverlayCover } from "@/lib/admin-overlay-cover";
import {
  AdminClientSendShell,
  cachedAdminMessageTemplatesDoc,
  ClientSendChannelTabs,
  ClientSendSubjectField,
  ClientSendTextField,
  clientSendBtnClass,
  clientSendPrimaryClass,
  clientSendSegClass,
  clientSendWaBtnClass,
  loadAdminMessageTemplatesDoc,
} from "@/components/admin/AdminClientSendShell";
import type { SendReportPrepared } from "@/components/admin/AdminSendReportDialog";
import { buildProvinDilerisPdfFilename } from "@/lib/audit-report-pdf-filename";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  buildDealerSendMessage,
  dealerSendWhatsappUrl,
  DEALER_SEND_SITUATION_LV,
  toggleDealerSendOption,
  type DealerSendChannel,
  type DealerSendOffer,
  type DealerSendOptions,
  type DealerSendSituation,
} from "@/lib/dealer-send-message";
import { applyB2bSignature } from "@/lib/messages/localized-templates";
import type { MessageTemplatesDoc } from "@/lib/messages/types";
import type { OrderClientMarks } from "@/lib/order-client-marks";
import { dealerToAuditPricing, formatEurFromCents } from "@/lib/order-upsell";
import { ADMIN_MOBILE_MQ } from "@/lib/admin-mobile-shell";
import { openWindowSyncThen, PDF_PREPARING_HTML } from "@/lib/admin-open-window";
import {
  dealerRefundAlreadyDoneLabel,
  dealerSendRefundButtonLabel,
  dealerStripeRefundErrorLv,
  planDealerSendRefund,
  type DealerRefundPrep,
} from "@/lib/admin-dealer-data-refund";
import { submitDealerStripeRefund } from "@/lib/admin-dealer-refund-submit";
import type { DealerDataJob } from "@/lib/dealer-data-job-types";
import type { DealerShadowFeedback, DealerShadowGate } from "@/lib/dealer-shadow-types";
import { AdminDealerShadowFeedback } from "@/components/admin/AdminDealerShadowGate";
import type { DealerReviewScore } from "@/lib/dealer-review-score";
import { AdminDealerReviewIndicator } from "@/components/admin/AdminDealerReviewCard";
import { AdminClientLangSegments } from "@/components/admin/AdminClientLangControl";
import { fetchCtrAutoAttachFiles } from "@/lib/ctr-order-files-client";
import { AdminDealerSendExtraFiles, type DealerExtraItem } from "@/components/admin/AdminDealerSendExtraFiles";
import { dealerExtraFilesError } from "@/lib/dealer-send-extra-files";
import {
  AuctionArchiveSendSection,
  auctionArchiveErrorLv,
  postAuctionArchive,
  useAuctionArchiveState,
} from "@/components/admin/AdminAuctionArchive";
import type { AuctionArchiveManualSource } from "@/lib/auction-archive-offer";
import type { DealerCoverageBadge, DealerDataRisk } from "@/lib/dealer-data-risk";
import { AdminDealerRiskNotice } from "@/components/admin/AdminDealerRiskNotice";
import {
  dealerSignalsMessageBlock,
  dealerSignalsMissingTranslations,
  dealerSignalsPdfRows,
  type DealerSignalTrMap,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import { dealerSignalsReportTranslate } from "@/components/admin/AdminDealerSignalsMenu";
import {
  auctionArchiveOfferSubject,
  auctionArchiveOfferText,
  auctionArchiveOfferWhatsappText,
  auctionArchiveReadySubject,
  auctionArchiveReadyText,
  auctionArchiveReadyWhatsappText,
} from "@/lib/email/auction-archive-email";

/** Sūtīšanas loga situācija: 3 dīlera situācijas + «Izsoļu arhīvs» (Nils 23.11). */
export type DealerSendMode = DealerSendSituation | "archive";

/** Ēnu režīms (Nils 22.11): spriedums + atsauksme sūtīšanas formā. Sūtīšanu NEbloķē. */
export type DealerSendShadow = {
  gate: DealerShadowGate | null | undefined;
  feedback: DealerShadowFeedback | null | undefined;
  busy: boolean;
  /** Pārbaude vēlreiz: atverot formu un pēc servera PDF (ar tā ceļu). */
  recheck: (trigger: "send_dialog" | "pdf", pdf?: { pathname: string } | null) => void;
  submitFeedback: (correct: boolean, note: string) => void;
};

/** Pasūtījuma darba zonas funkcijas, ko dīlera bloks saņem caur props (servera PDF + sūtīšana). */
export type DealerSendBridge = {
  customerPhoneDigits: string | null;
  /** Samaksātais centos (Stripe / maks). */
  paidCents: number | null;
  /** Pasūtījuma laiks (Stripe `created`, sekundes) - Black Friday piemaksai 79,99 €. */
  orderCreatedUnix?: number | null;
  /** Dīlera PDF sadaļa «Signāli ārpus dīlera datiem» ieslēgta (ar ķeksētu signālu) -> rinda e-pastā. */
  dealerSignalsOn?: boolean;
  /**
   * Saglabātais «Signāli» stāvoklis: «Datu nav (atmaksa)» gadījumā (dīlera datu nav, PDF nesūta)
   * ieslēgtie signāli nonāk pašā ziņā (Nils 28.11).
   */
  dealerSignals?: DealerSignalsState | null;
  /** `forSend` - tikai «Sūtīt»: «Signāli» piedāvājums top tagad un tā saite ir PDF (Nils 27.11). */
  prepareDealerPdf: (lang: ClientReportLang, opts?: { forSend?: boolean }) => Promise<SendReportPrepared>;
  /** Pasūtījums serverī ir jaunāks: ielādē to («Atsvaidzini» pie kļūdas). */
  refreshOrder?: () => Promise<boolean>;
  /** Tas pats servera ceļš kā «Sūtīt atskaiti» (versijas, Dropbox, «Izpildīts»), ar admina tekstu. */
  sendDealerReport: (input: {
    prepared: SendReportPrepared;
    lang: ClientReportLang;
    subject: string;
    text: string;
    /** Serveris ieraksta sūtījumu klienta saziņas žurnālā. */
    dealerSend?: { situation: DealerSendSituation; offer: boolean; review: boolean; signals?: readonly EmailSignalRow[] };
    /** Papildu faili/bildes e-pastā blakus dīlera PDF (Nils 27.11). */
    extraFiles?: File[];
  }) => Promise<{ sentTo: string; dealerMarks?: OrderClientMarks }>;
  /**
   * Tas pats fonā (Nils 02.12): PDF + e-pastu dara serveris, logu var aizvērt. `null` - fona darbi nav pieejami.
   */
  sendDealerReportBackground?: (input: {
    lang: ClientReportLang;
    subject: string;
    text: string;
    dealerSend?: { situation: DealerSendSituation; offer: boolean; review: boolean; signals?: readonly EmailSignalRow[] };
    extraFiles?: File[];
    confirmRecipientOverride?: boolean;
    allowRepeat?: boolean;
  }) => Promise<{ existing: boolean } | null>;
  /**
   * Pēc veiksmīgas dīlera datu (PDF) nosūtīšanas e-pastā: saglabā melnrakstu un atgriežas uz pasūtījumu sarakstu.
   * Atgriež kļūdas tekstu, ja saglabāšana neizdevās (tad paliek pasūtījumā).
   */
  onDealerDataSent?: (info: { sentTo: string; background?: boolean }) => Promise<string | null>;
};

type Props = {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  vin: string;
  b2b: boolean;
  customerEmail: string;
  defaultSituation: DealerSendMode;
  refundCents: number | null;
  pdfLang: ClientReportLang;
  bridge?: DealerSendBridge | null;
  onSent: (marks: OrderClientMarks | null, notice: string) => void;
  shadow?: DealerSendShadow | null;
  /** «Atsauksmes iespēja»: tikai indikators pie ķekša (ķeksis pats neieslēdzas). */
  review?: DealerReviewScore | null;
  /**
   * Signāli jau aizgāja atmaksas ziņā (`dealerRefundSignalsSentNote(job.refund)`, Nils 29.11):
   * «Signāli tekstā» noklusējumā izslēgts + piezīme, lai klients tos nesaņem divreiz.
   */
  signalsAlreadySentNote?: string | null;
  /** `job.refund.at` - B2B: vai atmaksa (kredīts / atlikums) jau veikta. */
  refundedAt?: string | null;
  /**
   * B2C «Datu nav (atmaksa)» / «Atcelts» (Nils 29.11): poga atmaksā caur atmaksas maršrutu un tikai
   * tad sūta ziņu - pēc tam atjauno darbu (atmaksas ieraksts) abos blokos.
   */
  onRefunded?: (job: DealerDataJob | null, marks: OrderClientMarks | null, notice: string) => void;
  /**
   * Reputācijas brīdinājums (Nils 02.12): jauns iegādāts Latvijā / maz ierakstu. Noklusējumu «Datu nav (atmaksa)»
   * izvēlas izsaucējs (`dealerSendDefaultWithRisk`); šeit - brīdinājums un teikums atmaksas ziņā.
   */
  risk?: DealerDataRisk | null;
  /** Pārklājuma žetons («Pārklājums: zems - Audi 2013-2016»). */
  coverage?: DealerCoverageBadge | null;
};

const seg = clientSendSegClass;
const btn = clientSendBtnClass;
const primary = clientSendPrimaryClass;
const waBtn = clientSendWaBtnClass;

/** Saderībai: citi logi to importē no šejienes. */
export { loadAdminMessageTemplatesDoc };

async function recordSend(body: Record<string, unknown>): Promise<OrderClientMarks | null> {
  try {
    const res = await fetch("/api/admin/order-client-marks", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dealer_send", ...body }),
    });
    const data = (await res.json().catch(() => ({}))) as { marks?: OrderClientMarks };
    return data.marks ?? null;
  } catch {
    return null;
  }
}

export function AdminDealerSendDialog({
  open,
  onClose,
  sessionId,
  vin,
  b2b,
  customerEmail,
  defaultSituation,
  refundCents,
  pdfLang,
  bridge,
  onSent,
  shadow = null,
  review = null,
  signalsAlreadySentNote = null,
  refundedAt = null,
  onRefunded,
  risk = null,
  coverage = null,
}: Props) {
  const newInLatvia = risk?.newInLatvia === true;
  /** Dīlera ierakstu skaits (1-3 -> teikums «Ierakstu ir maz» e-pastā). */
  const recordsCount = risk?.records?.count ?? null;
  const [channel, setChannel] = useState<DealerSendChannel>("email");
  const [situation, setSituation] = useState<DealerSendMode>(defaultSituation);
  const [opts, setOpts] = useState<DealerSendOptions>({ offer: false, review: false });
  const [offer, setOffer] = useState<DealerSendOffer | null>(null);
  const [doc, setDoc] = useState<MessageTemplatesDoc | null>(cachedAdminMessageTemplatesDoc);
  // Sākuma temats un teksts jau pirmajā renderēšanā (no veidnes), nevis tukši līdz efektam.
  // «Datu nav (atmaksa)»: signāli ziņā (Nils 28.11) - ķeksis redzams, ja sadaļa ieslēgta un ir ķeksēts signāls.
  const signalsState = bridge?.dealerSignals ?? null;
  const signalsCount = useMemo(() => dealerSignalsPdfRows(signalsState, "lv").length, [signalsState]);
  const [signalsInText, setSignalsInText] = useState(!signalsAlreadySentNote);
  const [signalsTr, setSignalsTr] = useState<DealerSignalTrMap | null>(null);
  const signalsBlockFor = (sit: DealerSendMode): string | null =>
    sit === "no_data" && signalsInText && signalsCount > 0 ? dealerSignalsMessageBlock(signalsState, pdfLang, signalsTr) || null : null;
  const [initialMsg] = useState(() =>
    buildDealerSendMessage({
      channel: "email",
      situation: defaultSituation === "archive" ? "no_data" : defaultSituation,
      b2b,
      vin,
      refundCents,
      doc: cachedAdminMessageTemplatesDoc(),
      lang: pdfLang,
      signalsLine: bridge?.dealerSignalsOn === true,
      signalsBlock: signalsBlockFor(defaultSituation),
      newInLatvia,
      recordsCount,
    }),
  );
  // Izsoļu arhīvs: stāvoklis tikai kamēr logs atvērts.
  const { state: arch, setState: setArch } = useAuctionArchiveState(sessionId, open);
  const [previewIds, setPreviewIds] = useState<string[]>([]);
  const [manualSources, setManualSources] = useState<AuctionArchiveManualSource[]>([]);
  // «Rādīt izsoļu cenas» (Nils 23.11, lēmums 4): noklusējumā izslēgts - cenas nav ne tekstā, ne PDF.
  const [showPrices, setShowPrices] = useState(false);
  const archMode = situation === "archive";
  const archReady = archMode && arch?.offer?.status === "chose_archive";
  const archBlocked =
    archMode && (arch?.offer?.status === "chose_refund" || arch?.offer?.status === "archive_sent" || arch?.offer?.status === "refunded");
  const archVisible = Boolean(arch && (arch.eligible || arch.offer)) || defaultSituation === "archive";
  const archSuggested = Boolean(arch?.eligible && !arch.offer && defaultSituation === "no_data");
  const [subject, setSubject] = useState(initialMsg.subject ?? "");
  const [text, setText] = useState(initialMsg.text);
  const [busy, setBusy] = useState<null | "offer" | "pdf" | "send">(null);
  const [err, setErr] = useState<string | null>(null);
  const [pdfLink, setPdfLink] = useState<SendReportPrepared | null>(null);
  // B2C atmaksas stāvoklis (tikai lasa): summa, vai jau atmaksāts (job vai Stripe pārvaldē).
  const b2cRefundRoute = sessionId.startsWith("cs_") && !b2b;
  const [refundPrep, setRefundPrep] = useState<DealerRefundPrep | null>(null);
  const [refundPrepErr, setRefundPrepErr] = useState<string | null>(null);
  const [refundPrepKey, setRefundPrepKey] = useState(0);
  const [extraItems, setExtraItems] = useState<DealerExtraItem[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Logs vienmēr atveras augšā (kanāls, situācija, piedāvājums redzami).
  useLayoutEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setChannel("email");
    setSituation(defaultSituation);
    setOpts({ offer: false, review: false });
    setErr(null);
    setPdfLink(null);
    setExtraItems([]);
    setPreviewIds([]);
    setManualSources([]);
    setShowPrices(false);
    setSignalsInText(!signalsAlreadySentNote);
    void loadAdminMessageTemplatesDoc().then((d) => d && setDoc(d));
  }, [open, defaultSituation, signalsAlreadySentNote]);

  // 01.01.2027 (Nils, RS5): saņemtās servisa grāmatas izdrukas jau pievienotas; katru var noņemt. B2B - nē.
  const [ctrFilesErr, setCtrFilesErr] = useState(false);
  useEffect(() => {
    if (!open || b2b) return;
    const ac = new AbortController();
    setCtrFilesErr(false);
    fetchCtrAutoAttachFiles(sessionId, ac.signal)
      .then((files) => {
        if (ac.signal.aborted || files.length === 0) return;
        setExtraItems((cur) => [...cur, ...files.map((file, i) => ({ id: `ctr${i}-${file.name}`, file, previewUrl: null }))]);
      })
      .catch(() => {
        if (!ac.signal.aborted) setCtrFilesErr(true);
      });
    return () => ac.abort();
  }, [open, b2b, sessionId]);

  useEffect(() => {
    if (!open || !b2cRefundRoute) return;
    let cancelled = false;
    setRefundPrep(null);
    setRefundPrepErr(null);
    void fetch(`/api/admin/dealer-data/refund?sessionId=${encodeURIComponent(sessionId)}`, { credentials: "include", cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, body: (await r.json().catch(() => ({}))) as Partial<DealerRefundPrep> & { error?: string } }))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (!ok) {
          setRefundPrepErr(dealerStripeRefundErrorLv(body.error));
          return;
        }
        setRefundPrep({
          allowed: body.allowed === true,
          reason: body.reason,
          amountCents: typeof body.amountCents === "number" ? body.amountCents : null,
          override: body.override === true,
          refunded: body.refunded ?? null,
        });
      })
      .catch(() => {
        if (!cancelled) setRefundPrepErr("Neizdevās pārbaudīt atmaksu - ziņu par atmaksu nesūta.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, b2cRefundRoute, sessionId, refundPrepKey]);

  const refundPlan = planDealerSendRefund({
    situation,
    sessionId,
    b2b,
    b2bRefunded: Boolean(refundedAt) || (refundCents != null && refundCents > 0),
    prep: refundPrep,
    prepError: refundPrepErr,
  });
  // Tekstā summa: jau atmaksātā vai tā, ko poga atmaksās.
  const msgRefundCents =
    refundCents ??
    (refundPlan.kind === "send_only" || refundPlan.kind === "refund_and_send" ? refundPlan.amountCents : null);

  // Ēnu režīms: atverot formu - pārbaude vēlreiz ar jaunāko melnrakstu (tikai spriedums).
  const shadowRef = useRef(shadow);
  useEffect(() => {
    shadowRef.current = shadow;
  }, [shadow]);
  useEffect(() => {
    if (open) shadowRef.current?.recheck("send_dialog");
  }, [open]);
  const recheckWithPdf = (prepared: SendReportPrepared) => shadowRef.current?.recheck("pdf", { pathname: prepared.pdfPathname });

  const paidCents = bridge?.paidCents ?? null;
  const orderCreatedUnix = bridge?.orderCreatedUnix ?? null;
  const offerPreview = useMemo(() => {
    const prior = paidCents != null && paidCents > 0 ? paidCents : null;
    if (prior == null) return null;
    return dealerToAuditPricing({ priorCents: prior, b2b, createdUnix: orderCreatedUnix });
  }, [paidCents, b2b, orderCreatedUnix]);
  const priceBox = offer ?? offerPreview;

  // Teksts pārģenerējas pēc katras izvēles (kanāls, situācija, ķekši).
  useEffect(() => {
    if (!open || situation !== "archive" || !arch) return;
    const ready = arch.offer?.status === "chose_archive";
    const sum = arch.offer && ready ? arch.offer.summary : arch.summary;
    // B2B paraksts tikai «PROVIN» (Nils 25.11).
    const sign = (t: string) => (b2b ? applyB2bSignature(t) : t);
    if (channel === "whatsapp") {
      setSubject("");
      setText(sign(ready ? auctionArchiveReadyWhatsappText(sum, pdfLang) : auctionArchiveOfferWhatsappText(sum, arch.paidCents, showPrices, pdfLang)));
    } else {
      setSubject(ready ? auctionArchiveReadySubject(sum, pdfLang) : auctionArchiveOfferSubject(sum, pdfLang));
      setText(sign(ready ? auctionArchiveReadyText(sum, showPrices, pdfLang) : auctionArchiveOfferText(sum, arch.paidCents, showPrices, pdfLang)));
    }
  }, [open, situation, channel, arch, showPrices, b2b, pdfLang]);

  // Piedāvājumā jau saglabātā izvēle (piem. «Sūtīt izsoļu arhīvu» pēc klienta «Jā»).
  const archOfferShowPrices = arch?.offer?.showPrices === true;
  useEffect(() => {
    if (open) setShowPrices(archOfferShowPrices);
  }, [open, archOfferShowPrices]);

  // Noklusējuma 2 bildes: pirmā + odometrs (makets 5A); Nils var mainīt.
  useEffect(() => {
    if (!open || !arch || previewIds.length > 0) return;
    const withThumb = arch.photos.filter((p) => p.thumb);
    if (withThumb.length === 0) return;
    const odo = withThumb.find((p) => /odomet/i.test(p.caption));
    setPreviewIds([withThumb[0]!.id, ...(odo && odo.id !== withThumb[0]!.id ? [odo.id] : withThumb[1] ? [withThumb[1].id] : [])]);
  }, [open, arch, previewIds.length]);

  // Labotā signālu teksta tulkojums klienta valodā (tas pats ceļš kā PDF); bez tā - standarta teksts klienta valodā.
  const signalsMissingKey = useMemo(() => {
    // «Datu nav» (signāli ziņā) un «Dati gatavi» (signāli piedāvājuma kartītē, makets A5a).
    if (!open || (situation !== "no_data" && situation !== "ready") || signalsCount === 0 || pdfLang === "lv") return "";
    const missing = dealerSignalsMissingTranslations(signalsState, pdfLang);
    return Object.keys(missing).length > 0 ? JSON.stringify(missing) : "";
  }, [open, situation, signalsCount, signalsState, pdfLang]);
  useEffect(() => {
    setSignalsTr(null);
    if (!signalsMissingKey || pdfLang === "lv") return;
    let cancelled = false;
    const missing = JSON.parse(signalsMissingKey) as DealerSignalTrMap;
    void dealerSignalsReportTranslate(sessionId)(pdfLang, missing)
      .then((tr) => {
        if (!cancelled) setSignalsTr(tr);
      })
      .catch(() => {
        /* standarta teksts klienta valodā */
      });
    return () => {
      cancelled = true;
    };
  }, [signalsMissingKey, pdfLang, sessionId]);
  const signalsBlock = signalsBlockFor(situation);

  useEffect(() => {
    if (!open || situation === "archive") return;
    const m = buildDealerSendMessage({
      channel,
      situation,
      b2b,
      vin,
      refundCents: msgRefundCents,
      offer: opts.offer ? offer : null,
      review: opts.review,
      doc,
      lang: pdfLang,
      signalsLine: bridge?.dealerSignalsOn === true,
      signalsBlock,
      newInLatvia,
      recordsCount,
    });
    setSubject(m.subject ?? "");
    setText(m.text);
  }, [open, channel, situation, b2b, vin, msgRefundCents, opts, offer, doc, pdfLang, bridge?.dealerSignalsOn, signalsBlock, newInLatvia, recordsCount]);

  const busyClose = useModalBackdropClose(onClose, busy === null);
  // 22.11 (Nils, iPhone): telefona doks (Kopēt VIN · VIN SCAN · PDF …) nedrīkst aizsegt «Sūtīt e-pastu».
  useHoldAdminOverlayCover(open);
  useIosDialogBack(open, onClose, busy !== null);

  const toggle = useCallback(
    async (which: keyof DealerSendOptions, checked: boolean) => {
      setErr(null);
      setOpts((cur) => toggleDealerSendOption(cur, which, checked));
      if (which !== "offer" || !checked || offer) return;
      setBusy("offer");
      try {
        const res = await fetch("/api/admin/order-upsell", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, kind: "dealer_to_audit" }),
        });
        const data = (await res.json().catch(() => ({}))) as Partial<DealerSendOffer> & { error?: string };
        if (!res.ok || !data.url || data.chargeCents == null || data.priorCents == null || data.targetCents == null) {
          setOpts((cur) => ({ ...cur, offer: false }));
          setErr(data.error === "already_settled" ? "Piedāvājums jau apmaksāts." : "Piedāvājuma saiti neizdevās izveidot.");
          return;
        }
        setOffer({ url: data.url, priorCents: data.priorCents, chargeCents: data.chargeCents, targetCents: data.targetCents });
      } catch {
        setOpts((cur) => ({ ...cur, offer: false }));
        setErr("Tīkla kļūda.");
      } finally {
        setBusy(null);
      }
    },
    [offer, sessionId],
  );

  const sendFlags = () => {
    const sit: DealerSendSituation = situation === "archive" ? "no_data" : situation;
    return { situation: sit, offer: sit === "ready" && opts.offer, review: sit === "ready" && opts.review };
  };

  /**
   * Sūtīšanai: karogi + (tikai «Dati gatavi» ar piedāvājumu, ne B2B) PDF «Signāli» rindas e-pasta piedāvājuma kartītei.
   * Tās pašas rindas, ko PDF; piedāvājuma loģika nemainās (bez piedāvājuma signālu kartītes nav).
   */
  const sendPayload = () => {
    const flags = sendFlags();
    if (flags.situation !== "ready" || !flags.offer || b2b) return flags;
    const signals = dealerEmailSignalRows(signalsState, pdfLang, signalsTr);
    return signals.length > 0 ? { ...flags, signals } : flags;
  };

  /** «Izsoļu arhīvs»: piedāvājums (pirms klienta izvēles) vai PDF (tikai pēc klienta «Jā»). */
  const sendArchive = async () => {
    if (!arch) return;
    if (archBlocked) {
      setErr("Klients jau izvēlējās atmaksu vai piedāvājums noslēgts.");
      return;
    }
    if (channel === "email" && !customerEmail.trim()) {
      setErr("Nav klienta e-pasta (sadaļa «Klienta dati»).");
      return;
    }
    if (channel === "email" && !subject.trim()) {
      setErr("Temats ir tukšs.");
      return;
    }
    setBusy("send");
    try {
      if (archReady && channel === "whatsapp") {
        // WhatsApp: PDF sagatavo un atver, Nils to pievieno ziņai; pēc tam atzīme «Arhīvs nosūtīts».
        const pdf = await postAuctionArchive({ action: "pdf", sessionId, showPrices });
        if (!pdf.ok || typeof pdf.data.url !== "string") {
          setErr(auctionArchiveErrorLv(pdf.data.error));
          return;
        }
        window.open(`${pdf.data.url}&dl=1`, "_blank", "noopener,noreferrer");
        window.open(dealerSendWhatsappUrl(bridge?.customerPhoneDigits, text.trim()), "_blank", "noopener,noreferrer");
        if (!window.confirm("PDF lejupielādēts un WhatsApp atvērts. Atzīmēt «Arhīvs nosūtīts», kad PDF aizsūtīts?")) return;
      }
      const post = (confirmRecipientOverride: boolean) =>
        postAuctionArchive({
          action: archReady ? "send_archive" : "send_offer",
          sessionId,
          channel,
          subject: subject.trim(),
          text: text.trim(),
          customerEmail: customerEmail.trim(),
          previewIds,
          manualSources,
          showPrices,
          // Klienta valoda: izvēles lapa, e-pasta HTML un atgādinājums tajā pašā valodā kā teksts.
          lang: pdfLang,
          ...(confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
        });
      let r = await post(false);
      if (
        r.status === 409 &&
        r.data.error === "recipient_mismatch" &&
        window.confirm(`${String(r.data.message ?? "Saņēmējs atšķiras no pasūtījumā saglabātā.")}\n\nSūtīt uz ${String(r.data.requested ?? customerEmail.trim())}?`)
      ) {
        r = await post(true);
      }
      if (!r.ok) {
        setErr(typeof r.data.message === "string" ? r.data.message : auctionArchiveErrorLv(r.data.error));
        return;
      }
      if (r.data.offer) setArch({ ...arch, offer: r.data.offer as NonNullable<typeof arch.offer> });
      if (!archReady && channel === "whatsapp") {
        window.open(dealerSendWhatsappUrl(bridge?.customerPhoneDigits, text.trim()), "_blank", "noopener,noreferrer");
      }
      onSent(
        null,
        archReady
          ? channel === "email"
            ? `Izsoļu arhīvs (PDF) nosūtīts uz ${String(r.data.to ?? customerEmail)}.`
            : "Atzīmēts: izsoļu arhīvs nosūtīts (WhatsApp)."
          : channel === "email"
            ? `Piedāvājums nosūtīts uz ${String(r.data.to ?? customerEmail)} - gaida klienta izvēli.`
            : "WhatsApp atvērts - gaida klienta izvēli (atbildi «1/2» atzīmē pasūtījumā).",
      );
      onClose();
    } finally {
      setBusy(null);
    }
  };

  /** E-pastu ieraksta serveris (atgriež `serverMarks`); WhatsApp vai servera ieraksta kļūdas gadījumā - šeit. */
  const finish = async (notice: string, serverMarks?: OrderClientMarks | null) => {
    const marks = serverMarks ?? (await recordSend({ sessionId, channel, ...sendFlags() }));
    onSent(marks, notice);
    onClose();
  };

  const downloadPdf = async () => {
    if (!bridge || busy) return;
    // Telefonā (iOS Safari) logs jāatver sinhroni pieskāriena brīdī, citādi pēc `await` to bloķē.
    const phonePre =
      typeof window !== "undefined" && window.matchMedia(ADMIN_MOBILE_MQ).matches ? openWindowSyncThen() : null;
    phonePre?.writeHtml(PDF_PREPARING_HTML);
    setBusy("pdf");
    setErr(null);
    try {
      const prepared = await bridge.prepareDealerPdf(pdfLang);
      setPdfLink(prepared);
      recheckWithPdf(prepared);
      if (phonePre) phonePre.navigate(prepared.downloadUrl);
      else window.open(prepared.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      phonePre?.close();
      setErr(adminErrorLv(e, "PDF netika izveidots."));
    } finally {
      setBusy(null);
    }
  };

  /**
   * B2C «Datu nav (atmaksa)» / «Atcelts» (Nils 29.11): vispirms Stripe atmaksa (atmaksas maršruts ar
   * visām garantijām - slēdzene, idempotence, ārējās atmaksas atpazīšana), ziņa TIKAI pēc veiksmes.
   * Jau atmaksātam - tikai ziņa. Paralēla atmaksas ceļa nav.
   */
  const sendWithRefund = async () => {
    if (refundPlan.kind === "loading") {
      setErr("Pārbauda atmaksu - mirkli.");
      return;
    }
    if (refundPlan.kind === "blocked") {
      setErr(refundPlan.message);
      return;
    }
    if (refundPlan.kind !== "refund_and_send" && refundPlan.kind !== "send_only") return;
    if (channel === "email" && !customerEmail.trim()) {
      setErr("Nav klienta e-pasta (sadaļa «Klienta dati»).");
      return;
    }
    if (channel === "email" && !subject.trim()) {
      setErr("Temats ir tukšs.");
      return;
    }
    const sendOnly = refundPlan.kind === "send_only";
    // WhatsApp logs jāatver sinhroni klikšķī (iOS); ja atmaksa neizdodas - aizver.
    const wa = channel === "whatsapp" ? openWindowSyncThen() : null;
    setBusy("send");
    try {
      const input = {
        sessionId,
        channel,
        subject,
        text,
        lang: pdfLang,
        customerEmail,
        override: refundPlan.kind === "refund_and_send" ? refundPlan.override : false,
        signalsIncluded: Boolean(signalsBlock),
        cancelled: situation === "cancelled",
        ...(sendOnly ? { sendIfAlreadyRefunded: true } : {}),
      };
      let r = await submitDealerStripeRefund(input);
      if (!r.ok && r.recipientMismatch && window.confirm(`${r.recipientMismatch.message}\n\nSūtīt uz ${r.recipientMismatch.requested}?`)) {
        r = await submitDealerStripeRefund({ ...input, confirmRecipientOverride: true });
      }
      if (!r.ok) {
        wa?.close();
        setErr(r.message);
        // Stāvoklis varēja mainīties (piem. atpazīta ārēja Stripe atmaksa) - pārlasa.
        if (r.job) onRefunded?.(r.job, null, "");
        setRefundPrepKey((k) => k + 1);
        return;
      }
      const amount = formatEurFromCents(refundPlan.amountCents);
      const head = r.alreadyRefunded
        ? `${dealerRefundAlreadyDoneLabel(sendOnly ? refundPlan.at : r.job?.refund?.at)}.`
        : `Atmaksāts ${amount}.`;
      if (channel === "whatsapp") {
        wa?.navigate(dealerSendWhatsappUrl(bridge?.customerPhoneDigits, text.trim()));
        const notice = `${head} WhatsApp atvērts.`;
        onRefunded?.(r.job, r.marks, notice);
        await finish(notice, r.marks);
        return;
      }
      if (!r.emailSent) {
        // Nauda atgriezta, ziņa nē: logs paliek atvērts; nākamā poga sūta tikai ziņu.
        onRefunded?.(r.job, r.marks, `${head} E-pasts NAV nosūtīts.`);
        setRefundPrepKey((k) => k + 1);
        setErr(`${head} E-pastu nosūtīt neizdevās - pārbaudi adresi un spied «Sūtīt e-pastu».`);
        return;
      }
      const notice = `${head} E-pasts nosūtīts uz ${r.to ?? customerEmail}.`;
      onRefunded?.(r.job, r.marks, notice);
      await finish(notice, r.marks);
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    if (busy) return;
    setErr(null);
    if (situation === "archive") {
      if (!text.trim()) {
        setErr("Teksts ir tukšs.");
        return;
      }
      await sendArchive();
      return;
    }
    if (!text.trim()) {
      setErr("Teksts ir tukšs.");
      return;
    }
    if (refundPlan.kind !== "none" && refundPlan.kind !== "b2b") {
      await sendWithRefund();
      return;
    }
    if (channel === "whatsapp") {
      window.open(dealerSendWhatsappUrl(bridge?.customerPhoneDigits, text.trim()), "_blank", "noopener,noreferrer");
      setBusy("send");
      await finish("WhatsApp atvērts.");
      setBusy(null);
      return;
    }
    if (!customerEmail.trim()) {
      setErr("Nav klienta e-pasta (sadaļa «Klienta dati»).");
      return;
    }
    if (!subject.trim()) {
      setErr("Temats ir tukšs.");
      return;
    }
    if (situation === "ready") {
      if (!bridge) {
        setErr("PDF sūtīšana šeit nav pieejama.");
        return;
      }
      const extraFiles = extraItems.map((x) => x.file);
      const preErr = dealerExtraFilesError(extraFiles);
      if (preErr) {
        setErr(preErr);
        return;
      }
      if (bridge.sendDealerReportBackground) {
        const sendBg = bridge.sendDealerReportBackground;
        setBusy("send");
        try {
          const r = await runBgSendWithConfirms((over) =>
            sendBg({
              lang: pdfLang,
              subject: subject.trim(),
              text: text.trim(),
              dealerSend: sendPayload(),
              ...(extraFiles.length > 0 ? { extraFiles } : {}),
              ...over,
            }),
          );
          if (r === "stopped") return;
          if (r) {
            // Žurnāla ierakstu (dealerSend) serveris izdara pēc veiksmīgas sūtīšanas.
            onSent(null, r.existing ? "Šis sūtījums jau notiek fonā." : "Sūta fonā - statuss stūrī.");
            onClose();
            if (bridge.onDealerDataSent) {
              const navErr = await bridge.onDealerDataSent({ sentTo: customerEmail.trim(), background: true });
              if (navErr) window.alert(navErr);
            }
            return;
          }
          // null - fona darbi nav pieejami: tālāk vecais ceļš.
        } catch (e) {
          setErr(adminErrorLv(e, "Neizdevās nosūtīt."));
          return;
        } finally {
          setBusy(null);
        }
      }
      setBusy("pdf");
      try {
        const prepared = await bridge.prepareDealerPdf(pdfLang, { forSend: true });
        recheckWithPdf(prepared);
        // PDF (ar bildēm) + faili kopā e-pasta limitā (18 MB) - kļūda logā pirms sūtīšanas.
        const sizeErr = dealerExtraFilesError(extraFiles, prepared.bytes);
        if (sizeErr) {
          setErr(sizeErr);
          return;
        }
        setBusy("send");
        const r = await bridge.sendDealerReport({
          prepared,
          lang: pdfLang,
          subject: subject.trim(),
          text: text.trim(),
          dealerSend: sendPayload(),
          ...(extraFiles.length > 0 ? { extraFiles } : {}),
        });
        const withFiles = extraFiles.length > 0 ? ` un ${extraFiles.length} ${extraFiles.length === 1 ? "failu" : "failiem"}` : "";
        await finish(`E-pasts ar PDF${withFiles} nosūtīts uz ${r.sentTo}.`, r.dealerMarks ?? null);
        if (bridge.onDealerDataSent) {
          const navErr = await bridge.onDealerDataSent({ sentTo: r.sentTo });
          if (navErr) window.alert(navErr);
        }
      } catch (e) {
        setErr(adminErrorLv(e, "Neizdevās nosūtīt."));
      } finally {
        setBusy(null);
      }
      return;
    }
    setBusy("send");
    try {
      type NotifyBody = {
        ok?: boolean;
        to?: string;
        message?: string;
        error?: string;
        requested?: string;
        marks?: OrderClientMarks;
      };
      const post = async (confirmRecipientOverride: boolean) => {
        const res = await fetch("/api/admin/dealer-data/notify-email", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            customerEmail: customerEmail.trim(),
            subject: subject.trim(),
            text: text.trim(),
            lang: pdfLang,
            ...(confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
            ...sendFlags(),
            ...(signalsBlock ? { signalsIncluded: true } : {}),
          }),
        });
        return { res, body: (await res.json().catch(() => ({}))) as NotifyBody };
      };
      let { res, body } = await post(false);
      if (
        res.status === 409 &&
        body.error === "recipient_mismatch" &&
        window.confirm(`${body.message ?? "Saņēmējs atšķiras no pasūtījumā saglabātā."}\n\nSūtīt uz ${body.requested ?? customerEmail.trim()}?`)
      ) {
        ({ res, body } = await post(true));
      }
      if (!res.ok || !body.ok) {
        setErr(body.message || body.error || `Nosūtīšana neizdevās (${res.status}).`);
        return;
      }
      await finish(`E-pasts nosūtīts uz ${body.to ?? customerEmail}.`, body.marks ?? null);
    } catch {
      setErr("Neizdevās sazināties ar serveri.");
    } finally {
      setBusy(null);
    }
  };

  if (!open) return null;

  const ready = situation === "ready";
  const filename = buildProvinDilerisPdfFilename(vin, pdfLang);
  const refundLabel =
    refundCents != null && refundCents > 0
      ? `${b2b ? "Atgriezts atlikumā" : "Atmaksāts"} ${formatEurFromCents(refundCents)}`
      : null;

  // Portālā uz body: dīlera bloka vecāku stacking konteksts citādi ielika logu zem telefona doka.
  // 22.11 (Nils, dators): uz body logs manto vietnes tumšās tēmas baltu teksta krāsu - krāsas čaulā norādītas tieši.
  const dialog = (
    <AdminClientSendShell
      kind="dealer"
      titleId="dealer-send-title"
      title="Sūtīt klientam"
      subtitle={<p className="amx-mut mt-0.5 truncate font-mono text-[11px] text-slate-500 max-md:text-[13px]">{vin}</p>}
      onClose={onClose}
      closeDisabled={busy !== null}
      backdropProps={busyClose}
      scrollRef={scrollRef}
      footer={
        <>
          <button type="button" className={`${btn} amx-btn max-md:flex-none`} disabled={busy !== null} onClick={onClose}>
            ← Atpakaļ
          </button>
          <button
            type="button"
            className={`${channel === "email" ? primary : waBtn} amx-btn amx-btn--primary max-md:flex-1`}
            disabled={
              busy !== null || (archMode && (!arch || archBlocked)) || refundPlan.kind === "blocked" || refundPlan.kind === "loading"
            }
            onClick={() => void send()}
          >
            {busy === "pdf" && channel === "email"
              ? "Gatavo PDF…"
              : busy === "send"
                ? refundPlan.kind === "refund_and_send"
                  ? "Atmaksā…"
                  : "Sūta…"
                : refundPlan.kind === "refund_and_send"
                  ? dealerSendRefundButtonLabel(refundPlan.amountCents, channel)
                  : channel === "email"
                  ? archMode
                    ? archReady
                      ? "Sūtīt izsoļu arhīvu"
                      : "Sūtīt piedāvājumu"
                    : "Sūtīt e-pastu"
                  : "Atvērt WhatsApp"}
          </button>
        </>
      }
    >
      <AdminDealerRiskNotice risk={risk} coverage={coverage} />
      <AdminClientLangSegments disabled={busy !== null} />
      <ClientSendChannelTabs channel={channel} onChange={setChannel} />

      <div>
        <p className="amx-mut mb-1 text-[10px] font-medium uppercase tracking-wide text-slate-500 max-md:text-[11.5px]">Situācija</p>
        <div className="amx-seg flex rounded-lg bg-slate-100 p-[3px]" role="tablist" aria-label="Situācija">
          {(archVisible ? (["ready", "no_data", "archive", "cancelled"] as const) : (["ready", "no_data", "cancelled"] as const)).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={situation === s} className={seg(situation === s)} onClick={() => setSituation(s)}>
              {s === "archive" ? (
                <>
                  {archSuggested ? <span aria-label="Ieteikts" className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#0061D2] align-middle" /> : null}
                  Izsoļu arhīvs
                </>
              ) : (
                DEALER_SEND_SITUATION_LV[s]
              )}
            </button>
          ))}
        </div>
      </div>

      {archMode ? (
        arch ? (
          <AuctionArchiveSendSection
            state={arch}
            previewIds={previewIds}
            onPreviewIds={setPreviewIds}
            manualSources={manualSources}
            onManualSources={setManualSources}
            disabled={busy !== null}
            showPrices={showPrices}
            onShowPrices={setShowPrices}
          />
        ) : (
          <p className="amx-mut text-[11.5px] text-slate-500">Ielādē izsoļu arhīvu…</p>
        )
      ) : ready ? (
        <div className="space-y-1.5">
          {priceBox ? (
            <label
              className={`amx-card flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 max-md:min-h-[54px] max-md:items-center max-md:gap-3 max-md:px-3.5 ${
                opts.offer ? "border-slate-900" : "border-slate-200"
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5 max-md:mt-0 max-md:h-[22px] max-md:w-[22px] max-md:accent-[var(--amx-acc)]"
                checked={opts.offer}
                disabled={busy !== null}
                onChange={(e) => void toggle("offer", e.target.checked)}
              />
              <div className="min-w-0 flex-1">
                <div className="amx-tx text-[12.5px] font-medium text-slate-900 max-md:text-[15px]">Piedāvājums PROVIN AUDITS</div>
                {opts.offer ? (
                  <div className="mt-1 grid grid-cols-[auto_auto] justify-start gap-x-4 text-[12px] text-slate-700">
                    <span>Jau samaksāts</span>
                    <span className="tabular-nums">{formatEurFromCents(priceBox.priorCents)}</span>
                    <span>Piemaksa</span>
                    <span className="tabular-nums">{formatEurFromCents(priceBox.chargeCents)}</span>
                    <span className="font-semibold">Kopā</span>
                    <span className="font-semibold tabular-nums">{formatEurFromCents(priceBox.targetCents)}</span>
                  </div>
                ) : null}
                {busy === "offer" ? <div className="text-[11px] text-slate-500">Veido saiti…</div> : null}
              </div>
            </label>
          ) : null}
          <label
            className={`amx-card flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 max-md:min-h-[54px] max-md:items-center max-md:gap-3 max-md:px-3.5 ${
              opts.review ? "border-slate-900" : "border-slate-200"
            }`}
          >
            <input
              type="checkbox"
              className="mt-0.5 max-md:mt-0 max-md:h-[22px] max-md:w-[22px] max-md:accent-[var(--amx-acc)]"
              checked={opts.review}
              disabled={busy !== null}
              onChange={(e) => void toggle("review", e.target.checked)}
            />
            <div>
              <div className="amx-tx text-[12.5px] font-medium text-slate-900 max-md:text-[15px]">Google atsauksmes lūgums</div>
              {review ? <AdminDealerReviewIndicator review={review} /> : null}
            </div>
          </label>
        </div>
      ) : (
        <div className="space-y-1.5">
          {situation === "no_data" && signalsCount > 0 ? (
            <label
              data-dealer-send-signals
              className={`amx-card flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 max-md:min-h-[54px] max-md:items-center max-md:gap-3 max-md:px-3.5 ${
                signalsInText ? "border-slate-900" : "border-slate-200"
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5 max-md:mt-0 max-md:h-[22px] max-md:w-[22px] max-md:accent-[var(--amx-acc)]"
                checked={signalsInText}
                disabled={busy !== null}
                onChange={(e) => setSignalsInText(e.target.checked)}
              />
              <div>
                <div className="amx-tx text-[12.5px] font-medium text-slate-900 max-md:text-[15px]">
                  Signāli tekstā ({signalsCount})
                </div>
                {signalsAlreadySentNote ? (
                  <div data-dealer-send-signals-sent className="amx-mut text-[11px] text-slate-500 max-md:text-[12.5px]">
                    {signalsAlreadySentNote}
                  </div>
                ) : null}
              </div>
            </label>
          ) : null}
          <div data-dealer-send-refund={refundPlan.kind}>
          {refundPlan.kind === "send_only" ? (
            <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              {dealerRefundAlreadyDoneLabel(refundPlan.at)} · {formatEurFromCents(refundPlan.amountCents)}
            </span>
          ) : refundPlan.kind === "refund_and_send" ? (
            <span className="inline-flex rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
              Nav atmaksāts - poga atmaksās {formatEurFromCents(refundPlan.amountCents)} uz karti, tad sūtīs
            </span>
          ) : refundPlan.kind === "blocked" ? (
            <span className="inline-flex rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
              {refundPlan.message}
            </span>
          ) : refundPlan.kind === "loading" ? (
            <span className="amx-mut text-[11px] text-slate-500">Pārbauda atmaksu…</span>
          ) : refundLabel && refundPlan.kind === "b2b" && refundPlan.refunded ? (
            <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              {refundLabel}
            </span>
          ) : refundPlan.kind === "b2b" && refundPlan.refunded ? (
            <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              Atmaksa veikta
            </span>
          ) : (
            <span className="inline-flex rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
              Atmaksa vēl nav veikta
            </span>
          )}
          </div>
        </div>
      )}

      {channel === "email" ? (
        <ClientSendSubjectField
          id="dealer-send-subj"
          value={subject}
          onChange={setSubject}
          disabled={busy !== null}
          recipient={customerEmail}
        />
      ) : null}

      <ClientSendTextField id="dealer-send-msg" value={text} onChange={setText} disabled={busy !== null} />

      {ready ? (
        <div className="amx-card flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 max-md:min-h-[54px] max-md:px-3.5">
          <div className="amx-tx flex min-w-0 items-center gap-2 text-[11.5px] text-slate-700 max-md:text-[14px]">
            <span className="rounded bg-rose-600 px-1 py-px text-[9px] font-bold text-white">PDF</span>
            <span className="truncate">{filename}</span>
          </div>
          {channel === "email" ? (
            <span className="flex items-center gap-2">
              <span className="amx-mut text-[11px] text-slate-500 max-md:text-[13px]">PDF pievienos automātiski</span>
              {/* Telefonā: servera PDF jaunā cilnē pilnā platumā (tas pats PDF, kas pievienosies). */}
              <button
                type="button"
                className="amx-btn amx-btn--sm md:hidden"
                disabled={busy !== null || !bridge}
                onClick={() => void downloadPdf()}
              >
                {busy === "pdf" ? "Gatavo…" : "Skatīt"}
              </button>
            </span>
          ) : pdfLink ? (
            <a className={btn + " amx-btn amx-btn--sm inline-flex items-center"} href={pdfLink.downloadUrl} target="_blank" rel="noopener noreferrer">
              Atvērt PDF
            </a>
          ) : (
            <button type="button" className={`${btn} amx-btn amx-btn--sm`} disabled={busy !== null || !bridge} onClick={() => void downloadPdf()}>
              {busy === "pdf" ? "Gatavo PDF…" : "Lejupielādēt PDF"}
            </button>
          )}
        </div>
      ) : null}

      {ready && channel === "email" && bridge ? (
        <>
          <AdminDealerSendExtraFiles items={extraItems} onChange={setExtraItems} disabled={busy !== null} />
          {ctrFilesErr ? (
            <p className="amx-tx--red text-[11.5px] text-rose-700 max-md:text-[13px]">Dīlera izdruku PDF neizdevās pievienot.</p>
          ) : null}
        </>
      ) : null}

      {archReady ? (
        <div className="amx-card flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 max-md:min-h-[54px] max-md:px-3.5">
          <div className="amx-tx flex min-w-0 items-center gap-2 text-[11.5px] text-slate-700 max-md:text-[14px]">
            <span className="rounded bg-rose-600 px-1 py-px text-[9px] font-bold text-white">PDF</span>
            <span className="truncate">Izsoļu arhīvs · {arch?.offer?.photos.length ?? 0} bildes</span>
          </div>
          <span className="amx-mut text-[11px] text-slate-500 max-md:text-[13px]">
            {channel === "email" ? "PDF pievienos automātiski" : "PDF lejupielādēsies"}
          </span>
        </div>
      ) : null}

      {shadow?.gate ? (
        <AdminDealerShadowFeedback
          gate={shadow.gate}
          feedback={shadow.feedback}
          busy={shadow.busy}
          onSubmit={shadow.submitFeedback}
        />
      ) : null}

      <AdminSendErrorLine
        error={err}
        className="amx-tx--red text-[11.5px] text-rose-700 max-md:text-[14px]"
        onRefresh={
          bridge?.refreshOrder
            ? async () => {
                const ok = (await bridge.refreshOrder?.()) ?? false;
                if (ok) {
                  setErr(null);
                  setPdfLink(null);
                }
                return ok;
              }
            : undefined
        }
      />
    </AdminClientSendShell>
  );

  if (typeof document === "undefined") return dialog;
  return createPortal(dialog, document.body);
}
