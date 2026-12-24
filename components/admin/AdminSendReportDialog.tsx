"use client";

import { useIosDialogBack } from "@/components/admin/ios/useIosBack";
import { AdminSendErrorLine } from "@/components/admin/AdminSendErrorLine";
import type { ReportBasis } from "@/lib/report-send-freshness";
import { adminErrorLv } from "@/lib/admin-error-lv";
import type { DealerSignalsAuditLink } from "@/lib/dealer-signals";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PreparedReportCheck, PreSendResult } from "@/lib/pre-send-check";
import { createPortal } from "react-dom";
import { useHoldAdminOverlayCover } from "@/lib/admin-overlay-cover";
import {
  sendReportAttachmentDisplay,
  sendReportAttachmentSizeLabel,
  type SendReportAttachmentInput,
} from "@/lib/admin-send-report-attachments";
import { CLIENT_REPORT_LANGS, type ClientReportLang } from "@/lib/client-report-i18n";
import { canSubmitSendReport, ReportRecipientMismatchError } from "@/lib/report-recipient-guard";
import type { OrderClientMarks } from "@/lib/order-client-marks";
import type { SourceIssue } from "@/lib/source-consistency";
import { PreSendAlert } from "@/components/admin/AdminSourceConsistencyBar";

export type SendReportKind = "audits" | "business" | "dealer" | "asv";

export const SEND_REPORT_KIND_LV: Record<SendReportKind, string> = {
  audits: "PROVIN AUDITS",
  business: "BUSINESS",
  dealer: "Dīlera dati",
  asv: "ASV vēsture",
};

export type SendReportRecipientRole = "client" | "partner";

const RECIPIENT_ROLE_LV: Record<SendReportRecipientRole, string> = { client: "Klients", partner: "B2B partneris" };

const LANG_LV: Record<ClientReportLang, string> = { lv: "Latviešu", en: "Angļu", ru: "Krievu", de: "Vācu" };

/**
 * Valodas atskaitei un e-pastam: dīlera dati un B2B - LV/EN/RU/DE; AUDITS un BUSINESS - LV/EN/RU (Nils 19.11);
 * ASV vēsture - tikai LV.
 */
export function sendReportLangOptions(kind: SendReportKind, b2b: boolean): ClientReportLang[] {
  if (kind === "dealer" || b2b) return CLIENT_REPORT_LANGS;
  if (kind === "audits" || kind === "business") return ["lv", "en", "ru"];
  return ["lv"];
}

const SECONDARY_BTN =
  "rounded-lg border border-[var(--admin-border-subtle)] px-3 py-2 text-[13px] font-semibold text-[var(--color-apple-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50";

export type SendReportPrepared = {
  pdfPathname: string;
  downloadUrl: string;
  filename: string;
  bytes: number;
  /** Fona sūtīšana: PDF vēl nav izveidots (to dara fona darbs) - augšupielādētais HTML; `pdfPathname` tukšs. */
  htmlPathname?: string;
  /** Dīlera PDF «Signāli»: audita saite, kas ir šajā PDF (`offer` - piedāvājuma saite, veidota sūtot). */
  dealerSignalsAuditLink?: DealerSignalsAuditLink | null;
  /** Servera stāvoklis, no kura PDF veidots - pirms sūtīšanas pārbauda, vai tas nav novecojis. */
  basis?: ReportBasis;
  /** Gatavā PDF satura pārbaude (tulkojuma atlikumi, tukšas vērtības) - `lib/pre-send-check.ts`. */
  check?: PreparedReportCheck;
};

/** Pārbaude pirms sūtīšanas izvēlētajam PDF; `null` - pārbaudīt neizdevās. */
export type PreSendChecker = (ctx: { kind: SendReportKind; lang: ClientReportLang; prepared: SendReportPrepared | null }) => PreSendResult | null;
export type SendReportResult = {
  sentTo: string;
  version: number;
  dropboxPath?: string;
  dropboxError?: string;
  completedAt?: string | null;
  /** Dīlera «Sūtīt klientam»: servera ierakstītais klienta saziņas žurnāls. */
  dealerMarks?: OrderClientMarks;
};

/**
 * "Sūtīt atskaiti" (2. posms, Nils 17.11): veids, valoda, pielikumu ķekši -> PDF serverī -> "Skatīt PDF" -> sūtīt.
 * Pēc sūtīšanas: versija, Dropbox, "Izpildīts" ar 30 s "Atsaukt", WhatsApp ziņa.
 * Valodas izvēle dīlera datiem, B2B (G2), AUDITS un BUSINESS (19.11). Google atsauksmes lūgums atskaites e-pastā vairs
 * nav (Nils 26.11): to sūta atsevišķs e-pasts nākamajā darba dienā (`lib/review-ask.ts`).
 */
export function AdminSendReportDialog({
  open,
  onClose,
  dark,
  email,
  recipientRole = "client",
  defaultKind,
  b2b,
  attachments,
  whatsappHref,
  prepare,
  onRefreshOrder,
  send,
  undoComplete,
  criticalIssues,
  checkPreSend,
}: {
  open: boolean;
  onClose: () => void;
  dark: boolean;
  email: string;
  recipientRole?: SendReportRecipientRole;
  defaultKind: SendReportKind;
  b2b: boolean;
  attachments: ReadonlyArray<SendReportAttachmentInput>;
  whatsappHref: string | null;
  prepare: (kind: SendReportKind, lang: ClientReportLang) => Promise<SendReportPrepared>;
  /** Pasūtījums serverī ir jaunāks: ielādē to («Atsvaidzini» pie kļūdas). */
  onRefreshOrder?: () => Promise<boolean>;
  send: (input: {
    prepared: SendReportPrepared;
    lang: ClientReportLang;
    attachmentIds: string[];
    includeGoogleReview: boolean;
    markComplete: boolean;
    saveDropbox: boolean;
    confirmRecipientOverride?: boolean;
  }) => Promise<SendReportResult>;
  undoComplete: () => Promise<void>;
  /** Kritiskas pretrunas starp avotiem - brīdinājums (sūtīšanu nebloķē). */
  criticalIssues?: readonly SourceIssue[];
  /** «Gatavs / nav gatavs» ar iemesliem (tikai brīdina). */
  checkPreSend?: PreSendChecker;
}) {
  const [kind, setKind] = useState<SendReportKind>(defaultKind);
  const [lang, setLang] = useState<ClientReportLang>("lv");
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [markComplete, setMarkComplete] = useState(true);
  const [saveDropbox, setSaveDropbox] = useState(true);
  const [phase, setPhase] = useState<"idle" | "preparing" | "ready" | "sending" | "sent">("idle");
  const [prepared, setPrepared] = useState<SendReportPrepared | null>(null);
  const [result, setResult] = useState<SendReportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [undoLeft, setUndoLeft] = useState(0);
  const [undone, setUndone] = useState(false);
  const [recipientChecked, setRecipientChecked] = useState(false);
  const [mismatch, setMismatch] = useState<{ stored: string; requested: string } | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setLang("lv");
    setPicked(new Set(attachments.map((a) => a.id)));
    setMarkComplete(true);
    setSaveDropbox(true);
    setPhase("idle");
    setPrepared(null);
    setResult(null);
    setErr(null);
    setUndone(false);
    setUndoLeft(0);
    setRecipientChecked(false);
    setMismatch(null);
    // Atverot tikai; pielikumu saraksts dialoga laikā nemainās.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (undoLeft <= 0) return;
    timer.current = window.setTimeout(() => setUndoLeft((n) => n - 1), 1000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [undoLeft]);

  // 22.11: telefona doks paslēpjas, kamēr logs atvērts (sūtīšanas poga nav zem tā).
  useHoldAdminOverlayCover(open);

  const langOptions = sendReportLangOptions(kind, b2b);
  const langSelectable = langOptions.length > 1;
  const effLang: ClientReportLang = langOptions.includes(lang) ? lang : "lv";
  const preSend = useMemo(
    () => (open ? (checkPreSend?.({ kind, lang: effLang, prepared }) ?? null) : null),
    [open, checkPreSend, kind, effLang, prepared],
  );

  const busy = phase === "preparing" || phase === "sending";
  useIosDialogBack(open, onClose, busy);

  if (!open) return null;

  // Izvēle mainīta pēc PDF sagatavošanas: PDF jāveido no jauna.
  const reset = () => {
    setPrepared(null);
    if (phase === "ready") setPhase("idle");
  };

  const doPrepare = async () => {
    setErr(null);
    setPhase("preparing");
    try {
      const p = await prepare(kind, effLang);
      setPrepared(p);
      setPhase("ready");
    } catch (e) {
      setErr(adminErrorLv(e, "Neizdevās sagatavot PDF"));
      setPhase("idle");
    }
  };

  const doSend = async (confirmRecipientOverride = false) => {
    if (!prepared) return;
    if (!recipientChecked) return;
    setErr(null);
    setMismatch(null);
    setPhase("sending");
    try {
      const r = await send({
        prepared,
        lang: effLang,
        attachmentIds: [...picked],
        includeGoogleReview: false,
        markComplete,
        saveDropbox,
        ...(confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
      });
      setResult(r);
      setPhase("sent");
      if (r.completedAt) setUndoLeft(30);
    } catch (e) {
      if (e instanceof ReportRecipientMismatchError) {
        setMismatch({ stored: e.stored, requested: e.requested });
      } else {
        setErr(adminErrorLv(e, "Neizdevās nosūtīt"));
      }
      setPhase("ready");
    }
  };

  const doUndo = async () => {
    setUndoLeft(0);
    try {
      await undoComplete();
      setUndone(true);
    } catch {
      setErr("Neizdevās atsaukt atzīmi «Izpildīts».");
    }
  };

  const label = "text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-provin-muted)]";
  const chip = (on: boolean) =>
    `rounded-lg border px-2.5 py-1.5 text-[12px] font-medium ${
      on ? "border-[#1d1d1f] bg-[#1d1d1f] text-white" : "border-[var(--admin-border-subtle)] text-[var(--color-apple-text)]"
    }`;
  const preparedSize = sendReportAttachmentSizeLabel(prepared?.bytes);

  const dialog = (
    <div
      className={`admin-order-page fixed inset-0 z-[95] flex items-center justify-center bg-black/45 p-3 text-[var(--color-apple-text)] ${dark ? "dark" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-report-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="flex max-h-[min(92vh,760px)] w-full max-w-lg max-md:max-h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom,0px))] flex-col overflow-hidden rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] text-[var(--color-apple-text)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 border-b border-[var(--admin-border-subtle)] px-4 pb-3 pt-4">
          <h3 id="send-report-title" className="text-sm font-semibold text-[var(--color-apple-text)]">
            Sūtīt atskaiti
          </h3>
          <p className="mt-1 text-[12px] text-[var(--color-provin-muted)]">
            {RECIPIENT_ROLE_LV[recipientRole]}: <b className="text-[var(--color-apple-text)]">{email || "nav e-pasta"}</b>
          </p>
        </div>

        {phase === "sent" && result ? (
          <div className="space-y-2 px-4 py-4 text-[13px] text-[var(--color-apple-text)]" data-send-report="sent">
            <p className="font-semibold">
              Nosūtīts uz {result.sentTo} · versija {result.version}
              {result.version > 1 ? " (labota)" : ""}
            </p>
            <p className="text-[12px] text-[var(--color-provin-muted)]">
              {result.dropboxPath ? `Dropbox: ${result.dropboxPath}` : `Dropbox: ${result.dropboxError ?? "nav saglabāts"}`}
            </p>
            {result.completedAt ? (
              <p className="flex items-center gap-2 text-[12px]">
                {undone ? "Atzīme «Izpildīts» atsaukta." : "Pasūtījums atzīmēts «Izpildīts»."}
                {!undone && undoLeft > 0 ? (
                  <button type="button" className={`${SECONDARY_BTN} px-2 py-1`} onClick={() => void doUndo()}>
                    Atsaukt ({undoLeft})
                  </button>
                ) : null}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-2">
              {whatsappHref ? (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#25d366] px-3 py-2 text-[13px] font-semibold text-white">
                  WhatsApp: atskaite nosūtīta
                </a>
              ) : null}
              <button type="button" className={SECONDARY_BTN} onClick={onClose}>
                Aizvērt
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
              <PreSendAlert result={preSend} criticalIssues={criticalIssues} />
              <div>
                <p className={label}>Atskaite</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(Object.keys(SEND_REPORT_KIND_LV) as SendReportKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={busy}
                      className={chip(kind === k)}
                      aria-pressed={kind === k}
                      onClick={() => {
                        setKind(k);
                        reset();
                      }}
                    >
                      {SEND_REPORT_KIND_LV[k]}
                    </button>
                  ))}
                </div>
              </div>

              {langSelectable ? (
                <label className="block">
                  <span className={label}>Valoda (atskaite un e-pasts)</span>
                  <select
                    className="mt-1.5 block w-full rounded-lg border border-[var(--admin-border-subtle)] bg-transparent px-2.5 py-2 text-[13px] text-[var(--color-apple-text)]"
                    value={effLang}
                    disabled={busy}
                    onChange={(e) => {
                      setLang(e.target.value as ClientReportLang);
                      reset();
                    }}
                  >
                    {langOptions.map((l) => (
                      <option key={l} value={l}>
                        {LANG_LV[l]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <div>
                <p className={label}>Pielikumi</p>
                {attachments.length ? (
                  <ul className="mt-1.5 space-y-1" aria-label="Pielikumi">
                    {attachments.map((a) => {
                      const row = sendReportAttachmentDisplay(a);
                      return (
                        <li key={a.id}>
                          <label className="flex items-center gap-2 text-[13px] text-[var(--color-apple-text)]">
                            <input
                              type="checkbox"
                              disabled={busy}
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
                            <span className="min-w-0 flex-1">
                              <span
                                className="block truncate font-medium text-[var(--color-apple-text)]"
                                title={row.title}
                              >
                                {row.name}
                              </span>
                              {row.kind ? (
                                <span className="block truncate text-[11px] text-[var(--color-provin-muted)]">
                                  {row.kind}
                                </span>
                              ) : null}
                            </span>
                            {row.sizeLabel ? (
                              <span className="shrink-0 text-[11px] text-[var(--color-provin-muted)]">{row.sizeLabel}</span>
                            ) : null}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-1 text-[12px] text-[var(--color-provin-muted)]">Tikai atskaites PDF (pielikumu nav).</p>
                )}
              </div>

              <div className="space-y-1.5 text-[13px] text-[var(--color-apple-text)]">
                <label className="flex items-center gap-2">
                  <input type="checkbox" disabled={busy} checked={saveDropbox} onChange={(e) => setSaveDropbox(e.target.checked)} />
                  Kopija Dropbox /_PROv/
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" disabled={busy} checked={markComplete} onChange={(e) => setMarkComplete(e.target.checked)} />
                  Pēc nosūtīšanas atzīmēt «Izpildīts»
                </label>
              </div>

              {prepared ? (
                <p className="rounded-lg border border-[var(--admin-border-subtle)] px-3 py-2 text-[12px] text-[var(--color-apple-text)]" data-send-report="ready">
                  PDF gatavs: {prepared.filename}
                  {preparedSize ? ` · ${preparedSize}` : ""} ·{" "}
                  <a href={prepared.downloadUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                    Skatīt PDF
                  </a>
                </p>
              ) : null}
              <label className="flex items-center gap-2 text-[13px] font-semibold text-[var(--color-apple-text)]">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={recipientChecked}
                  onChange={(e) => setRecipientChecked(e.target.checked)}
                />
                Saņēmējs pārbaudīts
              </label>

              {mismatch ? (
                <div className="space-y-1.5 rounded-lg border border-red-600 px-3 py-2 text-[12px] text-red-600" data-send-report="mismatch">
                  <p className="font-semibold">Saņēmējs atšķiras no pasūtījumā saglabātā.</p>
                  <p>Saglabātais: {mismatch.stored || "-"}</p>
                  <p>Sūtīšanai: {mismatch.requested || "-"}</p>
                  <button
                    type="button"
                    disabled={busy || !recipientChecked}
                    className={SECONDARY_BTN}
                    onClick={() => void doSend(true)}
                  >
                    Sūtīt tomēr uz šo adresi
                  </button>
                </div>
              ) : null}
              <AdminSendErrorLine
                error={err}
                className="text-[12px] font-medium text-red-600"
                onRefresh={
                  onRefreshOrder
                    ? async () => {
                        const ok = await onRefreshOrder();
                        if (ok) {
                          setErr(null);
                          reset();
                        }
                        return ok;
                      }
                    : undefined
                }
              />
            </div>

            <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[var(--admin-border-subtle)] px-4 py-3">
              <button type="button" disabled={busy} className={SECONDARY_BTN} onClick={onClose}>
                Atcelt
              </button>
              {prepared ? (
                <button
                  type="button"
                  disabled={!canSubmitSendReport({ prepared: Boolean(prepared), email, busy, recipientChecked })}
                  className="rounded-lg bg-[#1d1d1f] px-3 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
                  onClick={() => void doSend()}
                >
                  {phase === "sending" ? "Sūta..." : recipientRole === "partner" ? "Sūtīt partnerim" : "Sūtīt klientam"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-lg bg-[#1d1d1f] px-3 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
                  onClick={() => void doPrepare()}
                >
                  {phase === "preparing" ? "Sagatavo PDF..." : "Sagatavot PDF"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (typeof document === "undefined") return dialog;
  return createPortal(dialog, document.body);
}
