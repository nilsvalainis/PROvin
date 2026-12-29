"use client";

import { useIosDialogBack } from "@/components/admin/ios/useIosBack";
import { AdminSendErrorLine } from "@/components/admin/AdminSendErrorLine";
import { adminErrorLv } from "@/lib/admin-error-lv";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { useHoldAdminOverlayCover } from "@/lib/admin-overlay-cover";
import {
  AdminClientSendShell,
  cachedAdminMessageTemplatesDoc,
  ClientSendChannelTabs,
  ClientSendSubjectField,
  ClientSendTextField,
  clientSendBtnClass,
  clientSendLabelClass,
  clientSendPrimaryClass,
  clientSendSegClass,
  clientSendWaBtnClass,
  loadAdminMessageTemplatesDoc,
  type ClientSendChannel,
} from "@/components/admin/AdminClientSendShell";
import type { PreSendChecker, SendReportPrepared, SendReportRecipientRole, SendReportResult } from "@/components/admin/AdminSendReportDialog";
import { AdminDealerSendExtraFiles, type DealerExtraItem } from "@/components/admin/AdminDealerSendExtraFiles";
import { PreSendAlert } from "@/components/admin/AdminSourceConsistencyBar";
import { ADMIN_MOBILE_MQ } from "@/lib/admin-mobile-shell";
import { openWindowSyncThen, PDF_PREPARING_HTML } from "@/lib/admin-open-window";
import { sendReportAttachmentDisplay, type SendReportAttachmentInput } from "@/lib/admin-send-report-attachments";
import {
  AUDIT_SEND_CHECKS,
  AUDIT_SEND_CHECKS_EMPTY,
  AUDIT_SEND_PDF_KIND_LV,
  AUDIT_SEND_PDF_KINDS,
  AUDIT_SEND_SITUATION_LV,
  auditSendBlockedReason,
  auditSendChecksAfterPdfChange,
  auditSendChecksDone,
  auditSendInitialPdfKind,
  auditSendLangOptions,
  auditSendReviewDefault,
  buildAuditSendMessage,
  type AuditSendChecks,
  type AuditSendPdfKind,
  type AuditSendSituation,
} from "@/lib/audits-send-message";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { dealerSendWhatsappUrl } from "@/lib/dealer-send-message";
import { DEALER_EXTRA_MAX_FILES, DEALER_SEND_MAX_TOTAL_BYTES, dealerExtraFilesError, formatFileSize } from "@/lib/dealer-send-extra-files";
import type { MessageTemplatesDoc } from "@/lib/messages/types";
import { formatRigaDateTime } from "@/lib/order-client-marks";
import { ReportRecipientMismatchError } from "@/lib/report-recipient-guard";
import { runBgSendWithConfirms } from "@/lib/admin-bg-jobs-client";
import type { SourceIssue } from "@/lib/source-consistency";

/** Vecā forma pieejama 2 nedēļas (Nils 27.11) - pēc tam saiti «Vecā forma» noņem. */
export const AUDIT_SEND_OLD_FORM_UNTIL = "2026-12-11";

export type AuditSendInput = {
  prepared: SendReportPrepared;
  /** Sūtāmā PDF veids (B2B diskrēts - izvēle formā; citiem - pasūtījuma veids). */
  kind: AuditSendPdfKind;
  lang: ClientReportLang;
  attachmentIds: string[];
  extraFiles: File[];
  markComplete: boolean;
  saveDropbox: boolean;
  subject: string;
  text: string;
  /** `review` - Google atsauksmes lūgums nākamajā darba dienā (B2B vienmēr `false`). */
  auditSend: { situation: AuditSendSituation; b2b: boolean; consult: boolean; review: boolean; kind: AuditSendPdfKind };
  confirmRecipientOverride?: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  vin: string;
  /** «Audi A6 Avant 3.0 TDI» (B2C tekstam un pamatdatu pārbaudei). */
  car: string | null;
  /** Pamatdatu rinda pārbaudei (VIN · auto · numurs). */
  basicsLine: string;
  b2b: boolean;
  /** Pasūtījuma PDF veids (AUDITS vai BUSINESS) - sākums ne-B2B režīmā. */
  defaultKind: AuditSendPdfKind;
  recipientRole: SendReportRecipientRole;
  customerEmail: string;
  customerPhoneDigits: string | null;
  /** Sākuma valoda (partnera fiksētā vai pasūtījuma klienta valoda). */
  initialLang: ClientReportLang;
  /** Automātiski noteiktā valoda (punkts pie pogas). */
  autoLang: ClientReportLang | null;
  /** Partnera fiksētā valoda; cita valoda - tikai pēc `onUnlockLang` apstiprinājuma. */
  lockedLang: ClientReportLang | null;
  onUnlockLang: () => boolean;
  /** Valodas maiņa saglabājas pasūtījumā (tikai, ja nav partnera valodas). */
  onLangPersist?: (lang: ClientReportLang) => void;
  attachments: ReadonlyArray<SendReportAttachmentInput>;
  criticalIssues?: readonly SourceIssue[];
  /** «Gatavs / nav gatavs» ar iemesliem (tikai brīdina). */
  checkPreSend?: PreSendChecker;
  prepare: (kind: AuditSendPdfKind, lang: ClientReportLang) => Promise<SendReportPrepared>;
  /** WhatsApp ar jau sagatavotu PDF: met kļūdu, ja pasūtījums kopš tā mainīts (e-pastam to pārbauda `send`). */
  ensureFresh?: (prepared: SendReportPrepared) => Promise<void>;
  /** Pasūtījums serverī ir jaunāks: ielādē to («Atsvaidzini» pie kļūdas). */
  onRefreshOrder?: () => Promise<boolean>;
  send: (input: AuditSendInput) => Promise<SendReportResult>;
  /**
   * E-pasts fonā (Nils 02.12): PDF + sūtīšanu dara serveris, logu un pasūtījumu var aizvērt.
   * `prepared: null` - PDF veidos fona darbs. Atgriež `null`, ja fona darbi nav pieejami (tad - `send`).
   */
  sendBackground?: (
    input: Omit<AuditSendInput, "prepared"> & { prepared: SendReportPrepared | null; allowRepeat?: boolean },
  ) => Promise<{ existing: boolean } | null>;
  /** WhatsApp: «Izpildīts» atzīme (e-pastam to dara serveris). */
  setComplete: (complete: boolean) => Promise<void>;
  /** WhatsApp sūtījuma ieraksts žurnālā. */
  recordWhatsapp: (input: {
    situation: AuditSendSituation;
    lang: ClientReportLang;
    b2b: boolean;
    review: boolean;
    kind: AuditSendPdfKind;
    pdf: string;
  }) => Promise<void>;
  /** «Vecā forma» (AdminSendReportDialog). */
  onOpenOldForm: () => void;
  /** Pēc nosūtīšanas «Aizvērt»: saglabā melnrakstu un atgriežas sarakstā (`background` - sūta fonā). */
  onDone: (info?: { background?: boolean }) => void;
  /** B2C pēc e-pasta: «WhatsApp: atskaite nosūtīta». */
  whatsappPingHref: string | null;
};

type Sent = {
  channel: ClientSendChannel;
  sentTo: string;
  version: number | null;
  files: number;
  bytes: number;
  dropbox: string;
  completed: boolean;
  /** Sūtītā PDF faila nosaukums. */
  pdf: string;
};

const UNDO_SECONDS = 30;

export function AdminAuditSendDialog(props: Props) {
  const {
    open,
    onClose,
    vin,
    car,
    basicsLine,
    b2b,
    defaultKind,
    recipientRole,
    customerEmail,
    customerPhoneDigits,
    initialLang,
    autoLang,
    lockedLang,
    onUnlockLang,
    onLangPersist,
    attachments,
    criticalIssues,
    checkPreSend,
    prepare,
    ensureFresh,
    onRefreshOrder,
    send,
    sendBackground,
    setComplete,
    recordWhatsapp,
    onOpenOldForm,
    onDone,
    whatsappPingHref,
  } = props;
  const [channel, setChannel] = useState<ClientSendChannel>("email");
  const [situation, setSituation] = useState<AuditSendSituation>("ready");
  const [lang, setLang] = useState<ClientReportLang>(initialLang);
  const [kind, setKind] = useState<AuditSendPdfKind>(() => auditSendInitialPdfKind({ b2b, orderKind: defaultKind }));
  const [doc, setDoc] = useState<MessageTemplatesDoc | null>(cachedAdminMessageTemplatesDoc);
  const [initialMsg] = useState(() =>
    buildAuditSendMessage({ channel: "email", situation: "ready", b2b, vin, car, lang: initialLang, doc: cachedAdminMessageTemplatesDoc() }),
  );
  const [subject, setSubject] = useState(initialMsg.subject ?? "");
  const [text, setText] = useState(initialMsg.text);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(attachments.map((a) => a.id)));
  const [extraItems, setExtraItems] = useState<DealerExtraItem[]>([]);
  const [consult, setConsult] = useState(!b2b);
  const [reviewAsk, setReviewAsk] = useState(() => auditSendReviewDefault(b2b));
  const [saveDropbox, setSaveDropbox] = useState(true);
  const [markDone, setMarkDone] = useState(true);
  const [checks, setChecks] = useState<AuditSendChecks>(AUDIT_SEND_CHECKS_EMPTY);
  const [prepared, setPrepared] = useState<{
    p: SendReportPrepared;
    kind: AuditSendPdfKind;
    lang: ClientReportLang;
    at: string;
  } | null>(null);
  const [busy, setBusy] = useState<null | "pdf" | "send">(null);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  /** Fona darbs izveidots (`existing` - tas pats jau notika). */
  const [bgQueued, setBgQueued] = useState<{ existing: boolean } | null>(null);
  const [undoLeft, setUndoLeft] = useState(0);
  const [undone, setUndone] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setChannel("email");
    setSituation("ready");
    setLang(initialLang);
    setKind(auditSendInitialPdfKind({ b2b, orderKind: defaultKind }));
    setPicked(new Set(attachments.map((a) => a.id)));
    setExtraItems([]);
    setConsult(!b2b);
    setReviewAsk(auditSendReviewDefault(b2b));
    setSaveDropbox(true);
    setMarkDone(true);
    setChecks(AUDIT_SEND_CHECKS_EMPTY);
    setPrepared(null);
    setErr(null);
    setSent(null);
    setBgQueued(null);
    setUndoLeft(0);
    setUndone(false);
    void loadAdminMessageTemplatesDoc().then((d) => d && setDoc(d));
    // Atverot tikai; pielikumu saraksts loga laikā nemainās.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Temats un teksts pārģenerējas pēc valodas, kanāla un situācijas (rediģēto tekstu pārraksta izvēles maiņa).
  useEffect(() => {
    if (!open) return;
    const m = buildAuditSendMessage({ channel, situation, b2b, vin, car, lang, doc });
    setSubject(m.subject ?? "");
    setText(m.text);
  }, [open, channel, situation, b2b, vin, car, lang, doc]);

  useEffect(() => {
    if (undoLeft <= 0) return;
    const t = window.setTimeout(() => setUndoLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [undoLeft]);

  const busyClose = useModalBackdropClose(onClose, busy === null);
  // Telefona doks nedrīkst aizsegt «Sūtīt» pogu (22.11).
  useHoldAdminOverlayCover(open);
  useIosDialogBack(open, onClose, busy !== null);

  const langOptions = auditSendLangOptions(b2b);
  const pdfFresh = prepared && prepared.lang === lang && prepared.kind === kind ? prepared : null;
  const preSend = useMemo(
    () => (open ? (checkPreSend?.({ kind, lang, prepared: pdfFresh?.p ?? null }) ?? null) : null),
    [open, checkPreSend, kind, lang, pdfFresh],
  );

  const totals = useMemo(() => {
    const port = attachments.filter((a) => picked.has(a.id));
    const files = port.length + extraItems.length;
    const bytes =
      port.reduce((s, a) => s + (typeof a.size === "number" && a.size > 0 ? a.size : 0), 0) +
      extraItems.reduce((s, x) => s + x.file.size, 0);
    return { files, bytes };
  }, [attachments, picked, extraItems]);

  const blocked = auditSendBlockedReason({ checks, busy: busy !== null, channel, email: customerEmail, subject, text });
  const done = auditSendChecksDone(checks);

  const changeLang = (l: ClientReportLang) => {
    if (l === lang || busy) return;
    if (lockedLang && l !== lockedLang && !onUnlockLang()) return;
    setLang(l);
    setChecks((c) => auditSendChecksAfterPdfChange(c));
    if (!lockedLang) onLangPersist?.(l);
  };
  const changeKind = (k: AuditSendPdfKind) => {
    if (k === kind || busy) return;
    setKind(k);
    setChecks((c) => auditSendChecksAfterPdfChange(c));
  };
  const changeSituation = (s: AuditSendSituation) => {
    if (s === situation) return;
    setSituation(s);
    setChecks((c) => auditSendChecksAfterPdfChange(c));
  };

  const doPrepare = async (): Promise<SendReportPrepared> => {
    const p = await prepare(kind, lang);
    setPrepared({ p, kind, lang, at: new Date().toISOString() });
    return p;
  };

  const refreshOrder = onRefreshOrder
    ? async () => {
        const ok = await onRefreshOrder();
        if (ok) {
          setErr(null);
          setPrepared(null);
          setChecks((c) => auditSendChecksAfterPdfChange(c));
        }
        return ok;
      }
    : undefined;

  const viewPdf = async (refresh: boolean) => {
    if (busy) return;
    if (!refresh && pdfFresh) {
      window.open(pdfFresh.p.downloadUrl, "_blank", "noopener,noreferrer");
      return;
    }
    // Telefonā (iOS Safari) logs jāatver sinhroni pieskāriena brīdī.
    const phonePre =
      typeof window !== "undefined" && window.matchMedia(ADMIN_MOBILE_MQ).matches ? openWindowSyncThen() : null;
    phonePre?.writeHtml(PDF_PREPARING_HTML);
    setBusy("pdf");
    setErr(null);
    try {
      const p = await doPrepare();
      if (refresh) setChecks((c) => auditSendChecksAfterPdfChange(c));
      if (phonePre) phonePre.navigate(p.downloadUrl);
      else window.open(p.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      phonePre?.close();
      setErr(adminErrorLv(e, "PDF netika izveidots."));
    } finally {
      setBusy(null);
    }
  };

  const sendNow = async () => {
    if (blocked) return;
    setErr(null);
    if (channel === "whatsapp") {
      // Abi logi jāatver klikšķa brīdī: pēc `await` Safari tos bloķē, bet sūtījums tiktu atzīmēts kā nosūtīts.
      // Telefonā otru logu var neatvērt, tāpēc tur svarīgākais (WhatsApp) ir pirmais.
      const phone = typeof window !== "undefined" && window.matchMedia(ADMIN_MOBILE_MQ).matches;
      const waFirst = phone ? openWindowSyncThen() : null;
      const pdfWin = openWindowSyncThen();
      const waWin = waFirst ?? openWindowSyncThen();
      pdfWin.writeHtml(PDF_PREPARING_HTML);
      let opened = false;
      setBusy("pdf");
      try {
        if (pdfFresh) await ensureFresh?.(pdfFresh.p);
        const p = pdfFresh?.p ?? (await doPrepare());
        pdfWin.navigate(p.downloadUrl);
        if (waWin.window) waWin.window.opener = null;
        waWin.navigate(dealerSendWhatsappUrl(customerPhoneDigits, text.trim()));
        opened = true;
        setBusy("send");
        await recordWhatsapp({ situation, lang, b2b, review: !b2b && reviewAsk, kind, pdf: p.filename });
        let completed = false;
        if (markDone) {
          try {
            await setComplete(true);
            completed = true;
          } catch {
            setErr("Neizdevās atzīmēt «Izpildīts».");
          }
        }
        setSent({
          channel,
          sentTo: "",
          version: null,
          files: 1,
          bytes: p.bytes,
          dropbox: "nav saglabāts (WhatsApp)",
          completed,
          pdf: p.filename,
        });
        if (completed) setUndoLeft(UNDO_SECONDS);
      } catch (e) {
        if (!opened) {
          pdfWin.close();
          waWin.close();
        }
        setErr(adminErrorLv(e, "PDF netika izveidots."));
      } finally {
        setBusy(null);
      }
      return;
    }
    const extraFiles = extraItems.map((x) => x.file);
    const preErr = dealerExtraFilesError(extraFiles);
    if (preErr) {
      setErr(preErr);
      return;
    }
    if (totals.files > DEALER_EXTRA_MAX_FILES) {
      setErr(`Var pievienot līdz ${DEALER_EXTRA_MAX_FILES} failiem.`);
      return;
    }
    const baseInput = {
      kind,
      lang,
      attachmentIds: attachments.filter((a) => picked.has(a.id)).map((a) => a.id),
      extraFiles,
      markComplete: markDone,
      saveDropbox,
      subject: subject.trim(),
      text: text.trim(),
      auditSend: { situation, b2b, consult: !b2b && consult, review: !b2b && reviewAsk, kind },
    };
    if (sendBackground) {
      setBusy("send");
      try {
        const freshPdf = pdfFresh?.p ?? null;
        if (freshPdf && totals.bytes + freshPdf.bytes > DEALER_SEND_MAX_TOTAL_BYTES) {
          setErr(`Par lielu e-pastam: PDF ${formatFileSize(freshPdf.bytes)} + pielikumi ${formatFileSize(totals.bytes)}. Noņem kādu failu.`);
          return;
        }
        const r = await runBgSendWithConfirms((over) => sendBackground({ ...baseInput, prepared: freshPdf, ...over }));
        if (r === "stopped") return;
        if (r) {
          setPrepared(null);
          setBgQueued(r);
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
      const p = pdfFresh?.p ?? (await doPrepare());
      if (totals.bytes + p.bytes > DEALER_SEND_MAX_TOTAL_BYTES) {
        setErr(
          `Par lielu e-pastam: PDF ${formatFileSize(p.bytes)} + pielikumi ${formatFileSize(totals.bytes)} (kopā līdz ${formatFileSize(DEALER_SEND_MAX_TOTAL_BYTES)}). Noņem kādu failu.`,
        );
        return;
      }
      setBusy("send");
      const input: AuditSendInput = {
        prepared: p,
        kind,
        lang,
        attachmentIds: attachments.filter((a) => picked.has(a.id)).map((a) => a.id),
        extraFiles,
        markComplete: markDone,
        saveDropbox,
        subject: subject.trim(),
        text: text.trim(),
        auditSend: { situation, b2b, consult: !b2b && consult, review: !b2b && reviewAsk, kind },
      };
      let r: SendReportResult;
      try {
        r = await send(input);
      } catch (e) {
        if (!(e instanceof ReportRecipientMismatchError)) throw e;
        if (!window.confirm(`${e.message}\n\nSaglabātais: ${e.stored || "-"}\nSūtīt uz ${e.requested}?`)) return;
        r = await send({ ...input, confirmRecipientOverride: true });
      }
      setPrepared(null);
      setSent({
        channel,
        sentTo: r.sentTo,
        version: r.version,
        files: 1 + totals.files,
        bytes: p.bytes + totals.bytes,
        dropbox: r.dropboxPath ?? r.dropboxError ?? "nav saglabāts",
        completed: Boolean(r.completedAt),
        pdf: p.filename,
      });
      if (r.completedAt) setUndoLeft(UNDO_SECONDS);
    } catch (e) {
      setErr(adminErrorLv(e, "Neizdevās nosūtīt."));
    } finally {
      setBusy(null);
    }
  };

  const undo = async () => {
    setUndoLeft(0);
    try {
      await setComplete(false);
      setUndone(true);
    } catch {
      setErr("Neizdevās atsaukt atzīmi «Izpildīts».");
    }
  };

  if (!open) return null;

  const off = busy !== null;
  const segRow = (
    <div className="grid gap-3 md:grid-cols-2">
      <div>
        <p className={clientSendLabelClass}>Valoda</p>
        <div className="amx-seg flex rounded-lg bg-slate-100 p-[3px]" role="tablist" aria-label="Valoda">
          {langOptions.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={lang === l}
              className={clientSendSegClass(lang === l)}
              disabled={off}
              title={lockedLang && l !== lockedLang ? `Partnera valoda: ${lockedLang.toUpperCase()}` : undefined}
              onClick={() => changeLang(l)}
            >
              {autoLang === l ? (
                <span aria-label="Noteikts automātiski" className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-[#2563eb] align-middle" />
              ) : null}
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        {lockedLang ? (
          <p className="amx-mut mt-0.5 text-[11px] text-slate-500 max-md:text-[13px]">Partnera valoda: {lockedLang.toUpperCase()}</p>
        ) : null}
      </div>
      <div>
        <p className={clientSendLabelClass}>Kanāls</p>
        <ClientSendChannelTabs channel={channel} onChange={setChannel} disabled={off} />
      </div>
    </div>
  );

  // B2B diskrēts (Nils 30.11): kāds PDF tiek sūtīts; pēc noklusējuma PROVIN Business.
  const kindRow = b2b ? (
    <div data-audit-send-kind>
      <p className={clientSendLabelClass}>Atskaites veids</p>
      <div className="amx-seg flex rounded-lg bg-slate-100 p-[3px]" role="tablist" aria-label="Atskaites veids">
        {AUDIT_SEND_PDF_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className={clientSendSegClass(kind === k)}
            disabled={off}
            onClick={() => changeKind(k)}
          >
            {AUDIT_SEND_PDF_KIND_LV[k]}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  const situationRow = (
    <div>
      <p className={clientSendLabelClass}>Situācija</p>
      <div className="amx-seg flex rounded-lg bg-slate-100 p-[3px]" role="tablist" aria-label="Situācija">
        {(["ready", "fixed"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={situation === s}
            className={clientSendSegClass(situation === s)}
            disabled={off}
            onClick={() => changeSituation(s)}
          >
            {AUDIT_SEND_SITUATION_LV[s]}
          </button>
        ))}
      </div>
    </div>
  );

  const fields = (
    <div className="space-y-3">
      {channel === "email" ? (
        <ClientSendSubjectField id="audit-send-subj" value={subject} onChange={setSubject} disabled={off} recipient={customerEmail} />
      ) : (
        <p className="amx-mut text-[11px] text-slate-500 max-md:text-[13px]">
          WhatsApp: {customerPhoneDigits ? `+${customerPhoneDigits}` : <span className="text-rose-600">nav tālruņa - izvēle WhatsApp pusē</span>}
        </p>
      )}
      <ClientSendTextField id="audit-send-msg" value={text} onChange={setText} disabled={off} />
    </div>
  );

  const pdfCard = (
    <div data-audit-send-pdf>
      <p className={clientSendLabelClass}>Atskaite (PDF)</p>
      <div className="amx-card rounded-lg border border-slate-200 px-3 py-2 max-md:px-3.5">
        <div className="amx-tx flex min-w-0 items-center gap-2 text-[11.5px] text-slate-700 max-md:text-[14px]">
          <span className="rounded bg-rose-600 px-1 py-px text-[9px] font-bold text-white">PDF</span>
          <span className="truncate font-medium">{pdfFresh ? pdfFresh.p.filename : "Tiks izveidots no jaunākā melnraksta"}</span>
        </div>
        <p className="amx-mut mt-1 text-[11px] tabular-nums text-slate-500 max-md:text-[12.5px]">
          {pdfFresh
            ? `${situation === "fixed" ? "Labota versija · " : ""}${b2b ? `${AUDIT_SEND_PDF_KIND_LV[kind]} · ` : ""}${lang.toUpperCase()} · ${formatRigaDateTime(pdfFresh.at)} · ${formatFileSize(pdfFresh.p.bytes)}`
            : `${b2b ? `${AUDIT_SEND_PDF_KIND_LV[kind]} · ` : ""}${lang.toUpperCase()} · PDF top serverī, sūtot - automātiski`}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={`${clientSendBtnClass} amx-btn amx-btn--sm`} disabled={off} onClick={() => void viewPdf(false)}>
            {busy === "pdf" ? "Gatavo PDF…" : "Skatīt PDF"}
          </button>
          {pdfFresh ? (
            <button type="button" className={`${clientSendBtnClass} amx-btn amx-btn--sm max-md:hidden`} disabled={off} onClick={() => void viewPdf(true)}>
              Atjaunot
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  const pct = Math.min(100, ((totals.bytes + (pdfFresh?.p.bytes ?? 0)) / DEALER_SEND_MAX_TOTAL_BYTES) * 100);
  const attachmentsCard =
    channel === "whatsapp" ? (
      <div>
        <p className={clientSendLabelClass}>Pielikumi</p>
        <p className="amx-card amx-mut rounded-lg border border-slate-200 px-3 py-2 text-[12px] text-slate-500 max-md:text-[13.5px]">
          WhatsApp: PDF lejupielādēsies, pievieno ziņai.
        </p>
      </div>
    ) : (
      <div data-audit-send-attachments>
        <p className={`${clientSendLabelClass} flex justify-between gap-2`}>
          <span>Pielikumi no portfeļa</span>
          <span className="normal-case tracking-normal tabular-nums">
            {1 + totals.files} / {DEALER_EXTRA_MAX_FILES}
          </span>
        </p>
        <div className="amx-card space-y-2 rounded-lg border border-slate-200 px-3 py-2 max-md:px-3.5">
          {attachments.length > 0 ? (
            <ul className="space-y-0.5" aria-label="Pielikumi no portfeļa">
              {attachments.map((a) => {
                const row = sendReportAttachmentDisplay(a);
                return (
                  <li key={a.id}>
                    <label className="flex min-h-[34px] cursor-pointer items-center gap-2.5 text-[12.5px] text-slate-800 max-md:min-h-11 max-md:text-[14px]">
                      <input
                        type="checkbox"
                        className="max-md:h-[22px] max-md:w-[22px]"
                        disabled={off}
                        checked={picked.has(a.id)}
                        onChange={(e) =>
                          setPicked((cur) => {
                            const n = new Set(cur);
                            if (e.target.checked) n.add(a.id);
                            else n.delete(a.id);
                            return n;
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 truncate" title={row.title}>
                        {row.name}
                      </span>
                      {row.sizeLabel ? <span className="shrink-0 text-[11.5px] tabular-nums text-slate-500">{row.sizeLabel}</span> : null}
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="amx-mut text-[12px] text-slate-500">Portfelī failu nav - tikai atskaites PDF.</p>
          )}
          <div>
            <div className="h-1 overflow-hidden rounded-full bg-slate-100">
              <i className="block h-full rounded-full bg-[#1d1d1f]" style={{ width: `${pct.toFixed(1)}%` }} />
            </div>
            <p className="amx-mut mt-1 text-[11px] tabular-nums text-slate-500">
              {formatFileSize(totals.bytes + (pdfFresh?.p.bytes ?? 0))} no {formatFileSize(DEALER_SEND_MAX_TOTAL_BYTES)}
              {pdfFresh ? " · ar PDF" : " · bez PDF"}
            </p>
          </div>
        </div>
        <div className="mt-2">
          <AdminDealerSendExtraFiles items={extraItems} onChange={setExtraItems} disabled={off} />
        </div>
      </div>
    );

  const optionRow = (label: string, checked: boolean, onChange: (v: boolean) => void, disabled = false, dataAttr?: string) => (
    <label
      {...(dataAttr ? { [dataAttr]: "" } : {})}
      className={`flex min-h-[34px] items-center gap-2.5 text-[12.5px] text-slate-800 max-md:min-h-11 max-md:text-[14px] ${disabled ? "opacity-50" : "cursor-pointer"}`}
    >
      <input
        type="checkbox"
        className="max-md:h-[22px] max-md:w-[22px]"
        disabled={off || disabled}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
  const optionsCard = (
    <div>
      <p className={clientSendLabelClass}>Opcijas</p>
      <div className="amx-card rounded-lg border border-slate-200 px-3 py-1 max-md:px-3.5">
        {!b2b && channel === "email" ? optionRow("Konsultācijas bloks e-pastā", consult, setConsult) : null}
        {/* Kā vecajā formā: B2B - izslēgts un neaktīvs. Lūgums - atsevišķs e-pasts nākamajā darba dienā. */}
        {optionRow("Lūgt Google atsauksmi", !b2b && reviewAsk, setReviewAsk, b2b, "data-audit-send-review")}
        {channel === "email" ? optionRow("Kopija Dropbox /_PROv/", saveDropbox, setSaveDropbox) : null}
        {optionRow("Pēc nosūtīšanas atzīmēt «Izpildīts»", markDone, setMarkDone)}
      </div>
    </div>
  );

  const issues = criticalIssues?.length ?? 0;
  const checkInfo: [string, string, boolean][] = [
    [
      AUDIT_SEND_CHECKS[0],
      pdfFresh
        ? `${pdfFresh.p.filename} · ${formatRigaDateTime(pdfFresh.at)} · ${formatFileSize(pdfFresh.p.bytes)}`
        : "Atver «Skatīt PDF» - jaunākais melnraksts",
      false,
    ],
    [AUDIT_SEND_CHECKS[1], "Visi lauki, par kuriem kādā avotā ir dati", false],
    [AUDIT_SEND_CHECKS[2], basicsLine || vin, false],
    [AUDIT_SEND_CHECKS[3], issues > 0 ? `Kritiskas pretrunas: ${issues}` : "0 kritisku pretrunu", issues > 0],
  ];
  const checklist = (
    <div data-audit-send-checklist className="amx-card overflow-hidden rounded-lg border border-slate-200">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 text-[12.5px] font-semibold text-slate-900 max-md:text-[14px]">
        <span>Pārbaude pirms sūtīšanas</span>
        <span
          className={`rounded-full px-2 py-px text-[11.5px] font-semibold tabular-nums ${
            done === AUDIT_SEND_CHECKS.length ? "bg-[#e6f6ec] text-[#15803d]" : "bg-slate-100 text-slate-700"
          }`}
        >
          {done} / {AUDIT_SEND_CHECKS.length}
        </span>
      </div>
      {checkInfo.map(([title, info, red], i) => (
        <label key={title} className="flex cursor-pointer items-start gap-2.5 border-t border-slate-100 px-3 py-2 first-of-type:border-t-0 max-md:py-2.5">
          <input
            type="checkbox"
            className="mt-0.5 max-md:h-[22px] max-md:w-[22px]"
            disabled={off}
            checked={checks[i]}
            onChange={(e) =>
              setChecks((c) => {
                const n = [...c] as [boolean, boolean, boolean, boolean];
                n[i] = e.target.checked;
                return n;
              })
            }
          />
          <span className="min-w-0">
            <span className="block text-[12.5px] font-medium text-slate-900 max-md:text-[14px]">{title}</span>
            <span className={`block break-words text-[11.5px] tabular-nums max-md:text-[12.5px] ${red ? "text-rose-700" : "text-slate-500"}`}>
              {info}
            </span>
          </span>
        </label>
      ))}
    </div>
  );

  const sentView = sent ? (
    <div className="space-y-3 py-2 text-[13px] text-slate-900" data-audit-send="sent">
      <p className="text-[15px] font-semibold">
        {sent.channel === "email" ? `Nosūtīts uz ${sent.sentTo}` : "WhatsApp atvērts"}
        {sent.version ? ` · versija ${sent.version}${sent.version > 1 || situation === "fixed" ? " (labota)" : ""}` : ""}
      </p>
      <p className="amx-mut break-all text-[12.5px] text-slate-500" data-audit-send-sent-pdf>
        PDF: {sent.pdf} · {AUDIT_SEND_PDF_KIND_LV[kind]} · {lang.toUpperCase()}
      </p>
      <p className="amx-mut break-all text-[12.5px] text-slate-500">
        {sent.files} {sent.files === 1 ? "fails" : "faili"} · {formatFileSize(sent.bytes)}
      </p>
      <p className="amx-mut break-all text-[12.5px] text-slate-500">Dropbox: {sent.dropbox}</p>
      {sent.completed ? (
        <p className="flex flex-wrap items-center gap-2 text-[12.5px]">
          {undone ? "Atzīme «Izpildīts» atsaukta." : "Pasūtījums atzīmēts «Izpildīts»."}
          {!undone && undoLeft > 0 ? (
            <button type="button" className={`${clientSendBtnClass} amx-btn`} onClick={() => void undo()}>
              Atsaukt ({undoLeft})
            </button>
          ) : null}
        </p>
      ) : null}
      {!b2b && sent.channel === "email" && whatsappPingHref ? (
        <a href={whatsappPingHref} target="_blank" rel="noopener noreferrer" className={`${clientSendWaBtnClass} inline-flex items-center`}>
          WhatsApp: atskaite nosūtīta
        </a>
      ) : null}
      <AdminSendErrorLine error={err} className="text-[11.5px] text-rose-700" onRefresh={refreshOrder} />
    </div>
  ) : null;

  const bgView = bgQueued ? (
    <div className="space-y-2 py-2 text-[13px] text-slate-900" data-audit-send="background">
      <p className="text-[15px] font-semibold">{bgQueued.existing ? "Šis sūtījums jau notiek fonā" : "Sūta fonā"}</p>
      <p className="amx-mut text-[12.5px] text-slate-500">Statuss - apakšējā labajā stūrī.</p>
    </div>
  ) : null;

  const footer = sent || bgQueued ? (
    <>
      <span />
      <button
        type="button"
        className={`${clientSendPrimaryClass} amx-btn amx-btn--primary max-md:flex-1`}
        onClick={() => onDone(bgQueued ? { background: true } : undefined)}
      >
        Aizvērt
      </button>
    </>
  ) : (
    <>
      <button type="button" className={`${clientSendBtnClass} amx-btn max-md:flex-none`} disabled={off} onClick={onClose}>
        ← Atpakaļ
      </button>
      <div className="flex items-center gap-3 max-md:flex-1">
        {blocked && done < AUDIT_SEND_CHECKS.length ? (
          <span className="amx-mut text-[12px] text-slate-500 max-md:hidden">
            Pārbaude {done} / {AUDIT_SEND_CHECKS.length}
          </span>
        ) : null}
        <button
          type="button"
          data-audit-send-submit
          className={`${channel === "email" ? clientSendPrimaryClass : clientSendWaBtnClass} amx-btn amx-btn--primary max-md:flex-1`}
          disabled={blocked !== null}
          title={blocked ?? undefined}
          onClick={() => void sendNow()}
        >
          {busy === "pdf" ? "Gatavo PDF…" : busy === "send" ? "Sūta…" : channel === "email" ? "Sūtīt e-pastu" : "Atvērt WhatsApp"}
          {done < AUDIT_SEND_CHECKS.length ? (
            <span className="ml-2 hidden rounded-full bg-white/25 px-1.5 text-[11px] font-semibold tabular-nums max-md:inline-block">
              {done}/{AUDIT_SEND_CHECKS.length}
            </span>
          ) : null}
        </button>
      </div>
    </>
  );

  const roleLabel = recipientRole === "partner" || b2b ? "B2B partneris" : "Klients";
  const dialog = (
    <AdminClientSendShell
      kind="audit"
      wide
      titleId="audit-send-title"
      title="Sūtīt atskaiti"
      titleExtra={
        <>
          <span className="rounded-md bg-slate-100 px-1.5 py-px text-[11px] font-semibold tracking-[0.2px] text-slate-700">PROVIN AUDITS</span>
          {b2b ? <span className="rounded-md bg-slate-100 px-1.5 py-px text-[11px] font-medium text-slate-500">B2B · diskrēts</span> : null}
        </>
      }
      subtitle={
        <p className="amx-mut mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-slate-500 max-md:text-[13px]">
          <span className="font-mono text-slate-900">{vin}</span>
          <span className="truncate max-md:hidden">
            {roleLabel}: {customerEmail.trim() || "nav e-pasta"}
          </span>
          {/* Vecā forma - 2 nedēļas (līdz AUDIT_SEND_OLD_FORM_UNTIL). */}
          <button type="button" className="underline underline-offset-2 hover:text-slate-900" disabled={off} onClick={onOpenOldForm}>
            Vecā forma
          </button>
        </p>
      }
      onClose={onClose}
      closeDisabled={off}
      backdropProps={busyClose}
      scrollRef={scrollRef}
      footer={footer}
    >
      {sentView ?? bgView ?? (
        <div className="flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-5">
          <div className="contents md:flex md:flex-col md:gap-3">
            <div className="max-md:order-1">{segRow}</div>
            {kindRow ? <div className="max-md:order-2">{kindRow}</div> : null}
            <div className="max-md:order-2">{situationRow}</div>
            {issues > 0 || preSend ? (
              <div className="max-md:order-3">
                <PreSendAlert result={preSend} criticalIssues={criticalIssues} />
              </div>
            ) : null}
            <div className="max-md:order-4">{fields}</div>
            <div className="max-md:order-6">{attachmentsCard}</div>
          </div>
          <div className="contents md:flex md:flex-col md:gap-3">
            <div className="max-md:order-5">{pdfCard}</div>
            <div className="max-md:order-8">{checklist}</div>
            <div className="max-md:order-7">{optionsCard}</div>
            <AdminSendErrorLine error={err} className="amx-tx--red text-[11.5px] text-rose-700 max-md:order-9 max-md:text-[14px]" onRefresh={refreshOrder} />
          </div>
        </div>
      )}
    </AdminClientSendShell>
  );

  if (typeof document === "undefined") return dialog;
  return createPortal(dialog, document.body);
}
