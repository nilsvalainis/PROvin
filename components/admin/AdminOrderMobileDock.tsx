"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openWindowSyncThen } from "@/lib/admin-open-window";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { useAdminOverlayCover } from "@/lib/admin-overlay-cover";
import {
  Bot,
  MessageCircle,
  MessageSquareText,
  Quote,
  Save,
} from "lucide-react";
import { AdminMobileSheet } from "@/components/admin/mobile/AdminMobileChrome";

import { copyTextToClipboard } from "@/components/admin/AdminClipboardButton";
import { BarStatus, BottomBar, Gh, Grp, Row, Segments, Sheet, SwitchRow } from "@/components/admin/ios/ui";
import { useIosSubpages } from "@/components/admin/ios/subpages";
import { type AdminMobileDockStatus } from "@/components/admin/mobile/AdminMobileChrome";
import { fetchAdminWhatsappPrefill } from "@/lib/admin-whatsapp-prefill-client";
import {
  ADMIN_MOBILE_VIN_SCAN_EVENT,
  ADMIN_MOBILE_VIN_SCAN_STATE_EVENT,
  type AdminMobileVinScanState,
} from "@/lib/admin-mobile-ds";
import { normalizeWhatsAppPhoneDigits, whatsAppChatUrl } from "@/lib/admin-whatsapp-phone";
import {
  type FlashMaxSelection,
} from "@/lib/admin-flash-max";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  AdminFlashMaxPanel,
  flashMaxDraftToSelection,
  flashMaxRunnableCount,
  useFlashMaxDraft,
} from "@/components/admin/AdminFlashMaxPanel";
import { AdminResponsiveModal } from "@/components/admin/AdminResponsiveModal";
import { DealerExtraList } from "@/components/admin/AdminDealerExtraMenu";
import type { DealerExtraAvailability, DealerExtraKey } from "@/lib/dealer-pdf-extra";
import {
  DealerSignalsEditor,
  dealerSignalsEditorView,
  dealerSignalsReportTranslate,
} from "@/components/admin/AdminDealerSignalsMenu";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { dealerSignalsActiveCount, regenerateDealerSignalsFromData, type DealerSignalsDetected, type DealerSignalsState } from "@/lib/dealer-signals";
import { isValidHttpUrl } from "@/lib/order-field-validation";

/**
 * Telefona apakšējais doks (Instagram stilā: peldoša kapsula virs drošās zonas).
 * Uz md+ to nav. PDF pogas šeit aizstāj fiksēto kājeni, kas citādi uzkāpa virsū dokam.
 */

type Props = {
  aiAllowed: boolean;
  workspaceHydrated: boolean;
  prepareDraftBusy: boolean;
  flashMaxBusy: boolean;
  onFlashMax: (selection: FlashMaxSelection) => void;
  /** Avotu bloki - lai FLASH MAX logā redzams, kurām sadaļām ir dati. */
  sourceBlocks?: WorkspaceSourceBlocks | null;
  /** B2B pasūtījums: FLASH MAX klienta analīzes sadaļas pēc noklusējuma neatķeksētas. */
  flashMaxB2b?: boolean;
  /** Pasūtījums - FLASH MAX logā rāda ar roku labotos laukus (17.12). */
  flashMaxSessionId?: string;
  copilotOpen: boolean;
  copilotBusy: boolean;
  onOpenCopilot: () => void;
  onSave: () => void;
  saveBusy: boolean;
  saveFailed?: boolean;
  onOpenPhrases: () => void;
  onGoSummary: () => void;
  onGeneratePdf: () => void;
  onGenerateBusinessPdf: () => void;
  onGenerateBusinessPdfEn: () => void;
  onGenerateBusinessPdfRu: () => void;
  onGenerateBusinessPdfDe: () => void;
  onGenerateDealerPdf: () => void;
  onGenerateDealerPdfEn: () => void;
  onGenerateDealerPdfRu: () => void;
  onGeneratePdfEn: () => void;
  onGeneratePdfRu: () => void;
  onGeneratePdfDe: () => void;
  onGenerateDealerPdfDe: () => void;
  /** Dīlera PDF «+ Extra»: izvēle (lapas stāvoklis) un pieejamās sadaļas. */
  dealerExtra?: readonly DealerExtraKey[];
  onDealerExtraChange?: (next: DealerExtraKey[]) => void;
  getDealerExtraItems?: (selected: readonly DealerExtraKey[]) => DealerExtraAvailability[];
  /** «Signāli ārpus dīlera datiem» (saglabāts workspace). */
  dealerSignals?: DealerSignalsState | null;
  onDealerSignalsChange?: (next: DealerSignalsState) => void;
  detectDealerSignals?: () => DealerSignalsDetected;
  /** Signālu priekšskats klienta valodā (+ labotā teksta tulkojums). */
  dealerSignalsPreviewLang?: ClientReportLang;
  dealerSignalsSessionId?: string | null;
  /** «Priekšskats» - nobraukums un negadījumi kā PDF, pilnekrāna logā. */
  onPreview?: () => void;
  pdfProgressKey?: string | null;
  pdfProgressPct?: number | null;
  onGenerateAsvPdf: () => void;
  onGenerateAsvPdfEn: () => void;
  onGenerateAsvPdfRu: () => void;
  onGenerateAsvPdfDe: () => void;
  onGenerateOemPdf: () => void;
  onGeneratePrintInkPdf: () => void;
  /** «Izvilkums» ķeksītis klienta PDF (ūdenszīme, kājenes piezīme). */
  izvilkums?: boolean;
  onIzvilkumsChange?: (next: boolean) => void;
  pdfLangLock?: "lv" | "en" | "ru" | "de" | null;
  onUnlockPdfLang?: () => void;
  vin: string;
  plate: string;
  listingUrl: string | null;
  customerPhone?: string | null;
  whatsappPrefill?: string;
  onVinCopied: () => void;
  onMore?: () => void;
  /** Katra palielināšana atver FLASH MAX izvēli (no izvēlnes „Darbības”). */
  flashRequest?: number;
  flashMaxPhase?: string | null;
  flashMaxNotice?: string | null;
  flashMaxErr?: string | null;
  /** FLASH MAX noslēguma pārbaudes neizlemtie ieteikumi (poga statusā atver sarakstu). */
  finalReviewPending?: number;
  onOpenFinalReview?: () => void;
  /** Katra palielināšana atver PDF izvēli (no «Vairāk» lapas). */
  pdfRequest?: number;
  /** «Sūtīt» joslā (zilā): AUDITS/PRO - «Sūtīt atskaiti» logs; dīlera pasūtījumam - B1 bloks. */
  onSend?: () => void;
  /** Ārējs paziņojums (piem. „Reģ. numurs nokopēts”, maksas avota ielāde). */
  notice?: AdminMobileDockStatus | null;
  onDismissNotice?: () => void;
};

const sheetRow =
  "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium text-[var(--color-apple-text)] transition hover:bg-black/[0.04] disabled:opacity-40 dark:hover:bg-white/[0.06]";

const PDF_LANGS = [
  { id: "lv", label: "LV" },
  { id: "en", label: "EN" },
  { id: "ru", label: "RU" },
  { id: "de", label: "DE" },
] as const;

export function AdminOrderMobileDock({
  aiAllowed,
  workspaceHydrated,
  prepareDraftBusy,
  flashMaxBusy,
  onFlashMax,
  copilotOpen,
  copilotBusy,
  onOpenCopilot,
  onSave,
  saveBusy,
  saveFailed = false,
  onOpenPhrases,
  onGoSummary,
  onGeneratePdf,
  onGenerateBusinessPdf,
  onGenerateBusinessPdfEn,
  onGenerateBusinessPdfRu,
  onGenerateBusinessPdfDe,
  onGenerateDealerPdf,
  onGenerateDealerPdfEn,
  onGenerateDealerPdfRu,
  onGeneratePdfEn,
  onGeneratePdfRu,
  onGeneratePdfDe,
  onGenerateDealerPdfDe,
  dealerExtra = [],
  onDealerExtraChange,
  getDealerExtraItems,
  dealerSignals,
  onDealerSignalsChange,
  detectDealerSignals,
  dealerSignalsPreviewLang = "lv",
  dealerSignalsSessionId = null,
  onPreview,
  pdfProgressKey = null,
  pdfProgressPct = null,
  onGenerateAsvPdf,
  onGenerateAsvPdfEn,
  onGenerateAsvPdfRu,
  onGenerateAsvPdfDe,
  onGenerateOemPdf,
  onGeneratePrintInkPdf,
  izvilkums,
  onIzvilkumsChange,
  pdfLangLock = null,
  onUnlockPdfLang,
  vin,
  plate,
  listingUrl,
  customerPhone,
  whatsappPrefill,
  onVinCopied,
  onMore,
  sourceBlocks,
  flashMaxB2b,
  flashMaxSessionId,
  flashRequest = 0,
  pdfRequest = 0,
  onSend,
  flashMaxPhase = null,
  flashMaxNotice = null,
  flashMaxErr = null,
  finalReviewPending = 0,
  onOpenFinalReview,
  notice = null,
  onDismissNotice,
}: Props) {
  const [sheet, setSheet] = useState<null | "flash" | "more" | "pdf">(null);
  const [pdfLang, setPdfLang] = useState<"lv" | "en" | "ru" | "de">("lv");
  const [extraOpen, setExtraOpen] = useState(false);
  const [signalsOpen, setSignalsOpen] = useState(false);
  const signalsTranslate = useMemo(
    () => (dealerSignalsSessionId ? dealerSignalsReportTranslate(dealerSignalsSessionId) : null),
    [dealerSignalsSessionId],
  );
  // Nils 29.11: efektīvais stāvoklis (noklusējums ieslēgts + auto ķekši) - arī aizvērtai rindai (sarkana + skaits).
  const signalsView = useMemo(
    () => (sheet === "pdf" && detectDealerSignals ? dealerSignalsEditorView(dealerSignals, detectDealerSignals) : null),
    [sheet, dealerSignals, detectDealerSignals],
  );
  const signalsCount = dealerSignalsActiveCount(signalsView);
  const extraItems = useMemo(
    () => (sheet === "pdf" && extraOpen && getDealerExtraItems ? getDealerExtraItems(dealerExtra) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheet, extraOpen, dealerExtra],
  );
  const flashDraft = useFlashMaxDraft({ b2b: flashMaxB2b });
  const [localNotice, setLocalNotice] = useState<AdminMobileDockStatus | null>(null);
  const [flashResultHidden, setFlashResultHidden] = useState(false);
  const noticeTimer = useRef<number | null>(null);
  const showLocal = useCallback((next: AdminMobileDockStatus | null, ms = 0) => {
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = null;
    setLocalNotice(next);
    if (next && ms > 0) noticeTimer.current = window.setTimeout(() => setLocalNotice(null), ms);
  }, []);
  useEffect(() => () => {
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
  }, []);

  // „Darbības” → FLASH MAX: atver izvēli, nevis uzreiz palaiž bez redzama progresa.
  useEffect(() => {
    if (flashRequest > 0) setSheet("flash");
  }, [flashRequest]);

  useEffect(() => {
    if (pdfRequest > 0) setSheet("pdf");
  }, [pdfRequest]);
  // Jauns FLASH MAX rezultāts - rādām vēlreiz.
  useEffect(() => {
    if (flashMaxBusy) setFlashResultHidden(false);
  }, [flashMaxBusy]);

  useEffect(() => {
    const onState = (e: Event) => {
      const d = (e as CustomEvent<AdminMobileVinScanState>).detail;
      if (!d) return;
      if (d.phase === "running") showLocal({ text: "VIN SCAN: pārbauda bezmaksas avotus…", busy: true });
      else if (d.phase === "done")
        showLocal({ text: `VIN SCAN pabeigts: ${d.found} no ${d.total} avotiem ar informāciju.`, tone: "ok" }, 5000);
      else showLocal({ text: "VIN SCAN neizdevās. Mēģini vēlreiz.", tone: "error" }, 6000);
    };
    document.addEventListener(ADMIN_MOBILE_VIN_SCAN_STATE_EVENT, onState);
    return () => document.removeEventListener(ADMIN_MOBILE_VIN_SCAN_STATE_EVENT, onState);
  }, [showLocal]);

  const flashStatus: AdminMobileDockStatus | null = flashMaxBusy
    ? { text: flashMaxPhase?.trim() || "FLASH MAX: ģenerē tekstus…", busy: true }
    : flashResultHidden
      ? null
      : flashMaxErr
        ? {
            text: flashMaxErr,
            tone: "error",
            ...(finalReviewPending > 0 && onOpenFinalReview
              ? { action: { label: `Skatīt (${finalReviewPending})`, onClick: onOpenFinalReview } }
              : {}),
          }
        : flashMaxNotice
          ? {
              text: flashMaxNotice,
              tone: "ok",
              ...(finalReviewPending > 0 && onOpenFinalReview
                ? { action: { label: `Skatīt (${finalReviewPending})`, onClick: onOpenFinalReview } }
                : {}),
            }
          : null;
  const dockStatus = flashStatus ?? notice ?? localNotice;
  const dockCovered = useAdminOverlayCover();
  const phone = useAdminIsPhone();
  const inSubpage = useIosSubpages().active !== null;
  useEffect(() => {
    if (dockCovered) setSheet(null);
  }, [dockCovered]);
  const listingHref = listingUrl?.trim() && isValidHttpUrl(listingUrl.trim()) ? listingUrl.trim() : null;
  const flashDisabled = !aiAllowed || !workspaceHydrated || prepareDraftBusy || flashMaxBusy;
  const whatsappDigits = useMemo(() => normalizeWhatsAppPhoneDigits(customerPhone ?? ""), [customerPhone]);

  const flashCount = sheet === "flash" ? flashMaxRunnableCount(flashDraft, sourceBlocks) : 0;
  const runFlash = () => {
    if (flashCount === 0) return;
    setSheet(null);
    onFlashMax(flashMaxDraftToSelection(flashDraft, sourceBlocks));
  };

  const runPdf = (fn: () => void) => {
    setSheet(null);
    fn();
  };
  const copyVin = async () => {
    const v = vin.trim();
    if (!v) return;
    if (await copyTextToClipboard(v)) {
      onVinCopied();
      showLocal({ text: `VIN nokopēts: ${v}`, tone: "ok" }, 2500);
    } else {
      showLocal({ text: "Neizdevās nokopēt VIN.", tone: "error" }, 4000);
    }
  };

  const runFreeVinScan = () => {
    try {
      document.dispatchEvent(new CustomEvent(ADMIN_MOBILE_VIN_SCAN_EVENT, { detail: { vin: vin.trim() } }));
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      {dockCovered || !phone ? null : (
        <BottomBar
          label="Pasūtījuma darbības"
          // Apakšlapā josla neaizņem vietu laukiem un tastatūrai - paliek tikai darba statuss.
          actions={
            inSubpage
              ? []
              : [
                  { id: "vin", label: "Kopēt VIN", icon: "copy", onClick: () => void copyVin(), disabled: !vin.trim() },
                  { id: "scan", label: "VIN SCAN", icon: "scan", onClick: runFreeVinScan, disabled: !vin.trim() },
                  { id: "pdf", label: pdfProgressKey ? `${pdfProgressPct ?? 0}%` : "PDF", icon: "doc", onClick: () => setSheet("pdf"), disabled: pdfProgressKey !== null },
                  ...(onSend ? [{ id: "send", label: "Sūtīt", icon: "send" as const, onClick: onSend, primary: true }] : []),
                  { id: "more", label: "Vairāk", icon: "more", onClick: () => (onMore ? onMore() : setSheet("more")) },
                ]
          }
          status={
            dockStatus ? (
              <BarStatus
                status={dockStatus}
                onDismiss={() => {
                  if (flashStatus) setFlashResultHidden(true);
                  else if (notice) onDismissNotice?.();
                  else showLocal(null);
                }}
              />
            ) : null
          }
        />
      )}

      {/* 17.11: tas pats izvēles saturs kā datorā (sadaļas, platums, modelis, piezīmes); tukšās sadaļas izķeksētas. */}
      <AdminResponsiveModal
        open={sheet === "flash" && !dockCovered}
        title="FLASH MAX"
        onClose={() => setSheet(null)}
        zClass="z-[70]"
        footer={
          <>
            <button
              type="button"
              className="min-h-11 rounded-full bg-slate-100 px-4 text-[15px] font-semibold text-slate-700"
              onClick={() => setSheet(null)}
            >
              Atcelt
            </button>
            <button
              type="button"
              className="min-h-11 flex-1 rounded-full bg-teal-600 px-4 text-[15px] font-semibold text-white disabled:opacity-45"
              disabled={flashDisabled || flashCount === 0}
              onClick={runFlash}
            >
              Ģenerēt {flashCount}
            </button>
          </>
        }
      >
        {flashDisabled ? (
          <p className="pb-2 text-[13px] leading-snug text-[#b42318]">
            {!aiAllowed
              ? "AI šim pasūtījumam nav atļauts."
              : flashMaxBusy
                ? "FLASH MAX jau darbojas."
                : "Pasūtījums vēl ielādējas. Pagaidi dažas sekundes."}
          </p>
        ) : null}
        <AdminFlashMaxPanel draft={flashDraft} sourceBlocks={sourceBlocks} busy={flashDisabled} size="touch" sessionId={flashMaxSessionId} />
      </AdminResponsiveModal>

      <Sheet open={sheet === "pdf" && !dockCovered} title="Ģenerēt PDF" onClose={() => setSheet(null)}>
        <Gh>Valoda</Gh>
        <Segments label="PDF valoda" value={pdfLangLock ?? pdfLang} onChange={(l) => (pdfLangLock ? undefined : setPdfLang(l))} items={PDF_LANGS.filter((l) => !pdfLangLock || l.id === pdfLangLock)} />
        {pdfLangLock && onUnlockPdfLang ? (
          <Grp>
            <Row tt="Mainīt valodu" sb={`Partneris izvēlējās ${pdfLangLock.toUpperCase()}`} onClick={onUnlockPdfLang} />
          </Grp>
        ) : null}
        <Grp>
          {(
            [
              ["pdf", "Ģenerēt PDF", "Pilnā PROVIN atskaite", { lv: onGeneratePdf, en: onGeneratePdfEn, ru: onGeneratePdfRu, de: onGeneratePdfDe }],
              ["business", "Ģenerēt BUSINESS PDF", "Virsraksts Business Datu atskaite", { lv: onGenerateBusinessPdf, en: onGenerateBusinessPdfEn, ru: onGenerateBusinessPdfRu, de: onGenerateBusinessPdfDe }],
              ["dealer", "Ģenerēt dīlera PDF", "Tikai oficiālā dīlera dati", { lv: onGenerateDealerPdf, en: onGenerateDealerPdfEn, ru: onGenerateDealerPdfRu, de: onGenerateDealerPdfDe }],
              ["asv", "Ģenerēt ASV PDF", "Tikai ASV vēsture", { lv: onGenerateAsvPdf, en: onGenerateAsvPdfEn, ru: onGenerateAsvPdfRu, de: onGenerateAsvPdfDe }],
            ] as const
          ).map(([key, title, sub, run]) => {
            const lang = pdfLangLock ?? pdfLang;
            const busy = pdfProgressKey === (lang === "lv" ? key : `${key}-${lang}`);
            return <Row key={key} tt={title} sb={sub} val={busy ? `${pdfProgressPct ?? 0}%` : undefined} chv onClick={() => runPdf(run[lang])} data={`pdf-${key}`} />;
          })}
        </Grp>
        {onIzvilkumsChange ? (
          <Grp>
            <SwitchRow label="Izvilkums" sub="Ūdenszīme un kājenes piezīme klienta PDF" checked={izvilkums === true} onChange={onIzvilkumsChange} />
          </Grp>
        ) : null}
        {(onDealerExtraChange && getDealerExtraItems) || (onDealerSignalsChange && detectDealerSignals) ? (
          <>
            <Gh>Dīlera PDF papildinājumi</Gh>
            <Grp>
              {onDealerExtraChange && getDealerExtraItems ? (
                <div data-mobile-dealer-extra>
                  <Row tt="+ Extra" val={dealerExtra.length || undefined} chv onClick={() => setExtraOpen((v) => !v)} label={extraOpen ? "Aizvērt + Extra" : "+ Extra"} />
                  {extraOpen ? (
                    <div className="ios-legacy px-4 pb-3" data-ios-legacy-sheet="">
                      <DealerExtraList
                        size="touch"
                        items={extraItems}
                        selected={dealerExtra}
                        onToggle={(key, on) => {
                          const set = new Set(dealerExtra);
                          if (on) set.add(key);
                          else set.delete(key);
                          onDealerExtraChange([...set]);
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
              {onDealerSignalsChange && detectDealerSignals ? (
                <div data-mobile-dealer-signals data-dealer-signals-active={signalsCount > 0 ? "true" : "false"}>
                  <Row tt="Signāli" dot={signalsCount > 0 ? "err" : undefined} val={signalsCount || undefined} chv onClick={() => setSignalsOpen((v) => !v)} label={signalsOpen ? "Aizvērt signālus" : `Signāli${signalsCount ? `, ${signalsCount}` : ""}`} />
                  {signalsOpen && signalsView ? (
                    <div className="ios-legacy px-4 pb-3" data-ios-legacy-sheet="">
                      <DealerSignalsEditor
                        size="touch"
                        state={signalsView}
                        previewLang={dealerSignalsPreviewLang}
                        translate={signalsTranslate}
                        onChange={onDealerSignalsChange}
                        onRegenerate={() => {
                          const r = regenerateDealerSignalsFromData(signalsView, detectDealerSignals());
                          onDealerSignalsChange(r.state);
                          return r.notice;
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </Grp>
          </>
        ) : null}
        <Gh>Citi</Gh>
        <Grp>
          {onPreview ? <Row tt="Priekšskats" chv onClick={() => runPdf(onPreview)} data="pdf-preview" /> : null}
          <Row tt="Drukājamā versija" sb="Tumšāks teksts papīra drukai" val={pdfProgressKey === "ink" ? `${pdfProgressPct ?? 0}%` : undefined} chv onClick={() => runPdf(onGeneratePrintInkPdf)} />
          <Row tt="OEM dīlera PDF" sb="Oriģinālie API dati bez tulkojuma" chv onClick={() => runPdf(onGenerateOemPdf)} />
        </Grp>
      </Sheet>

      {sheet === "more" && !dockCovered ? (
        <AdminMobileSheet open title="Vairāk" onClose={() => setSheet(null)}>
          <button
            type="button"
            className={sheetRow}
            disabled={!whatsappDigits}
            onClick={() => {
              if (!whatsappDigits) return;
              setSheet(null);
              const opened = openWindowSyncThen();
              void (async () => {
                const message =
                  whatsappPrefill ??
                  (await fetchAdminWhatsappPrefill({ templateId: "wa.report_ready.audits" }));
                if (message) opened.navigate(whatsAppChatUrl(whatsappDigits, message));
                else opened.close();
              })();
            }}
          >
            <MessageCircle className="h-4 w-4 shrink-0 text-[var(--color-provin-muted)]" strokeWidth={1.5} aria-hidden />
            WhatsApp
          </button>
          <button
            type="button"
            className={sheetRow}
            disabled={!aiAllowed}
            onClick={() => {
              setSheet(null);
              onOpenCopilot();
            }}
          >
            <Bot className="h-4 w-4 shrink-0 text-[var(--color-provin-muted)]" strokeWidth={1.5} aria-hidden />
            Copilot{copilotOpen || copilotBusy ? "…" : ""}
          </button>
          <button
            type="button"
            className={sheetRow}
            disabled={!workspaceHydrated || saveBusy}
            onClick={() => {
              setSheet(null);
              onSave();
            }}
          >
            <Save className="h-4 w-4 shrink-0 text-[var(--color-provin-muted)]" strokeWidth={1.5} aria-hidden />
            {saveBusy ? "Saglabā…" : saveFailed ? "Nav saglabāts!" : "Saglabāt tagad"}
          </button>
          <button
            type="button"
            className={sheetRow}
            onClick={() => {
              setSheet(null);
              onGoSummary();
            }}
          >
            <MessageSquareText className="h-4 w-4 shrink-0 text-[var(--color-provin-muted)]" strokeWidth={1.5} aria-hidden />
            Pāriet uz kopsavilkumu
          </button>
          <button
            type="button"
            className={sheetRow}
            onClick={() => {
              setSheet(null);
              onOpenPhrases();
            }}
          >
            <Quote className="h-4 w-4 shrink-0 text-[var(--color-provin-muted)]" strokeWidth={1.5} aria-hidden />
            Biežās frāzes
          </button>
        </AdminMobileSheet>
      ) : null}
    </>
  );
}
