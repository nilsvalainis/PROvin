"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AdminClientOrdersChip } from "@/components/admin/AdminClientOrdersChip";
import { AdminOrderNoteDot } from "@/components/admin/AdminOrderNote";
import { AdminBusinessLinkButton } from "@/components/admin/AdminBusinessLinkButton";
import { AdminClientLinkButton } from "@/components/admin/AdminClientLinkButton";
import { AdminCreateManualOrderButton } from "@/components/admin/AdminCreateManualOrderButton";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { Check, FileText, Loader2, Pencil, Trash2, X } from "lucide-react";
import { formatMoneyEur } from "@/lib/format-money";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";
import { isDealerHighlightAdminOrder, isMiniHighlightAdminOrder, paidProductLabel } from "@/lib/admin-customer-identity";
import { adminOrderCardTone } from "@/lib/admin-order-card-tone";
import {
  b2bPackInfoLabelLv,
  isB2bPackAdminOrder,
  isPartnerHighlightAdminOrder,
  isPartnerVinAdminOrder,
  PARTNER_VIN_AMOUNT_LABEL_LV,
  partnerAuditPurposeLabelLv,
} from "@/lib/b2b-partner-orders";
import { b2bPaidServiceLabelLv } from "@/lib/b2b-paid-service-label";
import { b2bChosenReportLangLabel } from "@/lib/b2b-report-lang-lock";
import {
  filterAdminOrdersByReportPurpose,
  reportPurposeBadgeLv,
  type ReportPurposeFilter,
} from "@/lib/report-purpose";
import { AdminPartnerArchivePdfButton } from "@/components/admin/AdminPartnerArchivePdfButton";
import {
  partitionAdminOrdersActiveFirst,
  sortAdminOrdersIncompleteFirst,
} from "@/lib/admin-audit-deadline-complete";
import { AdminAuditDeadlineCell } from "@/components/admin/AdminAuditDeadlineCell";
import { AdminUrgentBadge } from "@/components/admin/AdminUrgentBadge";
import { AdminMobileIcon } from "@/components/admin/mobile/AdminMobileIcon";
import { AmxChip, AmxProductChip, AmxStatusIcon } from "@/components/admin/mobile/AdminMobileGlass";
import { adminPhoneCarFromVin, adminPhoneDeadlineTone, adminPhoneProductKind, adminPhoneSentTone } from "@/lib/admin-phone-colors";
import {
  adminIngestMatchesFilter,
  adminIngestSentLabel,
  adminIngestShadowLabel,
  countAdminIngestFilters,
  type AdminIngestFilter,
  type AdminOrderIngest,
} from "@/lib/admin-mobile-ingest";
import { ADMIN_ORDERS_INGEST_PARAM, parseAdminOrdersIngestParam } from "@/lib/admin-pro-today";
import {
  AdminMobileChips,
  AdminMobileRoundBtn,
  AdminMobileSearchField,
  AdminMobileSheet,
  AdminMobileTopBar,
} from "@/components/admin/mobile/AdminMobileChrome";
import {
  adminMobileAuditFilterLabel,
  adminPhoneProductLabel,
  formatAdminMobileDeadlineTag,
  type AdminMobileDeadlineTag,
} from "@/lib/admin-mobile-ds";
import { postAdminAuditComplete } from "@/lib/admin-audit-complete-client";
import { orderPreparationWindowMs } from "@/lib/admin-audit-deadline";
import {
  ADMIN_ORDERS_DEADLINE_PARAM,
  adminOrdersDeadlineFilterLabel,
  matchesAdminOrdersDeadlineFilter,
  parseAdminOrdersDeadlineFilter,
} from "@/lib/admin-orders-deadline-filter";
import {
  AdminAuditResultColorControl,
} from "@/components/admin/AdminAuditResultColorControl";
import { AdminOrdersViewSwitch } from "@/components/admin/AdminOrdersViewSwitch";
import { AdminOrdersExportButton } from "@/components/admin/AdminOrdersExportButton";
import { AdminReviewRequestQueue } from "@/components/admin/AdminReviewRequestQueue";
import { CtrListTag } from "@/components/admin/AdminCheckThisRegTask";
import { AdminVinCopyButton } from "@/components/admin/AdminVinClipboardAndLinks";
import { AdminVinNotSeventeenFlag } from "@/components/admin/AdminVinNotSeventeenFlag";
import { shouldOpenAdminOrderFromRowClick } from "@/lib/admin-vin-urls";
import { isManualUnpaidAdminOrder, MANUAL_UNPAID_LABEL_LV } from "@/lib/admin-orders-manual-unpaid";
import {
  AUDIT_RESULT_COLORS,
  AUDIT_RESULT_COLOR_DOT_CLASS,
  AUDIT_RESULT_COLOR_LABEL_LV,
  type AuditResultColor,
} from "@/lib/admin-audit-result-color";

export type AdminOrdersTableRow = SerializedAdminOrderTableRow;

/** Avots: neitrāls pelēks čips ar vienkrāsainu ikonu (H2). Nosaukums arī tooltipā. */
function SourceGlyph({ k }: { k: string }) {
  const c = "#6e6e73";
  if (k === "tiktok")
    return <svg width="10" height="10" viewBox="0 0 24 24" fill={c} aria-hidden><path d="M16.5 3c.3 2.2 1.7 3.8 4 4v3.2c-1.5 0-2.8-.4-4-1.1v6.4A5.6 5.6 0 1 1 11 9.9v3.3a2.4 2.4 0 1 0 2.2 2.4V3h3.3z" /></svg>;
  if (k === "youtube")
    return <svg width="11" height="10" viewBox="0 0 24 24" aria-hidden><rect x="2" y="5" width="20" height="14" rx="4" fill={c} /><path d="M10 9v6l5-3z" fill="#f2f2f7" /></svg>;
  if (k === "instagram")
    return <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.6" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /></svg>;
  if (k === "facebook")
    return <svg width="9" height="10" viewBox="0 0 24 24" fill={c} aria-hidden><path d="M14 8h3V4h-3c-2.8 0-4 1.8-4 4.3V10H7v4h3v8h4v-8h3l1-4h-4V8.6c0-.4.3-.6.6-.6z" /></svg>;
  if (k === "google")
    return <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="3" aria-hidden><path d="M20 12a8 8 0 1 1-2.3-5.6M20 12h-8" /></svg>;
  return <svg width="8" height="8" viewBox="0 0 24 24" fill={c} aria-hidden><circle cx="12" cy="12" r="6" /></svg>;
}
function SourceIcon({ source }: { source: string | null | undefined }) {
  const label = source?.trim();
  if (!label) return null;
  return (
    <span
      title={`Kur uzzināja: ${label}`}
      className="inline-flex h-[19px] shrink-0 items-center gap-1 rounded-[5px] bg-[#f2f2f7] pl-1.5 pr-[7px] text-[11px] font-medium leading-none text-[#6e6e73]"
    >
      <SourceGlyph k={label.toLowerCase()} />
      {label}
    </span>
  );
}

/** H2: kluss žetons (pelēks rāmis). MINI — vienīgais krāsainais (kluss dzeltenbrūns teksts). */
const CALM_TAG = "inline-flex items-center rounded-[5px] border border-[#e5e5ea] px-1.5 py-px text-[11px] font-medium text-[#8e8e93] whitespace-nowrap";

const REPORT_PURPOSE_FILTERS: { id: ReportPurposeFilter; label: string }[] = [
  { id: "all", label: "Visi" },
  { id: "pre_purchase", label: "Pirms pirkuma" },
  { id: "own_car", label: "Savam auto" },
];

function ReportPurposeFilterBar({
  value,
  onChange,
}: {
  value: ReportPurposeFilter;
  onChange: (next: ReportPurposeFilter) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Atskaites mērķis"
      data-report-purpose-filter=""
      className="flex min-w-0 shrink-0 overflow-x-auto rounded-[9px] bg-[#e9e9ee] p-[2px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {REPORT_PURPOSE_FILTERS.map((item) => {
        const on = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(item.id)}
            className={`inline-flex h-8 shrink-0 items-center rounded-[7px] px-2.5 text-[13px] text-[#3a3a3c] transition sm:h-7 sm:px-3 sm:text-[12.5px] ${on ? "bg-white font-semibold shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "font-medium"}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

const RIGA_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga", year: "numeric", month: "2-digit", day: "2-digit" });
const RIGA_DATETIME = new Intl.DateTimeFormat("lv-LV", {
  timeZone: "Europe/Riga",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
/** J3: MINI — dzeltena pill (vienīgā krāsa līdzās termiņa žetoniem). */
const MINI_PILL = "inline-flex shrink-0 rounded-full bg-[#ffe58f] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#7a5a00]";
const LV_MONTHS = ["janvāris", "februāris", "marts", "aprīlis", "maijs", "jūnijs", "jūlijs", "augusts", "septembris", "oktobris", "novembris", "decembris"];
const LV_MON_SHORT = ["janv.", "febr.", "marts", "apr.", "maijs", "jūn.", "jūl.", "aug.", "sept.", "okt.", "nov.", "dec."];

/** Dienas virsraksts Rīgas laikā: „Šodien · 12. okt.”, „Vakar · 11. okt.”, „10. oktobris”, citā gadā ar gadu. */
export function adminOrderDayLabel(dayKey: string, nowMs: number): string {
  const [y, m, d] = dayKey.split("-").map(Number) as [number, number, number];
  const today = RIGA_DAY.format(new Date(nowMs));
  const yesterday = RIGA_DAY.format(new Date(nowMs - 86_400_000));
  const short = `${d}. ${LV_MON_SHORT[m - 1]}`;
  if (dayKey === today) return `Šodien · ${short}`;
  if (dayKey === yesterday) return `Vakar · ${short}`;
  const thisYear = today.slice(0, 4) === String(y);
  return `${d}. ${LV_MONTHS[m - 1]}${thisYear ? "" : ` ${y}`}`;
}

/** Termiņa garums rindai: dīlera dati 24 h, pārējie 48 h (Nils 01.12). Piepirkumam rinda jau ir mērķa produkts. */
function rowDeadlineWindowMs(o: { checkoutLine?: string | null; amountTotal?: number | null; urgentDeadlineIso?: string }): number {
  // «Steidzami»: termiņš ir solītais brīdis (sākums = termiņš, logs 0).
  if (urgentDeadlineUnix(o) != null) return 0;
  return orderPreparationWindowMs({ checkoutLine: o.checkoutLine, amountTotalCents: o.amountTotal });
}

function urgentDeadlineUnix(o: { urgentDeadlineIso?: string }): number | null {
  const ms = o.urgentDeadlineIso ? Date.parse(o.urgentDeadlineIso) : NaN;
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

/** Termiņa skaitīšanas sākums: steidzamajiem - solītais termiņš, citiem - pasūtījums / piepirkums. */
function rowDeadlineStartUnix(o: { created: number; deadlineFromUnix?: number; urgentDeadlineIso?: string }): number {
  return urgentDeadlineUnix(o) ?? o.deadlineFromUnix ?? o.created;
}

/** Stripe atmaksa / strīds: sarkans teksts tajā pašā čipa formā. */
/** Dīlera datu ielases problēma - sarkana atzīme, lai neviens klients nepaliek nepamanīts. */
/** Ēnu režīms: mazs punkts (zaļš - sistēma sūtītu, dzeltens - aizturētu). Tikai indikators, neko nesūta. */
function DealerShadowDot({ ingest, overlay = false }: { ingest?: AdminOrderIngest | null; overlay?: boolean }) {
  const label = adminIngestShadowLabel(ingest);
  if (!label || !ingest?.shadow) return null;
  const color = ingest.shadow === "send" ? "bg-emerald-500" : "bg-amber-500";
  return (
    <span
      className={
        overlay
          ? `absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--surface)] ${color}`
          : `inline-block h-2 w-2 shrink-0 self-center rounded-full ${color}`
      }
      title={label}
      aria-label={label}
      role="img"
      data-dealer-shadow={ingest.shadow}
    />
  );
}

function DealerJobAlertTag({ label }: { label?: string }) {
  if (!label) return null;
  return <span className={`${CALM_TAG} !border-[#f5c2c0] !text-[#c62828]`}>{label}</span>;
}

const ARCHIVE_TAG_TONE: Record<string, string> = {
  wait: "!border-[#f3d9a4] !text-[#a15c07]",
  todo: "!border-[#bcd7f5] !text-[#0061D2]",
  alert: "!border-[#f5c2c0] !text-[#c62828]",
  done: "!border-[#bfe3cb] !text-[#1d7a3e]",
  muted: "",
};

/** Izsoļu arhīva piedāvājuma statuss (makets 5. solis). */
function ArchiveStatusTag({ status }: { status?: { label: string; tone: string } }) {
  if (!status) return null;
  return <span className={`${CALM_TAG} ${ARCHIVE_TAG_TONE[status.tone] ?? ""}`}>{status.label}</span>;
}

function PaymentAdjustmentTag({ row }: { row: { paymentAdjustmentLabel?: string } }) {
  if (!row.paymentAdjustmentLabel) return null;
  return <span className={`${CALM_TAG} !border-[#f5c2c0] !text-[#c62828]`}>{row.paymentAdjustmentLabel}</span>;
}

function PaymentStatusCalm({ status }: { status: string }) {
  const s = status.toLowerCase();
  const label = s === "unpaid" ? "Pirms apmaksas" : s === "no_payment_required" ? "Bez maksas" : status;
  return <span className={CALM_TAG}>{label}</span>;
}

/** Statuss tikai izņēmumiem - „Apmaksāts” nerādām. */
function PaymentStatusException({ status }: { status: string }) {
  if (status.toLowerCase() === "paid") return null;
  return <PaymentStatusPill status={status} />;
}

function PaymentStatusPill({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (s === "paid") {
    return (
      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800 ring-1 ring-emerald-200/80">
        Apmaksāts
      </span>
    );
  }
  if (s === "unpaid") {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-900 ring-1 ring-amber-200/90">
        Pirms apmaksas
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-600 ring-1 ring-slate-200/80">
      {status}
    </span>
  );
}

function invoicePdfHref(row: AdminOrdersTableRow): string | null {
  if (row.paymentStatus !== "paid" || row.amountTotal == null) return null;
  return row.invoicePdfUrl ?? `/api/admin/invoice/${encodeURIComponent(row.id)}/pdf`;
}

const CONSULTATION_EDITS_PREFIX = "provin-admin-consultation-edits-v1-";

function rowDetailHrefBase(row: AdminOrdersTableRow, defaultBase: string): string {
  if (row.checkoutLine === "provin_select") return "/admin/konsultacijas";
  return defaultBase;
}

function rowEditsLocalStoragePrefix(row: AdminOrdersTableRow, tableDefaultPrefix: string): string {
  if (row.checkoutLine === "provin_select") return CONSULTATION_EDITS_PREFIX;
  return tableDefaultPrefix;
}

/** Summas šūnas mazās ikonas (bez rāmja/fona), 26 px. */
const AMOUNT_ICON_BTN =
  "inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center !rounded-[7px] !border-0 bg-transparent text-[#8e8e93] transition hover:bg-[#f2f2f7] hover:text-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50";
const AMOUNT_ICON_DEL =
  "inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center !rounded-[7px] !border-0 bg-transparent text-[#d92d20] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

/** Rezervēta vieta ikonai, lai summas līdzinās vienā kolonnā. */
function AmountIconSlot() {
  return <span className="inline-block h-[26px] w-[26px] shrink-0" aria-hidden />;
}

/** Summa labajā malā; zem tās sīka otrā rinda (statuss / saite), ja ir. */
function AmountStack({ main, sub }: { main: ReactNode; sub?: ReactNode }) {
  return (
    <span className="inline-flex flex-col items-end">
      <span className="leading-tight">{main}</span>
      {sub ? (
        <span className="mt-0.5 inline-flex items-center justify-end gap-1 text-[11.5px] font-medium leading-tight !text-[#8e8e93]">
          {sub}
        </span>
      ) : null}
    </span>
  );
}

const manualCellEditBtn =
  "inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[var(--color-provin-muted)] shadow-sm transition hover:border-[var(--color-provin-accent)]/35 hover:text-[var(--color-provin-accent)] disabled:cursor-not-allowed disabled:opacity-50";

async function patchManualOrderRequest(
  id: string,
  patch: { created?: number; amountTotal?: number | null },
): Promise<{ ok: boolean; error: string | null }> {
  try {
    const res = await fetch("/api/admin/manual-orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: unknown };
    if (!res.ok) {
      return { ok: false, error: typeof data.error === "string" ? data.error : "Neizdevās saglabāt" };
    }
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Tīkla kļūda" };
  }
}

function unixToDatetimeLocalValue(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "79,99" / "79.99" / "80" → centi; tukšs → null; nederīgs → undefined. */
function parseAmountInputToCents(raw: string): number | null | undefined {
  const t = raw.trim().replace(/\s+/g, "").replace(/€$/u, "").replace(",", ".");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const cents = Math.round(Number.parseFloat(t) * 100);
  return Number.isFinite(cents) ? cents : undefined;
}

/** Manuālā pasūtījuma “Laiks” - skats + labošana (datetime-local). */
function ManualOrderDateCell({ id, created }: { id: string; created: number }) {
  const router = useRouter();
  const dateFmt = new Intl.DateTimeFormat("lv-LV", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Riga" });
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(() => unixToDatetimeLocalValue(created));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(async () => {
    const ms = new Date(value).getTime();
    if (!Number.isFinite(ms)) {
      setError("Nederīgs datums");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await patchManualOrderRequest(id, { created: Math.floor(ms / 1000) });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditing(false);
    router.refresh();
  }, [id, value, router]);

  if (!editing) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span>{dateFmt.format(new Date(created * 1000))}</span>
        <button
          type="button"
          onClick={() => {
            setValue(unixToDatetimeLocalValue(created));
            setError(null);
            setEditing(true);
          }}
          className={manualCellEditBtn}
          aria-label="Labot laiku"
          title="Labot laiku"
        >
          <Pencil className="h-3 w-3" strokeWidth={2} aria-hidden />
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex items-center gap-1.5">
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={saving}
          className="rounded-md border border-slate-200/90 bg-white px-1.5 py-1 text-[11px] text-[var(--color-apple-text)] shadow-sm focus:border-[var(--color-provin-accent)]/50 focus:outline-none"
        />
        <button type="button" onClick={() => void save()} disabled={saving} className={manualCellEditBtn} aria-label="Saglabāt laiku" title="Saglabāt">
          {saving ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          ) : (
            <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />
          )}
        </button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className={manualCellEditBtn} aria-label="Atcelt" title="Atcelt">
          <X className="h-3 w-3" strokeWidth={2.5} aria-hidden />
        </button>
      </span>
      {error ? <span className="text-[10px] leading-snug text-red-600">{error}</span> : null}
    </span>
  );
}

/** Manuālā pasūtījuma “Summa” - skats + labošana (EUR). */
function ManualOrderAmountCell({
  id,
  amountTotal,
  currency,
  sub,
  trailing,
}: {
  id: string;
  amountTotal: number | null;
  currency: string | null;
  /** Otrā rinda zem summas (piem. «nav apmaksāts»). */
  sub?: ReactNode;
  /** Aiz zīmuļa (dzēšanas poga vai tukša vieta). */
  trailing?: ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(() => (amountTotal == null ? "" : (amountTotal / 100).toFixed(2)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(async () => {
    const cents = parseAmountInputToCents(value);
    if (cents === undefined) {
      setError("Nederīga summa (piem. 79,99)");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await patchManualOrderRequest(id, { amountTotal: cents });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditing(false);
    router.refresh();
  }, [id, value, router]);

  if (!editing) {
    return (
      <span className="inline-flex items-center justify-end">
        <AmountStack main={formatMoneyEur(amountTotal, currency)} sub={sub} />
        <button
          type="button"
          onClick={() => {
            setValue(amountTotal == null ? "" : (amountTotal / 100).toFixed(2));
            setError(null);
            setEditing(true);
          }}
          className={`ml-1 ${AMOUNT_ICON_BTN}`}
          aria-label="Labot summu"
          title="Labot summu"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
        </button>
        {trailing ?? <AmountIconSlot />}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
            if (e.key === "Escape") setEditing(false);
          }}
          disabled={saving}
          placeholder="79,99"
          className="w-20 rounded-md border border-slate-200/90 bg-white px-1.5 py-1 text-right text-[11px] tabular-nums text-[var(--color-apple-text)] shadow-sm focus:border-[var(--color-provin-accent)]/50 focus:outline-none"
          autoFocus
        />
        <span className="text-[11px] text-[var(--color-provin-muted)]">€</span>
        <button type="button" onClick={() => void save()} disabled={saving} className={manualCellEditBtn} aria-label="Saglabāt summu" title="Saglabāt">
          {saving ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          ) : (
            <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />
          )}
        </button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className={manualCellEditBtn} aria-label="Atcelt" title="Atcelt">
          <X className="h-3 w-3" strokeWidth={2.5} aria-hidden />
        </button>
      </span>
      {error ? <span className="text-[10px] leading-snug text-red-600">{error}</span> : null}
    </span>
  );
}

/** Manuālā pasūtījuma dzēšana (ar apstiprinājumu). */
function ManualOrderDeleteButton({ id }: { id: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  const onDelete = useCallback(async () => {
    if (!window.confirm("Dzēst šo manuālo pasūtījumu? Darbība nav atgriezeniska.")) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/manual-orders?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      console.error("[admin] manual order delete", res.status);
    } catch (e) {
      console.error("[admin] manual order delete", e);
    } finally {
      setDeleting(false);
    }
  }, [id, router]);

  return (
    <button
      type="button"
      onClick={() => void onDelete()}
      disabled={deleting}
      className={AMOUNT_ICON_DEL}
      aria-label="Dzēst manuālo pasūtījumu"
      title="Dzēst manuālo pasūtījumu"
    >
      {deleting ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      ) : (
        <Trash2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
      )}
    </button>
  );
}

type OrderRowView = {
  pdfHref: string | null;
  detailBase: string;
  orderHref: string;
  vin: string;
  hasVin: boolean;
  primaryClient: string;
  secondaryClient: string;
  dealerHighlight: boolean;
  miniHighlight: boolean;
  partnerHighlight: boolean;
  partnerCompanyName: string;
  partnerPurposeLabel: string;
  reportPurposeLabel: string;
  paidServiceLabel: string;
  reportLangLabel: string;
  isPack: boolean;
  packLabel: string;
  isPartnerVin: boolean;
};

type ClientOverride = {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  vin?: string;
};

function AdminOrdersMobileChrome({
  colorFilter,
  onColorFilter,
  ingestFilter = "all",
  onIngestFilter,
  purposeFilter = "all",
  onPurposeFilter,
  ingestCounts,
  filterCounts,
  belowTitle,
  showUnpaidViewSwitch,
  title = "Pasūtījumi",
}: {
  title?: string;
  colorFilter: AuditResultColor | "all" | "none";
  onColorFilter: (c: AuditResultColor | "all" | "none") => void;
  ingestFilter?: AdminIngestFilter;
  onIngestFilter?: (f: AdminIngestFilter) => void;
  purposeFilter?: ReportPurposeFilter;
  onPurposeFilter?: (f: ReportPurposeFilter) => void;
  ingestCounts?: Record<Exclude<AdminIngestFilter, "all">, number>;
  filterCounts: { all: number; green: number; orange: number; red: number; none: number };
  belowTitle?: ReactNode;
  showUnpaidViewSwitch?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/admin/dashboard";
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const [moreOpen, setMoreOpen] = useState(false);
  const sort = sp.get("sort") === "oldest" ? "oldest" : "newest";
  const first = useRef(true);

  const push = (next: { q?: string; sort?: string }) => {
    const p = new URLSearchParams(sp.toString());
    const nq = next.q ?? q;
    if (nq.trim()) p.set("q", nq.trim());
    else p.delete("q");
    const ns = next.sort ?? sort;
    if (ns === "oldest") p.set("sort", "oldest");
    else p.delete("sort");
    p.delete("limit");
    const qs = p.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(() => push({ q }), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <>
    <AdminMobileTopBar
      title={title}
      trailing={
        <>
          <AdminMobileRoundBtn
            name="kartot"
            label={sort === "oldest" ? "Vecākie" : "Jaunākie"}
            onClick={() => push({ sort: sort === "oldest" ? "newest" : "oldest" })}
          />
          <AdminMobileRoundBtn name="vairak" label="Darbības" onClick={() => setMoreOpen(true)} />
          {/* Primārā darbība (poga D): tumša, balta ikona. */}
          <span className="max-md:[&_button]:h-11 max-md:[&_button]:w-11 max-md:[&_button]:justify-center max-md:[&_button]:rounded-full max-md:[&_button]:border-0 max-md:[&_button]:bg-[var(--am-btn-primary-bg)] max-md:[&_button]:px-0 max-md:[&_button]:text-[0px] max-md:[&_button]:text-[var(--am-btn-primary-fg)] max-md:[&_button]:shadow-none">
            <AdminCreateManualOrderButton compact />
          </span>
        </>
      }
    >
      <div className={`flex items-center gap-2 ${pending ? "opacity-60" : ""}`}>
        <div className="min-w-0 flex-1">
          <AdminMobileSearchField value={q} onChange={setQ} placeholder="Meklēt VIN, klientu" />
        </div>
      </div>
      {/* Viena čipu josla: rezultāta filtri + "Neapmaksāti" (atsevišķs skats). */}
      <div className="mt-3">
        <AdminMobileChips
          value={ingestFilter !== "all" ? `ing:${ingestFilter}` : colorFilter}
          onChange={(id) => {
            if (id === "unpaid") {
              router.push(`${pathname}?view=unpaid`);
              return;
            }
            if (id.startsWith("ing:")) {
              onIngestFilter?.(id.slice(4) as AdminIngestFilter);
              return;
            }
            onColorFilter(id as AuditResultColor | "all" | "none");
          }}
          items={[
            { id: "all", label: adminMobileAuditFilterLabel("all"), count: filterCounts.all },
            // Ielases filtri - tikai, ja sarakstā tādi ir (vai filtrs jau ieslēgts).
            ...ADMIN_INGEST_CHIPS.filter((c) => (ingestCounts?.[c.id] ?? 0) > 0 || ingestFilter === c.id).map((c) => ({
              id: `ing:${c.id}`,
              label: c.label,
              count: ingestCounts?.[c.id] ?? 0,
            })),
            { id: "orange", label: adminMobileAuditFilterLabel("orange"), count: filterCounts.orange },
            { id: "green", label: adminMobileAuditFilterLabel("green"), count: filterCounts.green },
            { id: "red", label: adminMobileAuditFilterLabel("red"), count: filterCounts.red },
            { id: "none", label: adminMobileAuditFilterLabel("none"), count: filterCounts.none },
            ...(showUnpaidViewSwitch ? [{ id: "unpaid", label: "Neapmaksāti" }] : []),
          ]}
        />
      </div>
    </AdminMobileTopBar>
        {onPurposeFilter ? (
          <div className="mt-2 px-4">
            <ReportPurposeFilterBar value={purposeFilter} onChange={onPurposeFilter} />
          </div>
        ) : null}
        {belowTitle ? <div className="mt-2 px-4 md:hidden">{belowTitle}</div> : null}
    <AdminMobileSheet open={moreOpen} title="Darbības" onClose={() => setMoreOpen(false)}>
      <div className="space-y-2">
        <Link
          href="/admin/kopsavilkums"
          onClick={() => setMoreOpen(false)}
          className="am-press flex h-[50px] w-full items-center gap-3 rounded-[18px] bg-[var(--fill-secondary)] px-4 text-[16px] text-[var(--label)]"
        >
          <AdminMobileIcon name="rits" className="h-5 w-5" />
          <span className="min-w-0 flex-1">Rīta kopsavilkums</span>
          <AdminMobileIcon name="uzPrieksu" className="h-4 w-4 text-[var(--label-secondary)]" />
        </Link>
        <AdminClientLinkButton variant="sheet" />
        <AdminBusinessLinkButton variant="sheet" />
        <button
          type="button"
          onClick={() => {
            push({ sort: sort === "oldest" ? "newest" : "oldest" });
            setMoreOpen(false);
          }}
          className="am-press flex h-[50px] w-full items-center gap-3 rounded-[18px] bg-[var(--fill-secondary)] px-4 text-[16px] text-[var(--label)]"
        >
          <AdminMobileIcon name="kartot" className="h-5 w-5" />
          {sort === "oldest" ? "Rādīt jaunākos" : "Rādīt vecākos"}
        </button>
        {/* Eksports telefonā ir šeit, nevis lapas apakšā. */}
        <div className="pt-2">
          <AdminOrdersExportButton variant="sheet" />
        </div>
      </div>
    </AdminMobileSheet>
    </>
  );
}

const ADMIN_INGEST_CHIPS: { id: Exclude<AdminIngestFilter, "all">; label: string }[] = [
  { id: "not_sent", label: "Nav nosūtīti" },
  { id: "errors", label: "Kļūdas" },
  { id: "running", label: "Ielasa" },
];

/**
 * Telefona kartītes virsraksts: auto (CSDD melnrakstā, citādi no VIN), tad klients vai VIN; nekad tikai "-".
 * 23.11: e-pasts / klienta vārds virsrakstā nav auto - ja VIN atšifrējas, rāda auto.
 */
export function adminOrderCardTitle(
  makeModel: string | null | undefined,
  v: { primaryClient: string; vin: string; hasVin: boolean },
): string {
  const model = makeModel?.trim();
  if (model) return model;
  const fromVin = v.hasVin ? adminPhoneCarFromVin(v.vin) : null;
  if (fromVin) return fromVin;
  if (v.primaryClient && v.primaryClient !== "-") return v.primaryClient;
  if (v.hasVin) return v.vin;
  return "Pasūtījums bez datiem";
}

/** «Atlikušas 45 h» -> «45 h» (rindā vieta ir maza); «Kavē 6 h», «Gatavs» paliek. */
/** Telefona kartītē īss laiks: «03.12 12:09» (cits gads - «03.12.25 12:09»). Rīgas laikā. */
export function phoneShortDate(createdUnix: number, nowMs: number | null): string {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Riga",
  });
  const partsOf = (d: Date) => {
    const parts = fmt.formatToParts(d);
    return (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  };
  const get = partsOf(new Date(createdUnix * 1000));
  const sameYear = nowMs == null || partsOf(new Date(nowMs))("year") === get("year");
  const date = sameYear ? `${get("day")}.${get("month")}` : `${get("day")}.${get("month")}.${get("year")}`;
  return `${date} ${get("hour")}:${get("minute")}`;
}

export function phoneDeadlineText(tag: AdminMobileDeadlineTag): string {
  return tag.label.replace(/^Atlikušas\s+/, "");
}

/** Viena rinda gan tabulai, gan telefona kartēm, lai abi skati nekad neatšķiras. */
function orderRowView(
  o: AdminOrdersTableRow,
  ov: ClientOverride | undefined,
  detailBaseNormalized: string,
): OrderRowView {
  const detailBase = rowDetailHrefBase(o, detailBaseNormalized);
  const name = ov?.customerName ?? (o.customerName?.trim() ?? "");
  const email = ov?.customerEmail ?? (o.customerEmail?.trim() ?? "");
  const phone = ov?.customerPhone ?? (o.customerPhone?.trim() ?? "");
  const vin = ov?.vin ?? (o.vin?.trim() ?? "");
  const partnerCompanyName = o.partnerCompanyName?.trim() ?? "";
  const isPack = isB2bPackAdminOrder(o);
  const partnerHighlight =
    !isPack &&
    isPartnerHighlightAdminOrder({
      partnerCompanyName,
      partnerId: o.partnerId,
      notes: o.notes,
    });
  const isPartnerVin = isPartnerVinAdminOrder({
    isB2bPack: o.isB2bPack,
    isManual: o.isManual,
    isDemo: o.isDemo,
    checkoutLine: o.checkoutLine,
    vin: o.vin,
    partnerCompanyName,
    partnerId: o.partnerId,
    notes: o.notes,
  });
  return {
    pdfHref: invoicePdfHref(o),
    detailBase,
    orderHref: `${detailBase}/${encodeURIComponent(o.id)}`,
    vin,
    hasVin: vin.length > 0,
    primaryClient: partnerCompanyName || name || email || phone || "-",
    secondaryClient: [partnerCompanyName && name ? name : "", name && !partnerCompanyName ? email : "", phone]
      .filter(Boolean)
      .join(" · "),
    dealerHighlight:
      !isPack &&
      !partnerHighlight &&
      isDealerHighlightAdminOrder({
        checkoutLine: o.checkoutLine,
        amountTotalCents: o.amountTotal,
      }),
    miniHighlight:
      !isPack &&
      !partnerHighlight &&
      isMiniHighlightAdminOrder({
        checkoutLine: o.checkoutLine,
        amountTotalCents: o.amountTotal,
      }),
    partnerHighlight,
    partnerCompanyName,
    partnerPurposeLabel: isPack ? "" : partnerAuditPurposeLabelLv(o.partnerAuditPurpose),
    reportPurposeLabel: isPack ? "" : reportPurposeBadgeLv(o.reportPurpose),
    paidServiceLabel:
      !isPack && partnerHighlight
        ? b2bPaidServiceLabelLv({ notes: o.notes, checkoutLine: o.checkoutLine }) ?? ""
        : "",
    reportLangLabel: !isPack && partnerHighlight ? b2bChosenReportLangLabel(o.notes) ?? "" : "",
    isPack,
    packLabel: isPack
      ? b2bPackInfoLabelLv({ checkoutLine: o.checkoutLine, packQty: o.packQty, fulfillment: o.isB2bTopup ? "b2b_wallet_topup" : null })
      : "",
    isPartnerVin,
  };
}

export function AdminOrdersTable({
  orders,
  orderDetailHrefBase = "/admin/orders",
  orderEditsLocalStorageKeyPrefix = "provin-admin-order-edits-v1-",
  consultationList = false,
  toolbarEnd,
  toolbarSearch,
  toolbarInfo,
  toolbarActions,
  doneOrder = "desc",
  belowTopBar,
  showUnpaidViewSwitch = false,
  reviewQueueOrders,
}: {
  /** 03.12 (Nila «labāka, ergonomiskāka, kompaktāka» rīkjosla): 1. rinda - filtri + plaša meklēšana. */
  toolbarSearch?: ReactNode;
  /** 2. rinda kreisajā pusē: skaitītāji / ātrie filtri (summas čips, arhīva čipi), aiz «Gaida atsauksmes lūgumu». */
  toolbarInfo?: ReactNode;
  /** 2. rinda labajā pusē: darbības (Jauna klienta saite, Business saite, Jauns). */
  toolbarActions?: ReactNode;
  /** «Gaida atsauksmes lūgumu» kandidāti no visiem pasūtījumiem (nav - ņem redzamās rindas). */
  reviewQueueOrders?: AdminOrdersTableRow[];
  /** Izpildīto dienu secība (servera kārtošana „Vecākie” → asc). */
  doneOrder?: "desc" | "asc";
  /** Papildu vadīklas tās pašas rīkjoslas labajā pusē (PRO saraksts: summas slēdzis, „＋ Jauns”). */
  toolbarEnd?: ReactNode;
  orders: AdminOrdersTableRow[];
  /** Piem. `/admin/konsultacijas` - saite „Atvērt”. */
  orderDetailHrefBase?: string;
  /** Lokālā pārdefinēšana klienta laukiem tabulā (atšķirīgs prefikss konsultācijām). */
  orderEditsLocalStorageKeyPrefix?: string;
  /** Saglabāts API savietojamībai (konsultāciju saraksta wrapperiem). */
  consultationList?: boolean;
  belowTopBar?: ReactNode;
  /** Pasūtījumu saraksts: Visi | Neapmaksāti. Konsultācijās nē. */
  showUnpaidViewSwitch?: boolean;
}) {
  void consultationList;
  const router = useRouter();
  const [completeOverride, setCompleteOverride] = useState<Record<string, boolean>>({});
  const [colorOverride, setColorOverride] = useState<Record<string, AuditResultColor | null>>({});
  const [colorFilter, setColorFilter] = useState<AuditResultColor | "all" | "none">("all");
  /** Telefons: ielases filtri «Nav nosūtīti / Kļūdas / Ielasa» (22.11 makets v3). */
  const searchParams = useSearchParams();
  // «Šodien» sākums atver sarakstu ar `?ielase=nav-nosutiti|kludas|ielasa`.
  const [ingestFilter, setIngestFilter] = useState<AdminIngestFilter>(() =>
    parseAdminOrdersIngestParam(searchParams?.get(ADMIN_ORDERS_INGEST_PARAM)),
  );
  const [purposeFilter, setPurposeFilter] = useState<ReportPurposeFilter>("all");
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);
  const swipeRef = useRef<{ id: string; x: number; dx: number } | null>(null);
  const lastSwipeDx = useRef(0);
  const pathname = usePathname();
  const deadlineFilter = parseAdminOrdersDeadlineFilter(searchParams?.get(ADMIN_ORDERS_DEADLINE_PARAM));
  // Laiks tikai pēc ielādes, lai serveris un pārlūks renderē vienu un to pašu.
  const [deadlineNow, setDeadlineNow] = useState<number | null>(null);
  useEffect(() => setDeadlineNow(Date.now()), [deadlineFilter]);
  const [undo, setUndo] = useState<{ id: string; complete: boolean; label: string } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 5000);
    return () => window.clearTimeout(t);
  }, [undo]);
  const [clientOverrides, setClientOverrides] = useState<
    Record<string, { customerName?: string; customerEmail?: string; customerPhone?: string; vin?: string }>
  >({});

  useEffect(() => {
    const run = () => {
      const next: Record<string, { customerName?: string; customerEmail?: string; customerPhone?: string; vin?: string }> = {};
      for (const o of orders) {
        try {
          const prefix = rowEditsLocalStoragePrefix(o, orderEditsLocalStorageKeyPrefix);
          const raw = localStorage.getItem(`${prefix}${o.id}`);
          if (!raw) continue;
          const p = JSON.parse(raw) as Record<string, unknown>;
          const customerName = typeof p.customerName === "string" ? p.customerName.trim() : "";
          const customerEmail = typeof p.customerEmail === "string" ? p.customerEmail.trim() : "";
          const customerPhone = typeof p.customerPhone === "string" ? p.customerPhone.trim() : "";
          const vin = typeof p.vin === "string" ? p.vin.trim() : "";
          if (!customerName && !customerEmail && !customerPhone && !vin) continue;
          next[o.id] = {
            ...(customerName ? { customerName } : {}),
            ...(customerEmail ? { customerEmail } : {}),
            ...(customerPhone ? { customerPhone } : {}),
            ...(vin ? { vin } : {}),
          };
        } catch {
          /* ignore localStorage parsing issues */
        }
      }
      setClientOverrides(next);
    };

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 800 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(run, 0);
    return () => window.clearTimeout(t);
  }, [orders, orderEditsLocalStorageKeyPrefix]);

  const displayedOrders = useMemo(() => {
    const withMeta = orders.map((o) => ({
      ...o,
      auditComplete: o.id in completeOverride ? completeOverride[o.id] : Boolean(o.auditComplete),
      auditResultColor:
        o.id in colorOverride ? colorOverride[o.id] : (o.auditResultColor ?? null),
    }));
    const filtered =
      colorFilter === "all"
        ? withMeta
        : colorFilter === "none"
          ? withMeta.filter((o) => !o.auditResultColor)
          : withMeta.filter((o) => o.auditResultColor === colorFilter);
    const byDeadline =
      deadlineFilter && deadlineNow != null
        ? filtered.filter((o) => matchesAdminOrdersDeadlineFilter({ ...o, amountTotalCents: o.amountTotal }, deadlineFilter, deadlineNow))
        : filtered;
    const byIngest =
      ingestFilter === "all" ? byDeadline : byDeadline.filter((o) => adminIngestMatchesFilter(o.ingest, ingestFilter));
    return sortAdminOrdersIncompleteFirst(filterAdminOrdersByReportPurpose(byIngest, purposeFilter));
  }, [orders, completeOverride, colorOverride, colorFilter, deadlineFilter, deadlineNow, ingestFilter, purposeFilter]);

  /**
   * NOTEIKUMS: visi aktīvie (neizpildītie) vienmēr augšā grupā „Aktīvie” (jaunākie ienākušie pirmie,
   * kavētie netiek celti augšā - sk. partitionAdminOrdersActiveFirst); izpildītie zemāk pa dienām (Rīgas laikā).
   */
  const dayGroups = useMemo(() => {
    const { active, done } = partitionAdminOrdersActiveFirst(displayedOrders);
    const sumOf = (list: typeof displayedOrders) =>
      list.reduce((n, o) => n + (typeof o.amountTotal === "number" ? o.amountTotal : 0), 0);
    const map = new Map<string, typeof displayedOrders>();
    for (const o of done) {
      const key = RIGA_DAY.format(new Date(o.created * 1000));
      const list = map.get(key);
      if (list) list.push(o);
      else map.set(key, [o]);
    }
    const days = [...map.entries()]
      .sort((a, b) => (doneOrder === "asc" ? -1 : 1) * (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
      .map(([key, list]) => ({
        key,
        isActive: false,
        list: doneOrder === "asc" ? [...list].sort((x, y) => x.created - y.created) : list,
        sum: sumOf(list),
      }));
    return active.length > 0
      ? [{ key: "__active", isActive: true, list: active, sum: sumOf(active) }, ...days]
      : days;
  }, [displayedOrders, doneOrder]);
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => setNowMs(Date.now()), []);
  const markComplete = useCallback((id: string, complete: boolean) => {
    setCompleteOverride((prev) => ({ ...prev, [id]: complete }));
  }, []);

  /** Vilkšana pa labi: "Izpildīts" ieslēgts vai izslēgts, ar atsaukšanu 5 s. */
  const swipeToggleComplete = useCallback(
    async (id: string, current: boolean, title: string) => {
      const next = !current;
      markComplete(id, next);
      setUndo({ id, complete: next, label: `${next ? "Izpildīts" : "Atkal aktīvs"} · ${title}` });
      if (!(await postAdminAuditComplete(id, next))) {
        markComplete(id, current);
        setUndo(null);
        window.alert("Neizdevās saglabāt „Izpildīts”.");
      }
    },
    [markComplete],
  );

  const undoSwipe = useCallback(async () => {
    if (!undo) return;
    const { id, complete } = undo;
    setUndo(null);
    markComplete(id, !complete);
    if (!(await postAdminAuditComplete(id, !complete))) {
      markComplete(id, complete);
      window.alert("Neizdevās atsaukt.");
    }
  }, [markComplete, undo]);

  const markColor = useCallback((id: string, color: AuditResultColor | null) => {
    setColorOverride((prev) => ({ ...prev, [id]: color }));
  }, []);

  const detailBaseNormalized = orderDetailHrefBase.replace(/\/$/, "");
  const hug = "w-[1%] whitespace-nowrap";
  /** 02.12 (2): tukšās ikonu vietas summas šūnā tikai, ja sarakstā ir manuāls pasūtījums (zīmulis / dzēst). */
  const reserveAmountIcons = useMemo(() => displayedOrders.some((o) => o.isManual), [displayedOrders]);


  const filterCounts = useMemo(() => {
    const withColor = orders.map((o) => ({
      color: o.id in colorOverride ? colorOverride[o.id] : (o.auditResultColor ?? null),
    }));
    return {
      all: withColor.length,
      green: withColor.filter((o) => o.color === "green").length,
      orange: withColor.filter((o) => o.color === "orange").length,
      red: withColor.filter((o) => o.color === "red").length,
      none: withColor.filter((o) => !o.color).length,
    };
  }, [orders, colorOverride]);
  const ingestCounts = useMemo(() => countAdminIngestFilters(orders.map((o) => o.ingest)), [orders]);

  return (
    <>
      {/* 48 h SLA josla saraksta augšā noņemta (Nils 25.11) - termiņš redzams kolonnā «Termiņš» (audits 48 h, dīleris 24 h). */}
      {/* V1: viena slaida rinda - rezultāta segmenti kreisi, papildu vadīklas labi. */}
      {/* QA 03.12: čipi nekad nesaspiežas (bija «Neapmaks», «Sarka»); ja rindā nepietiek vietas, labās vadīklas pāriet nākamajā rindā. */}
      <div className="mt-2 hidden flex-col gap-2 md:flex" data-orders-toolbar>
        {/* 1. rinda: filtri (skats + rezultāts) kreisi, plaša meklēšana + kārtošana pārējā platumā. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2" data-orders-toolbar-row="filters">
          {showUnpaidViewSwitch ? <AdminOrdersViewSwitch /> : null}
          <div role="tablist" aria-label="Rezultāts" className="flex min-w-0 shrink-0 overflow-x-auto rounded-[9px] bg-[#e9e9ee] p-[2px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(["all", ...AUDIT_RESULT_COLORS, "none"] as const).map((c) => {
              const on = colorFilter === c;
              const label = c === "all" ? "Visi" : c === "none" ? "Bez" : AUDIT_RESULT_COLOR_LABEL_LV[c];
              return (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-label={c === "none" ? "Bez krāsas" : label}
                  title={c === "none" ? "Bez krāsas" : label}
                  onClick={() => setColorFilter(c)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] transition sm:h-7 sm:px-3 sm:text-[12.5px] ${on ? "bg-white font-semibold text-[var(--color-apple-text)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "font-medium text-[#3a3a3c]"}`}
                >
                  {c === "all" ? null : c === "none" ? (
                    <span className="h-2 w-2 rounded-full bg-slate-200 ring-1 ring-slate-300/80" aria-hidden />
                  ) : (
                    <span className={`h-2 w-2 rounded-full ${AUDIT_RESULT_COLOR_DOT_CLASS[c]}`} aria-hidden />
                  )}
                  <span className={c === "all" ? "" : "hidden sm:inline"}>{label}</span>
                </button>
              );
            })}
          </div>
          <ReportPurposeFilterBar value={purposeFilter} onChange={setPurposeFilter} />
          {toolbarSearch ? <div className="flex min-w-[16rem] flex-1 items-center">{toolbarSearch}</div> : null}
          {toolbarEnd ? <div className="ml-auto flex min-w-0 shrink items-center justify-end gap-1.5 whitespace-nowrap">{toolbarEnd}</div> : null}
        </div>
        {/* 2. rinda: «Gaida atsauksmes lūgumu» + skaitītāji kreisi, darbības labi. Saraksts atveras zem rindas. */}
        {consultationList && !toolbarInfo && !toolbarActions ? null : (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2" data-orders-toolbar-row="actions">
            {consultationList ? null : (
              <AdminReviewRequestQueue
                orders={reviewQueueOrders ?? orders}
                orderDetailHrefBase={orderDetailHrefBase}
                variant="desktop"
                layout="toolbar"
              />
            )}
            {toolbarInfo}
            {toolbarActions ? (
              <div className="ml-auto flex min-w-0 shrink-0 items-center justify-end gap-1.5 whitespace-nowrap">{toolbarActions}</div>
            ) : null}
          </div>
        )}
      </div>

      {/* Telefonā: stikla josla + kartītes. Desktop tabula zemāk paliek neskarta. */}
      <div className="amx amx-orders md:hidden">
        <AdminOrdersMobileChrome
          colorFilter={colorFilter}
          onColorFilter={(c) => {
            setIngestFilter("all");
            setColorFilter(c);
          }}
          ingestFilter={ingestFilter}
          onIngestFilter={(f) => {
            setColorFilter("all");
            setIngestFilter(f);
          }}
          purposeFilter={purposeFilter}
          onPurposeFilter={setPurposeFilter}
          ingestCounts={ingestCounts}
          filterCounts={filterCounts}
          belowTitle={belowTopBar}
          showUnpaidViewSwitch={showUnpaidViewSwitch}
          title={consultationList ? "Konsultācijas" : "Pasūtījumi"}
        />
      {deadlineFilter ? (
        <div className="mx-4 mt-2 flex items-center justify-between gap-2 rounded-[14px] bg-[var(--surface)] px-3 py-2 shadow-[var(--am-card-shadow)]">
          <span className="text-[14px] font-semibold text-[#b91c1c]">Rāda: {adminOrdersDeadlineFilterLabel(deadlineFilter)}</span>
          <button
            type="button"
            className="am-press min-h-9 rounded-full bg-[var(--fill-secondary)] px-3 text-[13px] font-semibold text-[var(--label)]"
            onClick={() => {
              const next = new URLSearchParams(searchParams?.toString() ?? "");
              next.delete(ADMIN_ORDERS_DEADLINE_PARAM);
              const q = next.toString();
              router.replace(q ? `${pathname}?${q}` : pathname || "/admin/dashboard");
            }}
          >
            Rādīt visus
          </button>
        </div>
      ) : null}
      {consultationList ? null : (
        <div className="mx-4 mt-2">
          <AdminReviewRequestQueue orders={reviewQueueOrders ?? orders} orderDetailHrefBase={orderDetailHrefBase} variant="mobile" />
        </div>
      )}
      {/* 22.11 makets v2/v3: dienas grupa - viens stikla saraksts; rindā auto, VIN, produkts · laiks · cena,
          termiņš labajā pusē (punkts + teksts, sarkans tikai kavējot), ielases ikona kreisajā pusē. */}
      <div className="mt-2 px-4" data-amx-order-list>
        {dayGroups.map((g) => (
        <section key={g.key} className="mb-4">
          <div className="flex items-baseline justify-between px-1 pb-2 pt-1 text-[13px] font-medium text-[var(--label-secondary)] amx-mut">
            <span>{g.isActive ? "Aktīvie" : nowMs != null ? adminOrderDayLabel(g.key, nowMs) : g.key}</span>
            <span className="tabular-nums">
              {g.list.length} · {formatMoneyEur(g.sum, "eur")}
            </span>
          </div>
          <ul className="amx-card amx-list">
          {g.list.map((o) => {
          const v = orderRowView(o, clientOverrides[o.id], detailBaseNormalized);
          const tone = adminOrderCardTone({
            createdUnix: o.created,
            nowMs: nowMs ?? Date.now(),
            complete: Boolean(o.auditComplete) || Boolean(o.fullyReversed),
            isPack: v.isPack,
            partnerHighlight: v.partnerHighlight,
            dealerHighlight: v.dealerHighlight,
            miniHighlight: v.miniHighlight,
          });
          const ingest = v.isPack ? null : o.ingest ?? null;
          const ctrTodo = v.isPack ? null : o.ctrTodo ?? null;
          const manualUnpaid = isManualUnpaidAdminOrder(o);
          const sentLabel = adminIngestSentLabel(ingest);
          const title = v.isPack ? v.packLabel : adminOrderCardTitle(o.makeModel, v);
          const deadline: AdminMobileDeadlineTag | null = v.isPack
            ? null
            : o.fullyReversed
              ? { label: o.paymentAdjustmentLabel || "Atmaksāts", tone: "done" }
              : formatAdminMobileDeadlineTag(rowDeadlineStartUnix(o), {
                  complete: Boolean(o.auditComplete),
                  nowMs: nowMs ?? undefined,
                  windowMs: rowDeadlineWindowMs(o),
                });
          // Klients sarakstā tikai konsultācijām, partneriem un pakām (citiem - auto; klients ir pasūtījumā).
          const subClient =
            (consultationList || v.partnerHighlight || v.isPack) &&
            v.primaryClient &&
            v.primaryClient !== "-" &&
            v.primaryClient !== adminOrderCardTitle(o.makeModel, v)
              ? v.primaryClient
              : "";
          const product = v.isPack
            ? ""
            : adminPhoneProductLabel(paidProductLabel({ checkoutLine: o.checkoutLine, amountTotalCents: o.amountTotal }));
          const openOrderFromCard = (e: MouseEvent) => {
            if (v.isPack) return;
            if (!shouldOpenAdminOrderFromRowClick(e.target)) return;
            if (e.metaKey || e.ctrlKey || e.button === 1) {
              window.open(v.orderHref, "_blank", "noopener,noreferrer");
              return;
            }
            router.push(v.orderHref);
          };
          return (
            <li
              key={o.id}
              role={v.isPack ? undefined : "link"}
              tabIndex={v.isPack ? undefined : 0}
              data-amx-tone={tone ?? undefined}
              data-manual-unpaid={manualUnpaid ? "" : undefined}
              data-ctr-todo={ctrTodo ? "" : undefined}
              className={`am-press ${v.isPack ? "cursor-default" : "cursor-pointer"}${manualUnpaid ? " opacity-[0.55]" : ""}${ctrTodo ? " relative" : ""}`}
              onPointerDown={(e) => {
                if (!v.pdfHref && v.isPack) return;
                swipeRef.current = { id: o.id, x: e.clientX, dx: 0 };
              }}
              onPointerMove={(e) => {
                const s = swipeRef.current;
                if (!s || s.id !== o.id) return;
                // Pa kreisi: PDF (ja ir). Pa labi: Izpildīts (nav pakām).
                const raw = e.clientX - s.x;
                s.dx = raw < 0 ? (v.pdfHref ? raw : 0) : v.isPack ? 0 : Math.min(120, raw);
                e.currentTarget.style.transform = `translateX(${s.dx}px)`;
                e.currentTarget.style.transition = "none";
                e.currentTarget.style.boxShadow = s.dx > 24 ? "inset 4px 0 0 var(--amx-green)" : "";
              }}
              onPointerUp={(e) => {
                const s = swipeRef.current;
                e.currentTarget.style.transform = "";
                e.currentTarget.style.boxShadow = "";
                e.currentTarget.style.transition = "transform var(--d-std) var(--ease-out)";
                lastSwipeDx.current = s?.dx ?? 0;
                if (s && s.dx < -72 && v.pdfHref) {
                  window.open(v.pdfHref, "_blank", "noopener,noreferrer");
                }
                if (s && s.dx > 72 && !v.isPack) {
                  void swipeToggleComplete(o.id, Boolean(o.auditComplete), adminOrderCardTitle(o.makeModel, v));
                }
                swipeRef.current = null;
              }}
              onPointerCancel={(e) => {
                e.currentTarget.style.transform = "";
                swipeRef.current = null;
              }}
              onClick={
                v.isPack
                  ? undefined
                  : (e) => {
                      if (Math.abs(lastSwipeDx.current) > 12) {
                        lastSwipeDx.current = 0;
                        return;
                      }
                      openOrderFromCard(e);
                    }
              }
              onAuxClick={
                v.isPack
                  ? undefined
                  : (e) => {
                      if (e.button !== 1) return;
                      openOrderFromCard(e);
                    }
              }
              onContextMenu={(e) => {
                e.preventDefault();
                setCardMenuId(o.id);
              }}
              onKeyDown={
                v.isPack
                  ? undefined
                  : (e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      router.push(v.orderHref);
                    }
              }
            >
              {v.isPack ? null : (
                <div className="sr-only" data-admin-audit-color={o.id}>
                  <AdminAuditDeadlineCell
                    sessionId={o.id}
                    createdUnixSec={rowDeadlineStartUnix(o)}
                    windowMs={rowDeadlineWindowMs(o)}
                    initialComplete={Boolean(o.auditComplete)}
                    onCompleteChange={(complete) => markComplete(o.id, complete)}
                  />
                </div>
              )}

              {ingest ? (
                <span className="relative mt-0.5 shrink-0">
                  <AmxStatusIcon state={ingest.state} label={ingest.label} />
                  <DealerShadowDot ingest={ingest} overlay />
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                {o.adminNote ? (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <AdminOrderNoteDot note={o.adminNote} />
                    <p className="amx-row-title min-w-0 break-words max-md:line-clamp-2">{title}</p>
                  </div>
                ) : (
                  <p className="amx-row-title min-w-0 break-words max-md:line-clamp-2">{title}</p>
                )}
                {/* 03.12 (2. kārta): kartīte kā aplikācijā - produkts + VIN beigas, statuss, laiks · cena. */}
                <p className="amx-row-meta mt-1 flex min-w-0 items-center gap-1.5">
                  {product ? <AmxProductChip kind={adminPhoneProductKind(product)}>{product}</AmxProductChip> : null}
                  <span className={`min-w-0 truncate ${!v.isPack && v.hasVin ? "amx-row-vin" : "amx-row-sub"}`}>
                    {v.isPack ? (
                      v.primaryClient
                    ) : v.hasVin ? (
                      <>
                        <span className="amx-vin-head">{v.vin.slice(0, -6)}</span>
                        <span className="amx-vin-tail">{v.vin.slice(-6)}</span>
                      </>
                    ) : (
                      "Bez VIN"
                    )}
                  </span>
                  {!v.isPack && v.hasVin ? <AdminVinNotSeventeenFlag vin={v.vin} compact /> : null}
                </p>
                {v.reportPurposeLabel ? (
                  <p className="mt-1">
                    <span className={CALM_TAG}>{v.reportPurposeLabel}</span>
                  </p>
                ) : null}
                {ingest || sentLabel ? (
                  <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    {ingest ? (
                      <span className={`amx-tx--${ingest.state} min-w-0 truncate text-[13px] font-medium`} data-admin-ingest={ingest.state}>
                        {ingest.label}
                      </span>
                    ) : null}
                    {sentLabel ? <AmxChip tone={adminPhoneSentTone(sentLabel)}>{sentLabel}</AmxChip> : null}
                  </p>
                ) : null}
                {ctrTodo ? (
                  <div className="mt-1.5">
                    <CtrListTag size={12} />
                  </div>
                ) : null}
                {o.urgentDeadlineIso ? (
                  <div className="mt-1.5">
                    <AdminUrgentBadge deadlineIso={o.urgentDeadlineIso} refunded={o.urgentRefunded} complete={Boolean(o.auditComplete)} />
                  </div>
                ) : null}
                <p className="amx-row-sub mt-1 min-w-0 truncate tabular-nums">
                  {subClient ? (
                    <>
                      <span>{subClient}</span>
                      {o.clientOrders?.length ? <span> {o.clientOrders.length + 1}×</span> : null}
                      {" · "}
                    </>
                  ) : null}
                  {phoneShortDate(o.created, nowMs)}
                  {" · "}
                  {v.isPartnerVin ? PARTNER_VIN_AMOUNT_LABEL_LV : formatMoneyEur(o.amountTotal, o.currency)}
                </p>
                {manualUnpaid ? (
                  <p className="amx-row-sub mt-0.5 truncate text-[12px]" data-manual-unpaid-label>
                    {MANUAL_UNPAID_LABEL_LV}
                  </p>
                ) : null}
              </div>
              <div className="amx-row-side flex shrink-0 flex-col items-end justify-between self-stretch">
                {deadline ? (
                  <AmxChip
                    tone={
                      o.fullyReversed
                        ? "neutral"
                        : adminPhoneDeadlineTone(deadline, rowDeadlineStartUnix(o), nowMs ?? Date.now(), rowDeadlineWindowMs(o))
                    }
                  >
                    {phoneDeadlineText(deadline)}
                  </AmxChip>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className="amx-row-more"
                  aria-label="Kartītes darbības"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardMenuId(o.id);
                  }}
                >
                  <AdminMobileIcon name="vairak" className="h-[18px] w-[18px]" />
                </button>
              </div>
            </li>
          );
        })}
          </ul>
        </section>
        ))}
      </div>
      <AdminMobileSheet
        open={Boolean(cardMenuId)}
        title="Darbības"
        onClose={() => setCardMenuId(null)}
      >
        {(() => {
          const row = displayedOrders.find((x) => x.id === cardMenuId);
          if (!row) return <p className="text-[14px] text-[var(--label-secondary)]">Nav pieejamu darbību.</p>;
          const view = orderRowView(row, clientOverrides[row.id], detailBaseNormalized);
          const pdf = view.pdfHref;
          const phone = (clientOverrides[row.id]?.customerPhone ?? row.customerPhone ?? "").trim();
          const email = (clientOverrides[row.id]?.customerEmail ?? row.customerEmail ?? "").trim();
          const contactBtn =
            "am-press flex h-[50px] flex-1 items-center justify-center gap-2 rounded-[18px] bg-[var(--fill-secondary)] px-4 text-[16px] font-semibold text-[var(--label)]";
          return (
            <div className="space-y-2">
              {phone || email ? (
                <div className="flex gap-2">
                  {phone ? (
                    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={contactBtn} onClick={() => setCardMenuId(null)}>
                      Zvanīt
                    </a>
                  ) : null}
                  {email ? (
                    <a href={`mailto:${email}`} className={contactBtn} onClick={() => setCardMenuId(null)}>
                      E-pasts
                    </a>
                  ) : null}
                </div>
              ) : null}
              {pdf ? (
                <a
                  href={pdf}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="am-press flex h-[50px] items-center gap-3 rounded-[18px] bg-[var(--fill-secondary)] px-4 text-[16px] text-[var(--label)]"
                  onClick={() => setCardMenuId(null)}
                >
                  <AdminMobileIcon name="pdf" className="h-5 w-5" />
                  Atvērt PDF
                </a>
              ) : null}
              <div className="flex flex-wrap gap-1.5 px-1">
                {view.isPartnerVin ? <span className={CALM_TAG}>{PARTNER_VIN_AMOUNT_LABEL_LV}</span> : <PaymentStatusException status={row.paymentStatus} />}
                <PaymentAdjustmentTag row={row} />
                {row.isDemo ? <span className={CALM_TAG}>Paraugs</span> : null}
                {view.isPack ? <span className={CALM_TAG}>Paka</span> : view.partnerHighlight ? <span className={CALM_TAG}>Partneris{view.partnerCompanyName ? ` · ${view.partnerCompanyName}` : ""}</span> : row.isManual ? <span className={CALM_TAG}>Manuāls</span> : null}
                {view.partnerPurposeLabel ? <span className={CALM_TAG}>{view.partnerPurposeLabel}</span> : null}
                {view.reportPurposeLabel ? <span className={CALM_TAG}>{view.reportPurposeLabel}</span> : null}
                {view.paidServiceLabel ? <span className={CALM_TAG}>{view.paidServiceLabel}</span> : null}
                {view.reportLangLabel ? <span className={CALM_TAG}>{view.reportLangLabel}</span> : null}
                {view.miniHighlight ? <span className={CALM_TAG}>MINI</span> : null}
                <DealerJobAlertTag label={row.dealerJobAlert} />
                <ArchiveStatusTag status={row.archiveStatus} />
                {row.repeatVin ? <span className={CALM_TAG}>Atkārtots VIN</span> : null}
                {row.upsellBadge ? <span className={CALM_TAG}>{row.upsellBadge}</span> : null}
                {row.urgentDeadlineIso ? (
                  <AdminUrgentBadge deadlineIso={row.urgentDeadlineIso} refunded={row.urgentRefunded} complete={Boolean(row.auditComplete)} />
                ) : null}
              </div>
              {view.isPack ? null : (
                <div
                  className="rounded-[18px] bg-[var(--fill-secondary)] px-3 py-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="mb-1 text-[13px] text-[var(--label-secondary)]">Termiņš un rezultāts</p>
                  <AdminAuditDeadlineCell
                    sessionId={row.id}
                    createdUnixSec={rowDeadlineStartUnix(row)}
                    windowMs={rowDeadlineWindowMs(row)}
                    initialComplete={Boolean(row.auditComplete)}
                    onCompleteChange={(complete) => markComplete(row.id, complete)}
                  />
                </div>
              )}
            </div>
          );
        })()}
      </AdminMobileSheet>
      {undo ? (
        <div
          role="status"
          className="fixed inset-x-4 z-50 flex items-center gap-3 rounded-[16px] bg-[#1d1d1f] px-4 py-3 text-white shadow-lg"
          style={{ bottom: "calc(var(--admin-tabbar-h, 0px) + 12px + env(safe-area-inset-bottom))" }}
        >
          <span className="min-w-0 flex-1 truncate text-[14px]">{undo.label}</span>
          <button type="button" className="shrink-0 text-[14px] font-semibold text-[#64d2ff]" onClick={() => void undoSwipe()}>
            Atsaukt
          </button>
        </div>
      ) : null}
      </div>

      <div className="mt-3 hidden overflow-hidden rounded-xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)] md:block">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead>
            <tr className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]">
              <th className={`${hug} py-2.5 pl-4 pr-4`} title="Audits 48 h, dīlera dati 24 h">Termiņš (48 / 24 h)</th>
              <th className="py-2.5 pr-4">Marka, modelis, VIN</th>
              <th className={`${hug} py-2.5 pr-2 text-right`}>Summa</th>
              <th className="py-2.5 pr-4">Klients</th>
              <th className={`${hug} py-2.5 pr-4`}>Datums</th>
            </tr>
          </thead>
          {dayGroups.map((g) => (
          <tbody key={g.key}>
            <tr className="border-t border-[#ededed] bg-[#fafafa]">
              <td colSpan={5} className="px-4 py-1.5 text-[12px] font-semibold text-[#3a3a3c]">
                {g.isActive ? "Aktīvie" : nowMs != null ? adminOrderDayLabel(g.key, nowMs) : g.key}
                <span className="ml-2 font-normal text-[#aeaeb2]">
                  {g.list.length} pasūt. · {formatMoneyEur(g.sum, "eur")}
                </span>
              </td>
            </tr>
            {g.list.map((o) => {
              const {
                orderHref,
                vin,
                hasVin,
                primaryClient,
                dealerHighlight,
                miniHighlight,
                partnerHighlight,
                partnerCompanyName,
                partnerPurposeLabel,
                reportPurposeLabel,
                paidServiceLabel,
                reportLangLabel,
                isPack,
                packLabel,
                isPartnerVin,
              } = orderRowView(o, clientOverrides[o.id], detailBaseNormalized);
              const openOrderFromRow = (e: MouseEvent) => {
                if (isPack) return;
                if (!shouldOpenAdminOrderFromRowClick(e.target)) return;
                if (e.metaKey || e.ctrlKey || e.button === 1) {
                  window.open(orderHref, "_blank", "noopener,noreferrer");
                  return;
                }
                router.push(orderHref);
              };
              const mm = isPack ? packLabel : o.makeModel?.trim() || "";
              const manualUnpaid = isManualUnpaidAdminOrder(o);
              const ctrTodo = isPack ? null : o.ctrTodo ?? null;
              // 02.12 (2): «Rez.» vairs nav atsevišķa kolonna - tā pati poga rindā blakus VIN kopēšanai.
              const resultControl = isPack ? null : (
                <AdminAuditResultColorControl
                  sessionId={o.id}
                  initialColor={o.auditResultColor ?? null}
                  compact
                  onColorChange={(c) => markColor(o.id, c)}
                />
              );
              return (
                <tr
                  key={o.id}
                  data-manual-unpaid={manualUnpaid ? "" : undefined}
                  data-ctr-todo={ctrTodo ? "" : undefined}
                 
                  className={`h-[46px] whitespace-nowrap border-t border-[#f0f0f2] transition-[background-color,opacity] ${
                    manualUnpaid ? "opacity-[0.55] hover:opacity-100 focus-within:opacity-100 " : ""
                  }${
                    isPack
                      ? "bg-[#faf9fc]"
                      : o.isDemo || partnerHighlight || dealerHighlight
                        ? "cursor-pointer bg-[#f8fafc] hover:bg-[#f2f4f7]"
                        : miniHighlight
                          ? "cursor-pointer bg-[#fffbea] hover:bg-[#fdf5d8]"
                          : "cursor-pointer hover:bg-[#f7f7f8]"
                  }`}
                  onClick={isPack ? undefined : openOrderFromRow}
                  onAuxClick={
                    isPack
                      ? undefined
                      : (e) => {
                          if (e.button !== 1) return;
                          openOrderFromRow(e);
                        }
                  }
                >
                  <td className={`${hug} py-1 pl-4 pr-4${ctrTodo ? " relative" : ""}`}>

                    {isPack ? (
                      <span className="text-[#c7c7cc]">-</span>
                    ) : o.fullyReversed ? (
                      <span className="text-[12.5px] text-[#aeaeb2]" title="Pilnībā atmaksāts vai zaudēts strīds - termiņš neskaitās">
                        {o.paymentAdjustmentLabel || "Atmaksāts"}
                      </span>
                    ) : (
                      <AdminAuditDeadlineCell
                        sessionId={o.id}
                        createdUnixSec={rowDeadlineStartUnix(o)}
                        windowMs={rowDeadlineWindowMs(o)}
                        initialComplete={Boolean(o.auditComplete)}
                        onCompleteChange={(complete) => markComplete(o.id, complete)}
                      />
                    )}
                  </td>
                  <td className="max-w-[320px] py-1 pr-4">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`truncate text-[14px] leading-tight ${mm ? "font-bold text-[#1d1d1f]" : "text-[#aeaeb2]"}`}
                        title={mm || undefined}
                      >
                        {mm || "-"}
                      </span>
                      {miniHighlight ? <span className={MINI_PILL}>MINI</span> : null}
                    </span>
                    {hasVin ? (
                      <span className="mt-0.5 flex items-center gap-1.5" data-admin-order-vin>
                        <span className="font-mono text-[12px] leading-tight tracking-wide text-[#3a3a3c]" title={vin}>
                          {vin}
                        </span>
                        <AdminVinNotSeventeenFlag vin={vin} compact />
                        <AdminVinCopyButton value={vin} />
                        {resultControl}
                      </span>
                    ) : isPack ? null : (
                      <span className="mt-0.5 flex items-center gap-1.5">
                        <span className="text-[12px] leading-tight text-[#c7c7cc]">Bez VIN</span>
                        {resultControl}
                      </span>
                    )}
                  </td>
                  <td className={`${hug} py-1 pr-2 text-right text-[14px] font-semibold tabular-nums text-[#1d1d1f]`} data-admin-order-amount>
                    {(() => {
                      const sub =
                        manualUnpaid || (!isPartnerVin && o.paymentStatus.toLowerCase() !== "paid") || o.paymentAdjustmentLabel ? (
                          <>
                            {manualUnpaid ? (
                              <span className="!text-[#8e8e93]" data-manual-unpaid-label>{MANUAL_UNPAID_LABEL_LV}</span>
                            ) : !isPartnerVin && o.paymentStatus.toLowerCase() !== "paid" ? (
                              <PaymentStatusCalm status={o.paymentStatus} />
                            ) : null}
                            <PaymentAdjustmentTag row={o} />
                          </>
                        ) : null;
                      if (isPartnerVin) {
                        return (
                          <span className="inline-flex items-center justify-end">
                            <AmountStack
                              main={<span className="text-[13px] !text-[#6e6e73]">{PARTNER_VIN_AMOUNT_LABEL_LV}</span>}
                              sub={
                                <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                                  <AdminPartnerArchivePdfButton sessionId={o.id} variant="link" />
                                </span>
                              }
                            />
                            {reserveAmountIcons ? (
                              <span className="ml-1 inline-flex">
                                <AmountIconSlot />
                                <AmountIconSlot />
                              </span>
                            ) : null}
                          </span>
                        );
                      }
                      if (o.isManual) {
                        return (
                          <ManualOrderAmountCell
                            id={o.id}
                            amountTotal={o.amountTotal}
                            currency={o.currency}
                            sub={sub}
                            trailing={!isPack ? <ManualOrderDeleteButton id={o.id} /> : undefined}
                          />
                        );
                      }
                      return (
                        <span className="inline-flex items-center justify-end">
                          <AmountStack main={formatMoneyEur(o.amountTotal, o.currency)} sub={sub} />
                          {reserveAmountIcons ? (
                            <span className="ml-1 inline-flex">
                              <AmountIconSlot />
                              <AmountIconSlot />
                            </span>
                          ) : null}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="max-w-[420px] py-1 pr-4">
                    {/* QA 03.12: žetoni pāriet nākamajā rindā - vārds netiek saīsināts līdz «R..», tabula 1280 px neiziet ārpus rāmja. */}
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                      {isPack ? (
                        <span className="truncate text-[13.5px] text-[#1d1d1f]">{primaryClient}</span>
                      ) : (
                        <Link href={orderHref} className="admin-nav-link truncate text-[13.5px] text-[#1d1d1f] hover:underline" aria-label={`Atvērt pasūtījumu: ${primaryClient}`}>
                          {primaryClient}
                        </Link>
                      )}
                      <AdminOrderNoteDot note={o.adminNote} />
                      {ctrTodo ? <CtrListTag /> : null}
                      <SourceIcon source={o.heardAbout} />
                      {o.clientOrders?.length ? <AdminClientOrdersChip items={o.clientOrders.map((c) => ({ ...c, href: `${detailBaseNormalized}/${encodeURIComponent(c.id)}` }))} /> : null}
                      {o.repeatVin ? (
                        <span className={CALM_TAG} title={`Atkārtots VIN: šis VIN jau ir ${o.repeatVin} citā(-os) darbā(-os) - pirms pirkšanas pārbaudi, ko var izmantot atkārtoti`}>
                          ↻ Atkārtots VIN
                        </span>
                      ) : null}
                      <DealerJobAlertTag label={o.dealerJobAlert} />
                      <ArchiveStatusTag status={o.archiveStatus} />
                      <DealerShadowDot ingest={o.ingest} />
                      {o.isDemo ? <span className={CALM_TAG}>Paraugs</span> : null}
                      {isPack ? (
                        <span className={CALM_TAG}>Paka</span>
                      ) : partnerHighlight ? (
                        <span className={CALM_TAG}>Partneris{partnerCompanyName ? ` · ${partnerCompanyName}` : ""}</span>
                      ) : o.isManual ? (
                        <span className={CALM_TAG}>Manuāls</span>
                      ) : null}
                      {partnerPurposeLabel ? <span className={CALM_TAG}>{partnerPurposeLabel}</span> : null}
                      {reportPurposeLabel ? <span className={CALM_TAG}>{reportPurposeLabel}</span> : null}
                      {paidServiceLabel ? <span className={CALM_TAG}>{paidServiceLabel}</span> : null}
                      {reportLangLabel ? <span className={CALM_TAG}>{reportLangLabel}</span> : null}
                      {o.upsellBadge ? <span className={CALM_TAG}>{o.upsellBadge}</span> : null}
                      {o.urgentDeadlineIso ? (
                        <AdminUrgentBadge deadlineIso={o.urgentDeadlineIso} refunded={o.urgentRefunded} complete={Boolean(o.auditComplete)} />
                      ) : null}
                    </span>
                  </td>
                  <td className={`${hug} py-1 pr-4 text-[13px] tabular-nums text-[#3a3a3c]`}>
                    {o.isManual && !isPartnerVin ? <ManualOrderDateCell id={o.id} created={o.created} /> : RIGA_DATETIME.format(new Date(o.created * 1000))}
                  </td>
                </tr>
              );
            })}
          </tbody>
          ))}
        </table>
        </div>
      </div>
    </>
  );
}
