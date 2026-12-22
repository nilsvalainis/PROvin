"use client";

import { ChevronLeft, FileText } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminChangeHistoryButton } from "@/components/admin/AdminChangeHistoryButton";
import { AdminVinCopyButton } from "@/components/admin/AdminVinClipboardAndLinks";
import { AdminPushToggle } from "@/components/admin/AdminPushToggle";
import { IrissWaybillCalendar } from "@/components/admin/IrissWaybillCalendar";
import { WaybillIosDesk } from "@/components/admin/waybill-ios/WaybillIosDesk";
import { WaybillIosPdfSheet } from "@/components/admin/waybill-ios/WaybillIosPdfSheet";
import { IrissWaybillRequestArchive } from "@/components/admin/IrissWaybillMobileForm";
import { IrissVpnControl } from "@/components/admin/IrissVpnControl";
import { IrissWaybillSarunaOverlay } from "@/components/admin/IrissWaybillSarunaOverlay";
import { AdminMobileSheet } from "@/components/admin/mobile/AdminMobileChrome";
import { waybillHistoryForVin } from "@/lib/iriss-waybill-calendar";
import { formatIrissWaybillChip } from "@/lib/admin-mobile-ds";
import { AdminMobileTopBar } from "@/components/admin/mobile/AdminMobileChrome";
import { sortWaybillsNewestFirst, waybillLifecycleLabel } from "@/lib/iriss-pavadzimes-lifecycle";
import { formatWaybillDateTime } from "@/lib/iriss-pavadzimes-parse";
import type { IrissPavadzimeListRow, IrissPavadzimeValidityTone } from "@/lib/iriss-pavadzimes-types";
import type { WaybillVehicleChip } from "@/lib/iriss-waybill-vehicles";
import { useWaybillPageOpenAtTop } from "@/components/admin/useWaybillPageOpenAtTop";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { waybillDeleteConfirmText } from "@/lib/iriss-pavadzimes-delete";
import {
  buildWaybillSarunaFeed,
  countSarunaUnread,
  prepareSarunaFeed,
  readSarunaSeenAt,
  sarunaSeenStorage,
  type SarunaFeedItem,
  writeSarunaSeenAt,
} from "@/lib/iriss-waybill-saruna";

type PageData = {
  rows: IrissPavadzimeListRow[];
  pendingParse: number;
  dropboxConfigured: boolean;
  dropboxError: string | null;
};

const hug = "w-[1%] whitespace-nowrap";

function validityClass(tone: IrissPavadzimeValidityTone): string {
  if (tone === "expired") return "font-semibold text-[var(--iriss-bad)]";
  if (tone === "today") return "font-semibold text-[var(--iriss-warn)]";
  return "text-[var(--iriss-ink-2)]";
}

type WaybillView = "all" | "current" | "archive" | "calendar";

const VIEW_LABEL: Record<WaybillView, string> = { all: "Visas", current: "Aktīvās", archive: "Arhīvs", calendar: "Kalendārs" };

function isActiveNow(row: IrissPavadzimeListRow): boolean {
  if (row.archived || row.lifecycle === "interrupted") return false;
  return row.validityTone === "ok" || row.validityTone === "today";
}

function inView(row: IrissPavadzimeListRow, view: WaybillView): boolean {
  if (view === "calendar") return true;
  if (view === "current") return isActiveNow(row);
  if (view === "archive") return !isActiveNow(row);
  return true;
}

function WaybillStatusChip({ row }: { row: IrissPavadzimeListRow }) {
  const label = waybillLifecycleLabel(row.lifecycle);
  const chips: { text: string; cls: string; title?: string }[] = [];
  if (row.lifecycle === "interrupted") {
    chips.push({
      text: label,
      cls: "bg-[#FEF3C7] text-[var(--iriss-warn)]",
      title: row.supersededBy ? `Aizstāta ar ${row.supersededBy}` : undefined,
    });
  }
  if (row.manual) chips.push({ text: "Ievadīta ar roku", cls: "bg-[var(--iriss-surface-2)] text-[var(--iriss-ink-2)]", title: "PDF nav pievienots" });
  if (row.archived) chips.push({ text: "Arhīvs", cls: "bg-[var(--iriss-surface-2)] text-[var(--iriss-ink-2)]" });
  if (chips.length === 0) return null;
  return (
    <>
      {chips.map((c) => (
        <span
          key={c.text}
          title={c.title}
          className={`ml-1.5 inline-flex rounded-full px-1.5 py-[1px] align-middle font-sans text-[10.5px] font-semibold tracking-normal ${c.cls}`}
        >
          {c.text}
          {c.text === "Pārtraukta" && row.supersededBy ? ` → ${row.supersededBy}` : ""}
        </span>
      ))}
    </>
  );
}

function dash(v: string): string {
  return v.trim() || "-";
}

function waybillRowKey(row: Pick<IrissPavadzimeListRow, "id" | "number">): string {
  const id = row.id.trim();
  if (id) return id;
  const nr = row.number.trim().toUpperCase();
  return nr ? `csdd-${nr}` : "csdd-unknown";
}

function hasIndexedWaybill(row: Pick<IrissPavadzimeListRow, "id">): boolean {
  return Boolean(row.id.trim());
}

function PavadzimeSearchFocus({
  rows,
  onExtend,
}: {
  rows: IrissPavadzimeListRow[];
  onExtend: (row: IrissPavadzimeListRow) => void;
}) {
  const sp = useSearchParams();
  const appliedExtend = useRef("");
  useEffect(() => {
    const id = sp.get("wb")?.trim() ?? "";
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(id)) return;
    const nodes = document.querySelectorAll<HTMLElement>(`[data-pavadzime="${id}"]`);
    const visible = [...nodes].find((n) => n.getClientRects().length > 0);
    visible?.scrollIntoView({ block: "center" });
  }, [sp, rows.length]);
  useEffect(() => {
    const id = sp.get("extend")?.trim() ?? "";
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(id) || appliedExtend.current === id) return;
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    appliedExtend.current = id;
    onExtend(row);
  }, [sp, rows, onExtend]);
  return null;
}

/**
 * «Dzēst» (tikai administrators): dzēš TIKAI šo ierakstu sarakstā un tā PDF kopiju. CSDD un Dropbox netiek aiztikti.
 * Nosūta TIKAI poga «Jā, dzēst»; fons, Escape un «Nē» - nekas nenotiek.
 */
export function WaybillDeleteDialog({
  text,
  busy,
  error,
  onYes,
  onNo,
}: {
  text: string;
  busy: boolean;
  error: string | null;
  onYes: () => void;
  onNo: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onNo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNo]);
  const backdropClose = useModalBackdropClose(onNo);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0f172a66] p-4" {...backdropClose}>
      <div
        className="w-full max-w-[360px] rounded-2xl border border-[var(--iriss-line)] bg-white p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-delete-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="wb-delete-title" className="m-0 text-[15px] font-semibold text-[var(--iriss-ink)] [overflow-wrap:anywhere]">
          {text}
        </h3>
        <p className="mt-2 text-[13px] leading-snug text-[#5e636e]">Ieraksts un tā PDF pazudīs no saraksta. CSDD netiek mainīts.</p>
        {error ? (
          <p className="mt-2 text-[12.5px] text-[var(--iriss-bad)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-3.5 flex flex-col gap-2">
          <button
            type="button"
            className="min-h-11 rounded-[10px] bg-[var(--iriss-graphite)] text-[12.5px] font-semibold text-white disabled:opacity-60"
            style={{ color: "white" }}
            onClick={onYes}
            disabled={busy}
          >
            Jā, dzēst
          </button>
          <button
            type="button"
            className="min-h-11 rounded-[10px] border border-[var(--iriss-line)] bg-white text-[12.5px] font-semibold text-[var(--iriss-ink)]"
            onClick={onNo}
          >
            Nē
          </button>
        </div>
      </div>
    </div>
  );
}

export function IrissPavadzimesListClient({
  initial,
  isAdmin = false,
}: {
  initial: PageData;
  /** VPN / servera vadība un paziņojumi - tikai administratoram (darbiniekam API atbild 403). */
  isAdmin?: boolean;
}) {
  const [data, setData] = useState(initial);
  useWaybillPageOpenAtTop();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [view, setView] = useState<WaybillView>("current");
  const [extendVehicle, setExtendVehicle] = useState<WaybillVehicleChip | null>(null);
  const [draft, setDraft] = useState<{ nonce: number; brandModel: string; vin: string; plate: string } | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ href: string; title: string; fileName?: string } | null>(null);
  const [historyVin, setHistoryVin] = useState<string | null>(null);
  const [sarunaOpen, setSarunaOpen] = useState(false);
  const [sarunaSeenAt, setSarunaSeenAt] = useState<string | null>(null);
  const [sarunaNotes, setSarunaNotes] = useState<SarunaFeedItem[]>([]);
  const refreshRef = useRef<() => Promise<unknown>>(async () => undefined);
  const [askDelete, setAskDelete] = useState<IrissPavadzimeListRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const closeDelete = useCallback(() => {
    setAskDelete(null);
    setDeleteError(null);
  }, []);
  const confirmDelete = async () => {
    const row = askDelete;
    if (!row || !hasIndexedWaybill(row) || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/admin/iriss-pavadzimes/${encodeURIComponent(row.id)}`, { method: "DELETE", credentials: "include" });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setDeleteError(json?.error || "Neizdevās dzēst.");
        return;
      }
      // Tikai šī rinda; pārējās paliek.
      setData((prev) => ({ ...prev, rows: prev.rows.filter((r) => r.id !== row.id) }));
      setAskDelete(null);
    } catch {
      setDeleteError("Neizdevās dzēst.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const chipFromRow = (row: IrissPavadzimeListRow): WaybillVehicleChip => ({
    chip: row.brandModel.split(/\s+/).slice(0, 2).join(" ") || row.number,
    brandModel: row.brandModel,
    vin: row.vin,
    plate: row.plate,
    orderId: row.order?.id ?? "",
  });

  /** Atkārtot ar vienu pieskārienu: Aivara pieprasījums aizpildīts ar to pašu numuru, auto un VIN. */
  const repeatWaybill = (row: IrissPavadzimeListRow) => {
    setExtendVehicle(chipFromRow(row));
    setView("current");
  };
  const openPdf = (row: IrissPavadzimeListRow) => {
    if (!hasIndexedWaybill(row) || row.manual) return;
    setPdfPreview({ href: `/api/admin/iriss-pavadzimes/${encodeURIComponent(row.id)}/pdf`, title: `${row.number || "Pavadzīme"} · ${row.brandModel}`.trim(), fileName: `${row.number || "pavadzime"}.pdf` });
  };
  const onDraftConsumed = useCallback(() => setDraft(null), []);
  // «Atkārtot» un ?extend=: melnraksts nonāk pie jaunās pavadzīmes formas.
  useEffect(() => {
    if (!extendVehicle) return;
    setDraft({ nonce: Date.now(), brandModel: extendVehicle.brandModel, vin: extendVehicle.vin, plate: extendVehicle.plate });
    setExtendVehicle(null);
  }, [extendVehicle]);

  useEffect(() => {
    setData(initial);
  }, [initial]);

  useEffect(() => {
    setSarunaSeenAt(readSarunaSeenAt(sarunaSeenStorage()));
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const applyWaybillRestore = useCallback((id: string, record: Record<string, unknown> | undefined) => {
    if (!record) return;
    setData((prev) => ({
      ...prev,
      rows: prev.rows.map((row) =>
        row.id === id
          ? {
              ...row,
              number: typeof record.number === "string" ? record.number : row.number,
              brandModel: typeof record.brandModel === "string" ? record.brandModel : row.brandModel,
              vin: typeof record.vin === "string" ? record.vin : row.vin,
              plate: typeof record.plate === "string" ? record.plate : row.plate,
              issuedAt: typeof record.issuedAt === "string" ? record.issuedAt : row.issuedAt,
              validUntil: typeof record.validUntil === "string" ? record.validUntil : row.validUntil,
              fileName: typeof record.fileName === "string" ? record.fileName : row.fileName,
            }
          : row,
      ),
    }));
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/admin/iriss-pavadzimes", { credentials: "include", cache: "no-store" });
    const json = (await res.json().catch(() => null)) as (PageData & { error?: unknown }) | null;
    if (!res.ok || !json || !Array.isArray(json.rows)) {
      throw new Error(typeof json?.error === "string" ? json.error : "Neizdevās ielādēt");
    }
    setData(json);
    return json;
  }, []);
  refreshRef.current = refresh;

  // Lapa atveras no keša; Dropbox sinhronizācija (jaunie PDF) - uzreiz pēc atvēršanas fonā.
  useEffect(() => {
    void refresh().catch(() => undefined);
  }, [refresh]);

  useEffect(() => {
    if (data.pendingParse <= 0) return;
    const t = window.setTimeout(() => {
      void refresh().catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(t);
  }, [data.pendingParse, refresh]);

  const now = new Date(nowMs);
  // Visos skatos jaunākās augšā (Nils 23.10: saraksts nedrīkst atvērties ar vecāko).
  const rows = sortWaybillsNewestFirst(data.rows.filter((row) => inView(row, view)));
  const viewCount = (v: WaybillView) => data.rows.filter((row) => inView(row, v)).length;
  const sarunaFeed = useMemo(
    () => prepareSarunaFeed([...buildWaybillSarunaFeed(data.rows, nowMs), ...sarunaNotes], nowMs),
    [data.rows, nowMs, sarunaNotes],
  );
  const sarunaUnread = sarunaOpen ? 0 : countSarunaUnread(sarunaFeed, sarunaSeenAt, nowMs);
  const openSaruna = () => {
    setSarunaOpen(true);
    const iso = new Date(nowMs).toISOString();
    setSarunaSeenAt(iso);
    writeSarunaSeenAt(iso, sarunaSeenStorage());
  };
  const backRow = (
    <div className="px-4 md:px-0">
      <button
        type="button"
        onClick={() => setView("current")}
        className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-[15px] font-semibold text-[var(--acc,#3d5bd9)]"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Pavadzīmes
      </button>
      <p className="pb-1 text-[20px] font-bold text-[var(--ink,#0b0c10)]">{VIEW_LABEL[view]}</p>
    </div>
  );

  return (
    <div className="md:mx-auto md:max-w-[1200px]">
      <div className="md:hidden">
        <AdminMobileTopBar title="Pavadzīmes" />
      </div>
      <Suspense fallback={null}>
        <PavadzimeSearchFocus rows={data.rows} onExtend={(row) => setExtendVehicle(chipFromRow(row))} />
      </Suspense>
      {data.dropboxError ? <p className="mt-1 text-right text-[11px] text-red-600 max-md:px-4">{data.dropboxError}</p> : null}

      {/* Aktīvās: iOS izkārtojums (gredzeni, Jārīkojas, jauna pavadzīme). Paliek uzstādīts arī Kalendārā un Arhīvā, lai nav atkārtotas ielādes. */}
      <div hidden={view !== "current"}>
        <WaybillIosDesk
          rows={data.rows}
          isAdmin={isAdmin}
          draft={draft}
          onDraftConsumed={onDraftConsumed}
          archiveCount={viewCount("archive")}
          syncing={data.pendingParse > 0}
          sarunaUnread={sarunaUnread}
          onSaruna={openSaruna}
          onCalendar={() => setView("calendar")}
          onArchive={() => setView("archive")}
          onOpenPdf={(href, title, fileName) => setPdfPreview({ href, title, fileName })}
          onRowsChanged={() => void refreshRef.current().catch(() => undefined)}
          pdfOpen={Boolean(pdfPreview)}
          extra={
            isAdmin ? (
              <div className="mt-2 grid gap-4">
                <AdminPushToggle hint="Paziņojums telefonā, kad pavadzīme izdota vai neizdevās." />
                <IrissVpnControl variant="card" />
              </div>
            ) : null
          }
        />
      </div>

      {view !== "current" ? (
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-3">
          {backRow}
          <div className="min-w-0">
      {view === "calendar" ? (
        <IrissWaybillCalendar rows={data.rows} nowMs={nowMs} onOpen={openPdf} />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--iriss-line)] bg-white px-6 py-12 text-center shadow-sm">
          <p className="font-medium text-black">Nav pavadzīmju</p>
        </div>
      ) : (
        <>
          <ul className="mt-0 space-y-2 px-4 md:hidden">
            {rows.map((row) => {
              const orderHref = row.order ? `/admin/iriss/pasutijumi/${encodeURIComponent(row.order.id)}` : null;
              return (
                <li key={waybillRowKey(row)} data-pavadzime={waybillRowKey(row)} className="rounded-xl border border-[var(--iriss-line)] bg-white p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={`truncate text-[14px] font-semibold ${row.brandModel.trim() || row.number.trim() ? "text-[var(--color-apple-text)]" : "text-[var(--iriss-ink-3)]"}`}>
                        {formatIrissWaybillChip({
                          code: row.number,
                          makeModel: row.brandModel,
                          label: dash(row.number),
                        })}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--color-provin-muted)]">
                        {row.plate.trim() ? `Tranzīta nr. ${row.plate}` : dash(row.plate)}
                        <WaybillStatusChip row={row} />
                      </p>
                    </div>
                    <span className={`shrink-0 text-[12px] tabular-nums ${validityClass(row.archived || row.lifecycle === "interrupted" ? "ok" : row.validityTone)}`}>
                      {formatWaybillDateTime(row.validUntil, now) || "-"}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[12px] tracking-wide text-[var(--iriss-ink-2)]">{dash(row.vin)}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] tabular-nums text-[var(--color-provin-muted)]">
                      {formatWaybillDateTime(row.issuedAt, now) || "-"}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {row.manual ? null : (
                      <button
                        type="button"
                        onClick={() => openPdf(row)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--iriss-line)] text-[var(--iriss-ink-3)]"
                        aria-label="Atvērt PDF"
                      >
                        <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                      </button>
                      )}
                      <button
                        type="button"
                        onClick={() => repeatWaybill(row)}
                        className="inline-flex h-11 items-center rounded-full bg-[var(--iriss-ink)] px-3.5 text-[12.5px] font-semibold text-white"
                      >
                        Atkārtot
                      </button>
                      {hasIndexedWaybill(row) ? (
                        <AdminChangeHistoryButton
                          kind="iriss-waybill"
                          recordId={row.id}
                          endpoint="/api/admin/change-history"
                          onRestored={(body) => applyWaybillRestore(row.id, body.record)}
                        />
                      ) : null}
                      {isAdmin && hasIndexedWaybill(row) ? (
                        <button
                          type="button"
                          onClick={() => setAskDelete(row)}
                          className="inline-flex h-11 items-center rounded-full border border-[var(--iriss-line)] px-3.5 text-[12.5px] font-semibold text-[var(--iriss-bad)]"
                        >
                          Dzēst
                        </button>
                      ) : null}
                      {orderHref ? (
                        <Link href={orderHref} className="inline-flex rounded-full bg-[var(--iriss-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--iriss-ink-2)]">
                          Pasūtījums
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 hidden overflow-hidden rounded-xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-left text-sm">
                <thead>
                  <tr className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--iriss-ink-2)]">
                    <th className={`${hug} py-2.5 pl-4 pr-4`}>Nr.</th>
                    <th className="py-2.5 pr-4">Auto</th>
                    <th className={`${hug} py-2.5 pr-4`}>VIN</th>
                    <th className={`${hug} py-2.5 pr-4`}>Reg./tranzīts</th>
                    <th className={`${hug} py-2.5 pr-4`}>Derīga līdz</th>
                    <th className={`${hug} py-2.5 pr-4`}>Izdošana</th>
                    <th className={`${hug} py-2.5 pr-4`}>PDF</th>
                    <th className={`${hug} py-2.5 pr-4`}>Pasūtījums</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const orderHref = row.order ? `/admin/iriss/pasutijumi/${encodeURIComponent(row.order.id)}` : null;
                    const vin = row.vin.trim();
                    const indexed = hasIndexedWaybill(row);
                    return (
                      <tr key={waybillRowKey(row)} data-pavadzime={waybillRowKey(row)} className="h-[46px] whitespace-nowrap border-t border-[var(--iriss-line)] transition-colors hover:bg-[var(--iriss-surface-2)]">
                        <td className={`${hug} py-1 pl-4 pr-4 font-mono text-[12px] tracking-wide text-[var(--iriss-ink-2)]`}>
                          {dash(row.number)}
                          <WaybillStatusChip row={row} />
                        </td>
                        <td className="max-w-[300px] py-1 pr-4">
                          <span
                            className={`truncate text-[14px] ${row.brandModel.trim() ? "font-bold text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-3)]"}`}
                            title={row.brandModel.trim() || undefined}
                          >
                            {dash(row.brandModel)}
                          </span>
                        </td>
                        <td className={`${hug} py-1 pr-4`}>
                          {vin ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="font-mono text-[12px] tracking-wide text-[var(--iriss-ink-2)]" title={vin}>
                                {vin}
                              </span>
                              <AdminVinCopyButton value={vin} />
                            </span>
                          ) : (
                            <span className="text-[var(--iriss-ink-3)]">-</span>
                          )}
                        </td>
                        <td className={`${hug} py-1 pr-4 text-[13.5px] text-[var(--iriss-ink)]`}>{dash(row.plate)}</td>
                        <td className={`${hug} py-1 pr-4 text-[13px] tabular-nums ${validityClass(row.archived || row.lifecycle === "interrupted" ? "ok" : row.validityTone)}`}>
                          {formatWaybillDateTime(row.validUntil, now) || "-"}
                        </td>
                        <td className={`${hug} py-1 pr-4 text-[13px] tabular-nums text-[var(--iriss-ink-2)]`}>
                          {formatWaybillDateTime(row.issuedAt, now) || "-"}
                        </td>
                        <td className={`${hug} py-1 pr-4`}>
                          <div className="flex items-center gap-2">
                            {row.manual ? null : (
                            <button type="button" onClick={() => openPdf(row)} className="text-[13.5px] text-[var(--iriss-ink)] hover:underline">
                              Atvērt PDF
                            </button>
                            )}
                            <button type="button" onClick={() => repeatWaybill(row)} className="text-[13.5px] font-semibold text-[var(--iriss-info)] hover:underline">
                              Atkārtot
                            </button>
                            {indexed && row.vin ? (
                              <button type="button" onClick={() => setHistoryVin(row.vin)} className="text-[13.5px] text-[var(--iriss-ink-2)] hover:underline">
                                Vēsture
                              </button>
                            ) : null}
                            {indexed ? (
                              <AdminChangeHistoryButton
                                kind="iriss-waybill"
                                recordId={row.id}
                                endpoint="/api/admin/change-history"
                                onRestored={(body) => applyWaybillRestore(row.id, body.record)}
                              />
                            ) : null}
                            {isAdmin && indexed ? (
                              <button type="button" onClick={() => setAskDelete(row)} className="text-[13.5px] text-[var(--iriss-bad)] hover:underline">
                                Dzēst
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className={`${hug} py-1 pr-4`}>
                          {orderHref ? (
                            <Link href={orderHref} className="admin-nav-link truncate text-[13.5px] text-[var(--iriss-ink)] hover:underline">
                              {row.order?.label || "Pasūtījums"}
                            </Link>
                          ) : (
                            <span className="text-[var(--iriss-ink-3)]">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {view === "archive" ? (
        <div className="max-md:px-4">
          <IrissWaybillRequestArchive />
        </div>
      ) : null}
          </div>
        </div>
      ) : null}

        {askDelete && isAdmin ? (
          <WaybillDeleteDialog
            text={waybillDeleteConfirmText(askDelete)}
            busy={deleteBusy}
            error={deleteError}
            onYes={() => void confirmDelete()}
            onNo={closeDelete}
          />
        ) : null}
        <WaybillIosPdfSheet href={pdfPreview?.href ?? null} title={pdfPreview?.title ?? ""} fileName={pdfPreview?.fileName} onClose={() => setPdfPreview(null)} />
        <IrissWaybillSarunaOverlay
          open={sarunaOpen}
          onClose={() => setSarunaOpen(false)}
          title="Saruna"
          subtitle="Pavadzīmju vēsture"
          items={sarunaFeed}
          onSend={(text) => {
            setSarunaNotes((prev) => [
              ...prev,
              {
                kind: "message",
                id: `note-${prev.length + 1}`,
                from: "Tu",
                mine: true,
                text,
                at: new Date(nowMs).toISOString(),
                attachments: [],
              },
            ]);
          }}
        />
        <AdminMobileSheet open={Boolean(historyVin)} title="Pavadzīmes šim auto" subtitle={historyVin ?? ""} onClose={() => setHistoryVin(null)}>
          <ul className="flex flex-col gap-2">
            {(historyVin ? waybillHistoryForVin(data.rows, historyVin) : []).map((h) => (
              <li key={h.id} className="flex items-center gap-3 rounded-[14px] bg-[var(--iriss-surface-2)] px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[12.5px] font-semibold">{dash(h.number)} · {dash(h.plate)}</span>
                  <span className="block text-[12px] text-[var(--iriss-ink-2)]">
                    {formatWaybillDateTime(h.issuedAt, now) || "-"} → {formatWaybillDateTime(h.validUntil, now) || "-"}
                  </span>
                </span>
                <button type="button" className="min-h-9 rounded-full bg-white px-3 text-[12.5px] font-semibold" onClick={() => openPdf(h)}>
                  PDF
                </button>
              </li>
            ))}
          </ul>
        </AdminMobileSheet>
    </div>
  );
}
