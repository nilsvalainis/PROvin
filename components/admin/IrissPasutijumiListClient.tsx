"use client";

import { Reorder } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminCollapsedMenuButton } from "@/components/admin/AdminCollapsedMenuButton";
import { AdminIrissOrdersExportButton } from "@/components/admin/AdminIrissOrdersExportButton";
import { useAdminShellLayout } from "@/components/admin/AdminShellLayoutContext";
import { IrissGoogleContactsBackfillButton } from "@/components/admin/IrissGoogleContactsBackfillButton";
import { IrissLimitsSidebarCard, useIrissLimits } from "@/components/admin/IrissLimitsSidebarCard";
import { IRISS_ORDER_SORT_EVENT, IRISS_ORDER_SORT_KEY, type IrissOrderSortMode } from "@/components/admin/IrissOrderSortSelect";
import { IrissPasutijumiActionsSheet } from "@/components/admin/IrissPasutijumiActionsSheet";
import { IrissPasutijumiListRow } from "@/components/admin/IrissPasutijumiListRow";
import { Btn, Chips, Gh, Grp, IconBtn, LargeTitle, Page, Row, SearchBox, Segments, Sheet, StateBox, cx, iosStyles as ios } from "@/components/admin/ios/ui";
import l from "@/components/admin/iriss-order/list.module.css";
import { ADMIN_IOS_MQ } from "@/lib/admin-mobile-shell";
import { switchAdminWorkspace } from "@/lib/admin-workspace-cookie";
import { irissOfferListBadge, type IrissOfferLinkSummaryEntry } from "@/lib/iriss-offer-deadline-ui";
import { AdminPhoneQueryContext, useAdminIsPhone } from "@/lib/use-admin-is-phone";
import {
  countIrissListSearchOn,
  countIrissListStatuses,
  irissListRowVisible,
  irissListRowMatchesQuery,
  irissListRowPowerKwLabel,
  irissPasutijumsToListRow,
} from "@/lib/iriss-pasutijumi-list-row";
import { parseIrissOrderBudget } from "@/lib/iriss-listings-orders";
import { IRISS_LIST_SORT_LABEL } from "@/lib/iriss-pasutijumi-list-view";
import { IRISS_ORDERS_LIST_PAGE, irissNextWindowLimit, irissWindowSlice } from "@/lib/iriss-list-window";
import {
  IRISS_ORDER_STAGES,
  IRISS_ORDER_STAGE_LV,
  irissSearchOverrideFor,
  type IrissOrderStage,
  type IrissPasutijumiListOrder,
  type IrissPasutijumsListRow,
  type IrissPasutijumsRecord,
} from "@/lib/iriss-pasutijumi-types";
import { applyIrissOrderStage } from "@/lib/iriss-order-stage";
import {
  dispatchIrissListSearchOnFilter,
  dispatchIrissListStatusFilter,
  dispatchIrissListTrashFilter,
  IRISS_LIST_SEARCH_ON_EVENT,
  IRISS_LIST_STATUS_FILTER_EVENT,
  IRISS_LIST_TRASH_EVENT,
  irissListViewFilter,
  irissListViewOf,
  parseIrissListStatusFilter,
  readIrissListSearchOnFilter,
  readIrissListStatusFilter,
  readIrissListTrashFilter,
  type IrissListStatusFilterState,
  type IrissListView,
} from "@/lib/iriss-pasutijumi-status-filter";
import { isIrissRecordDeleted, setIrissSearchOn } from "@/lib/iriss-pasutijumi-audit-fields";

type SortMode = IrissOrderSortMode;

const SORT_MODES: readonly SortMode[] = [
  "created_desc",
  "created_asc",
  "brand_asc",
  "brand_desc",
  "budget_asc",
  "budget_desc",
];

function isSortMode(s: string): s is SortMode {
  return (SORT_MODES as readonly string[]).includes(s);
}

const LIST_ORDER_PERSIST_DEBOUNCE_MS = 380;

/** Kārtošanai budžeta augšējā robeža (`12000-15000` → 15000). */
function budgetToNumber(v: string): number {
  return parseIrissOrderBudget(v) ?? Number.NaN;
}

function sortCore(rows: IrissPasutijumsListRow[], mode: SortMode): IrissPasutijumsListRow[] {
  if (mode === "created_desc") return [...rows].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  if (mode === "created_asc") return [...rows].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  if (mode === "brand_asc")
    return [...rows].sort((a, b) => a.brandModel.localeCompare(b.brandModel, "lv", { sensitivity: "base" }));
  if (mode === "brand_desc")
    return [...rows].sort((a, b) => b.brandModel.localeCompare(a.brandModel, "lv", { sensitivity: "base" }));
  if (mode === "budget_asc")
    return [...rows].sort((a, b) => {
      const na = budgetToNumber(a.totalBudget);
      const nb = budgetToNumber(b.totalBudget);
      if (!Number.isFinite(na) && !Number.isFinite(nb)) return 0;
      if (!Number.isFinite(na)) return 1;
      if (!Number.isFinite(nb)) return -1;
      return na - nb;
    });
  return [...rows].sort((a, b) => {
    const na = budgetToNumber(a.totalBudget);
    const nb = budgetToNumber(b.totalBudget);
    if (!Number.isFinite(na) && !Number.isFinite(nb)) return 0;
    if (!Number.isFinite(na)) return 1;
    if (!Number.isFinite(nb)) return -1;
    return nb - na;
  });
}

function orderPinnedByIds(pinned: IrissPasutijumsListRow[], orderIds: string[]): IrissPasutijumsListRow[] {
  const map = new Map(pinned.map((r) => [r.id, r]));
  const ordered: IrissPasutijumsListRow[] = [];
  const seen = new Set<string>();
  for (const id of orderIds) {
    const it = map.get(id);
    if (it) {
      ordered.push(it);
      seen.add(id);
    }
  }
  const missing = pinned.filter((r) => !seen.has(r.id));
  missing.sort((a, b) => (a.pinnedAt < b.pinnedAt ? 1 : a.pinnedAt > b.pinnedAt ? -1 : 0));
  return [...ordered, ...missing];
}

function orderUnpinnedByIds(unpinned: IrissPasutijumsListRow[], orderIds: string[], mode: SortMode): IrissPasutijumsListRow[] {
  const map = new Map(unpinned.map((r) => [r.id, r]));
  const ordered: IrissPasutijumsListRow[] = [];
  const seen = new Set<string>();
  for (const id of orderIds) {
    const it = map.get(id);
    if (it) {
      ordered.push(it);
      seen.add(id);
    }
  }
  const missing = unpinned.filter((r) => !seen.has(r.id));
  ordered.push(...sortCore(missing, mode));
  return ordered;
}

function buildDefaultListOrder(rows: IrissPasutijumsListRow[], mode: SortMode): IrissPasutijumiListOrder {
  const pinned = rows
    .filter((r) => Boolean(r.pinnedAt))
    .sort((a, b) => (a.pinnedAt < b.pinnedAt ? 1 : a.pinnedAt > b.pinnedAt ? -1 : 0));
  const unpinned = sortCore(
    rows.filter((r) => !r.pinnedAt),
    mode,
  );
  return { pinnedOrder: pinned.map((r) => r.id), unpinnedOrder: unpinned.map((r) => r.id) };
}

async function persistListOrder(order: IrissPasutijumiListOrder): Promise<boolean> {
  try {
    const res = await fetch("/api/admin/iriss-pasutijumi/list-order", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(order),
    });
    return res.ok;
  } catch {
    return false;
  }
}

type ListProps = {
  /** Eksports un Google kontaktu aizpilde tikai adminam; pēc noklusējuma paslēpts. */
  isAdmin?: boolean;
  rows: IrissPasutijumsListRow[];
  initialListOrder: IrissPasutijumiListOrder | null;
  newHitsByOrder?: Record<string, number>;
  /** orderId -> jaunākā piedāvājuma saites stāvoklis (offer-links/summary.json). */
  offerSummary?: Record<string, IrissOfferLinkSummaryEntry>;
};

/** Telefona izkārtojums līdz 1023 px, kā pārējās iOS slāņa lapās. */
export function IrissPasutijumiListClient(props: ListProps) {
  return (
    <AdminPhoneQueryContext.Provider value={ADMIN_IOS_MQ}>
      <IrissPasutijumiList {...props} />
    </AdminPhoneQueryContext.Provider>
  );
}

function IrissPasutijumiList({
  isAdmin = false,
  rows,
  initialListOrder,
  newHitsByOrder = {},
  offerSummary = {},
}: ListProps) {
  const router = useRouter();
  const shell = useAdminShellLayout();
  const phone = useAdminIsPhone();
  const [badgeNow, setBadgeNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setBadgeNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const [localRows, setLocalRows] = useState<IrissPasutijumsListRow[]>(rows);
  const [sortMode, setSortMode] = useState<SortMode>("created_desc");
  const [searchQuery, setSearchQuery] = useState("");
  const [sheet, setSheet] = useState<"" | "more" | "stages" | "limits">("");
  const limits = useIrissLimits();
  const [menuId, setMenuId] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [listOrder, setListOrder] = useState<IrissPasutijumiListOrder>(() => {
    if (initialListOrder && (initialListOrder.pinnedOrder.length > 0 || initialListOrder.unpinnedOrder.length > 0)) {
      return {
        pinnedOrder: [...initialListOrder.pinnedOrder],
        unpinnedOrder: [...initialListOrder.unpinnedOrder],
      };
    }
    return buildDefaultListOrder(rows, "created_desc");
  });
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<IrissListStatusFilterState>(() => readIrissListStatusFilter());
  const [trashOn, setTrashOn] = useState(() => readIrissListTrashFilter());
  const [searchOnOnly, setSearchOnOnly] = useState(() => readIrissListSearchOnFilter());
  const [listLimit, setListLimit] = useState(IRISS_ORDERS_LIST_PAGE);
  const listSentinelRef = useRef<HTMLDivElement>(null);
  const swipeClosersRef = useRef<Map<string, () => void>>(new Map());
  const persistTimerRef = useRef<number | null>(null);
  const latestOrderRef = useRef<IrissPasutijumiListOrder | null>(null);
  const localRowsRef = useRef(localRows);
  localRowsRef.current = localRows;

  const schedulePersistListOrder = useCallback((order: IrissPasutijumiListOrder) => {
    latestOrderRef.current = order;
    if (persistTimerRef.current !== null) {
      clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      const next = latestOrderRef.current;
      if (next) void persistListOrder(next);
    }, LIST_ORDER_PERSIST_DEBOUNCE_MS);
  }, []);

  const registerSwipeCloser = useCallback((id: string, closer: (() => void) | null) => {
    if (closer) swipeClosersRef.current.set(id, closer);
    else swipeClosersRef.current.delete(id);
  }, []);

  const closeOtherSwipes = useCallback((exceptId: string) => {
    for (const [id, close] of swipeClosersRef.current) {
      if (id === exceptId) continue;
      close();
    }
  }, []);

  useEffect(() => {
    setLocalRows(
      rows.map((r) => ({
        ...r,
        listStatus: r.listStatus ?? "active",
        clientFirstName: r.clientFirstName ?? "",
        clientLastName: r.clientLastName ?? "",
        orderDate: r.orderDate ?? "",
        productionYears: r.productionYears ?? "",
        engineType: r.engineType ?? "",
        transmission: r.transmission ?? "",
        bodyType: r.bodyType ?? "",
        driveType: r.driveType ?? "",
        seatCount: r.seatCount ?? "",
        maxMileage: r.maxMileage ?? "",
        preferredColors: r.preferredColors ?? "",
        nonPreferredColors: r.nonPreferredColors ?? "",
        interiorFinish: r.interiorFinish ?? "",
        equipmentRequired: r.equipmentRequired ?? "",
        equipmentDesired: r.equipmentDesired ?? "",
        notes: r.notes ?? "",
        email: r.email ?? "",
        powerKwLabel: r.powerKwLabel || irissListRowPowerKwLabel(r),
      })),
    );
  }, [rows]);

  useEffect(() => {
    return () => {
      if (persistTimerRef.current !== null) {
        clearTimeout(persistTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(IRISS_ORDER_SORT_KEY);
      const legacy = raw === "manual" ? "created_desc" : raw;
      if (legacy && isSortMode(legacy)) setSortMode(legacy);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(IRISS_ORDER_SORT_KEY, sortMode);
    } catch {
      /* ignore */
    }
  }, [sortMode]);

  useEffect(() => {
    const handler = (e: Event) => {
      const d = (e as CustomEvent<IrissListStatusFilterState>).detail;
      if (!d || typeof d !== "object") return;
      setStatusFilter(parseIrissListStatusFilter(JSON.stringify(d)));
    };
    window.addEventListener(IRISS_LIST_STATUS_FILTER_EVENT, handler as EventListener);
    const onTrash = (e: Event) => {
      const d = (e as CustomEvent<boolean>).detail;
      if (typeof d === "boolean") setTrashOn(d);
    };
    window.addEventListener(IRISS_LIST_TRASH_EVENT, onTrash as EventListener);
    const onSearchOn = (e: Event) => {
      const d = (e as CustomEvent<boolean>).detail;
      if (typeof d === "boolean") setSearchOnOnly(d);
    };
    window.addEventListener(IRISS_LIST_SEARCH_ON_EVENT, onSearchOn as EventListener);
    return () => {
      window.removeEventListener(IRISS_LIST_STATUS_FILTER_EVENT, handler as EventListener);
      window.removeEventListener(IRISS_LIST_TRASH_EVENT, onTrash as EventListener);
      window.removeEventListener(IRISS_LIST_SEARCH_ON_EVENT, onSearchOn as EventListener);
    };
  }, []);

  const applySort = useCallback(
    (next: SortMode) => {
      setSortMode(next);
      try {
        localStorage.setItem(IRISS_ORDER_SORT_KEY, next);
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new CustomEvent(IRISS_ORDER_SORT_EVENT, { detail: next }));
      const lr = localRowsRef.current;
      const sortedIds = sortCore(
        lr.filter((r) => !r.pinnedAt),
        next,
      ).map((r) => r.id);
      setListOrder((prev) => {
        const merged = { ...prev, unpinnedOrder: sortedIds };
        schedulePersistListOrder(merged);
        return merged;
      });
    },
    [schedulePersistListOrder],
  );

  useEffect(() => {
    const onSortChange = (ev: Event) => {
      const next = (ev as CustomEvent<SortMode>).detail;
      if (!next || !isSortMode(next)) return;
      setSortMode(next);
      const lr = localRowsRef.current;
      const sortedIds = sortCore(
        lr.filter((r) => !r.pinnedAt),
        next,
      ).map((r) => r.id);
      setListOrder((prev) => {
        const merged = { ...prev, unpinnedOrder: sortedIds };
        schedulePersistListOrder(merged);
        return merged;
      });
    };
    window.addEventListener(IRISS_ORDER_SORT_EVENT, onSortChange as EventListener);
    return () => window.removeEventListener(IRISS_ORDER_SORT_EVENT, onSortChange as EventListener);
  }, [schedulePersistListOrder]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement) {
        const tag = t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable) return;
      }
      e.preventDefault();
      searchBoxRef.current?.querySelector("input")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const liveRows = useMemo(() => localRows.filter((r) => !isIrissRecordDeleted(r)), [localRows]);
  const trashCount = useMemo(() => localRows.filter((r) => isIrissRecordDeleted(r)).length, [localRows]);
  const statusCounts = useMemo(() => countIrissListStatuses(liveRows), [liveRows]);
  const searchOnCount = useMemo(() => countIrissListSearchOn(liveRows), [liveRows]);

  const allStatusesInFilter = useMemo(
    () => IRISS_ORDER_STAGES.every((k) => statusFilter[k]),
    [statusFilter],
  );

  const searching = searchQuery.trim().length > 0;

  const visibleRows = useMemo(
    () =>
      localRows.filter((r) => irissListRowVisible(r, statusFilter, { trashOn, searchOnOnly }) && irissListRowMatchesQuery(r, searchQuery)),
    [localRows, statusFilter, searchQuery, trashOn, searchOnOnly],
  );

  const dragReorderEnabled = allStatusesInFilter && !searching && !searchOnOnly;

  const { pinnedRows, unpinnedRows } = useMemo(() => {
    const pinned = visibleRows.filter((r) => Boolean(r.pinnedAt));
    const unpinned = visibleRows.filter((r) => !r.pinnedAt);
    return {
      pinnedRows: orderPinnedByIds(pinned, listOrder.pinnedOrder),
      unpinnedRows: orderUnpinnedByIds(unpinned, listOrder.unpinnedOrder, sortMode),
    };
  }, [visibleRows, listOrder, sortMode]);

  const orderedRows = useMemo(() => [...pinnedRows, ...unpinnedRows], [pinnedRows, unpinnedRows]);
  const listWindow = irissWindowSlice(orderedRows, listLimit, !dragReorderEnabled);
  const shownPinnedRows = dragReorderEnabled ? pinnedRows : listWindow.items.filter((r) => Boolean(r.pinnedAt));
  const shownUnpinnedRows = dragReorderEnabled ? unpinnedRows : listWindow.items.filter((r) => !r.pinnedAt);

  useEffect(() => {
    setListLimit(IRISS_ORDERS_LIST_PAGE);
  }, [searchQuery, statusFilter, trashOn, searchOnOnly, sortMode]);

  useEffect(() => {
    if (dragReorderEnabled || !listWindow.hasMore) return;
    const el = listSentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setListLimit((current) => irissNextWindowLimit(current, orderedRows.length, IRISS_ORDERS_LIST_PAGE));
      },
      { root: null, rootMargin: "700px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [dragReorderEnabled, listWindow.hasMore, orderedRows.length]);

  useEffect(() => {
    setListOrder((prev) => {
      const ids = new Set(localRows.map((r) => r.id));
      const p = prev.pinnedOrder.filter((id) => ids.has(id));
      const u = prev.unpinnedOrder.filter((id) => ids.has(id));
      const known = new Set<string>([...p, ...u]);
      for (const r of localRows) {
        if (known.has(r.id)) continue;
        if (r.pinnedAt) p.push(r.id);
        else u.push(r.id);
        known.add(r.id);
      }
      if (p.length === prev.pinnedOrder.length && u.length === prev.unpinnedOrder.length && p.every((id, i) => id === prev.pinnedOrder[i]) && u.every((id, i) => id === prev.unpinnedOrder[i])) {
        return prev;
      }
      const next = { pinnedOrder: p, unpinnedOrder: u };
      schedulePersistListOrder(next);
      return next;
    });
  }, [localRows, schedulePersistListOrder]);

  const rowMap = useMemo(() => new Map(localRows.map((r) => [r.id, r])), [localRows]);

  const patchRow = useCallback(async (id: string, mutator: (record: IrissPasutijumsRecord) => IrissPasutijumsRecord) => {
    setActionBusy(id);
    setRowError(null);
    try {
      // Nils 30.10 («statuss pārlec atpakaļ»): kļūda vairs netiek noklusēta; konfliktā (409 - pasūtījums atvērts citur)
      // svaigi nolasa un mēģina vēlreiz, lai izmaiņa netiktu pazaudēta.
      let patchData: { record?: IrissPasutijumsRecord } | null = null;
      for (let attempt = 0; attempt < 2 && !patchData; attempt++) {
        const getRes = await fetch(`/api/admin/iriss-pasutijumi/${encodeURIComponent(id)}`, { credentials: "include", cache: "no-store" });
        const getData = getRes.ok ? ((await getRes.json()) as { record?: IrissPasutijumsRecord }) : null;
        if (!getData?.record) {
          setRowError("Neizdevās nolasīt pasūtījumu - izmaiņa netika saglabāta.");
          return false;
        }
        const nextRecord = mutator(getData.record);
        const patchRes = await fetch(`/api/admin/iriss-pasutijumi/${encodeURIComponent(id)}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...nextRecord, expectedWorkspaceRevision: getData.record.workspaceRevision ?? 0 }),
        });
        if (patchRes.status === 409) continue;
        if (!patchRes.ok) {
          setRowError(`Neizdevās saglabāt (${patchRes.status}) - izmaiņa netika saglabāta.`);
          return false;
        }
        patchData = (await patchRes.json()) as { record?: IrissPasutijumsRecord };
      }
      if (!patchData?.record) {
        setRowError("Pasūtījums tikko mainīts citur - atver to un pārbaudi statusu.");
        return false;
      }
      const nextRow = irissPasutijumsToListRow(patchData.record);
      // P5: PD/Autoparka signāli nāk no servera lapas - pēc labojuma paliek tie paši.
      setLocalRows((prev) => prev.map((r) => (r.id === id ? { ...nextRow, stageSignals: r.stageSignals } : r)));
      setListOrder((prev) => {
        const wasPinned = prev.pinnedOrder.includes(id);
        const nowPinned = Boolean(nextRow.pinnedAt);
        if (wasPinned === nowPinned) return prev;
        let p = prev.pinnedOrder.filter((x) => x !== id);
        let u = prev.unpinnedOrder.filter((x) => x !== id);
        if (nowPinned) p = [...p, id];
        else u = [...u, id];
        const next = { pinnedOrder: p, unpinnedOrder: u };
        schedulePersistListOrder(next);
        return next;
      });
      return true;
    } catch {
      setRowError("Neizdevās saglabāt - pārbaudi savienojumu.");
      return false;
    } finally {
      setActionBusy(null);
    }
  }, [schedulePersistListOrder]);

  const onPin = useCallback((id: string) => {
    void patchRow(id, (record) => ({
      ...record,
      pinnedAt: record.pinnedAt ? "" : new Date().toISOString(),
    }));
  }, [patchRow]);

  const onSetStatus = useCallback(
    (id: string, stage: IrissOrderStage) => {
      setStatusFilter((prev) => {
        if (prev[stage]) return prev;
        const next = { ...prev, [stage]: true };
        dispatchIrissListStatusFilter(next);
        return next;
      });
      void patchRow(id, (record) => applyIrissOrderStage(record, stage, { at: new Date().toISOString() }));
    },
    [patchRow],
  );

  /** Meklēšanas slēdzis: uzreiz redzams (optimistiski); ja saglabāšana neizdodas - atgriež iepriekšējo un rāda kļūdu. */
  const onSetSearch = useCallback(
    (id: string, on: boolean) => {
      let before: IrissPasutijumsListRow["searchOverride"];
      setLocalRows((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          before = r.searchOverride;
          return { ...r, searchOverride: irissSearchOverrideFor(r.listStatus ?? "active", on) };
        }),
      );
      void patchRow(id, (record) => setIrissSearchOn(record, on, { at: new Date().toISOString() })).then((ok) => {
        if (ok) return;
        setLocalRows((prev) => prev.map((r) => (r.id === id ? { ...r, searchOverride: before } : r)));
      });
    },
    [patchRow],
  );

  const onConfirmDelete = useCallback(async () => {
    const id = deleteTargetId;
    if (!id) return;
    setActionBusy(id);
    try {
      const res = await fetch(`/api/admin/iriss-pasutijumi/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) return;
      setLocalRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, deletedAt: new Date().toISOString() } : r)),
      );
      setDeleteTargetId(null);
      closeOtherSwipes("");
    } finally {
      setActionBusy(null);
    }
  }, [closeOtherSwipes, deleteTargetId]);

  const onRestore = useCallback(async (id: string) => {
    setActionBusy(id);
    try {
      const res = await fetch(`/api/admin/iriss-pasutijumi/${encodeURIComponent(id)}/restore`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { record?: IrissPasutijumsRecord };
      if (data.record) {
        const nextRow = irissPasutijumsToListRow(data.record);
        setLocalRows((prev) => prev.map((r) => (r.id === id ? nextRow : r)));
      } else {
        setLocalRows((prev) => prev.map((r) => (r.id === id ? { ...r, deletedAt: "" } : r)));
      }
    } finally {
      setActionBusy(null);
    }
  }, []);

  const onReorderPinned = useCallback((ids: string[]) => {
    setListOrder((prev) => {
      const next = { ...prev, pinnedOrder: ids };
      schedulePersistListOrder(next);
      return next;
    });
  }, [schedulePersistListOrder]);

  const onReorderUnpinned = useCallback((ids: string[]) => {
    setListOrder((prev) => {
      const next = { ...prev, unpinnedOrder: ids };
      schedulePersistListOrder(next);
      return next;
    });
  }, [schedulePersistListOrder]);

  const badgeOf = (id: string) => irissOfferListBadge(offerSummary[id], badgeNow);
  const renderRow = (row: IrissPasutijumsListRow) => (
    <IrissPasutijumiListRow
      key={row.id}
      row={rowMap.get(row.id) ?? row}
      newHits={newHitsByOrder[row.id] ?? 0}
      offerBadge={badgeOf(row.id)}
      onPin={onPin}
      onAskDelete={setDeleteTargetId}
      onRestore={onRestore}
      onMenu={setMenuId}
      registerSwipeCloser={registerSwipeCloser}
      closeOtherSwipes={closeOtherSwipes}
      phone={phone}
      dragReorderEnabled={dragReorderEnabled}
    />
  );
  const renderGroup = (list: IrissPasutijumsListRow[], onReorder: (ids: string[]) => void) =>
    dragReorderEnabled ? (
      <Reorder.Group axis="y" values={list.map((r) => r.id)} onReorder={onReorder} className={cx(ios.grp, ios.orders)}>
        {list.map(renderRow)}
      </Reorder.Group>
    ) : (
      <ul className={cx(ios.grp, ios.orders)}>{list.map(renderRow)}</ul>
    );

  const view = irissListViewOf(statusFilter, { trashOn, searchOnOnly });
  /** Filtrs glabājas pārlūkā; notikums atjauno arī citas atvērtās cilnes daļas. */
  const pickView = (next: IrissListView) => {
    const f = irissListViewFilter(next, statusFilter);
    setStatusFilter(f.filter);
    setTrashOn(f.trashOn);
    setSearchOnOnly(f.searchOnOnly);
    dispatchIrissListStatusFilter(f.filter);
    dispatchIrissListTrashFilter(f.trashOn);
    dispatchIrissListSearchOnFilter(f.searchOnOnly);
  };
  const toggleStage = (stage: IrissOrderStage) => {
    const next = { ...statusFilter, [stage]: !statusFilter[stage] };
    if (!IRISS_ORDER_STAGES.some((k) => next[k])) return;
    if (trashOn) dispatchIrissListTrashFilter(false);
    if (searchOnOnly) dispatchIrissListSearchOnFilter(false);
    setTrashOn(false);
    setSearchOnOnly(false);
    setStatusFilter(next);
    dispatchIrissListStatusFilter(next);
  };
  const activeCount = statusCounts.searching + statusCounts.offered + statusCounts.reserved + statusCounts.transit;
  const chips: { id: IrissListView; label: string; count?: number }[] = [
    ...(view === "custom" ? [{ id: "custom" as const, label: "Izlase", count: visibleRows.length }] : []),
    { id: "active", label: "Darbā", count: activeCount },
    ...IRISS_ORDER_STAGES.map((k) => ({ id: k, label: IRISS_ORDER_STAGE_LV[k], count: statusCounts[k] })),
    { id: "search-on", label: "Meklē", count: searchOnCount },
    { id: "all", label: "Visi", count: liveRows.length },
    { id: "trash", label: "Miskaste", count: trashCount },
  ];
  const withHits = liveRows.filter((r) => (newHitsByOrder[r.id] ?? 0) > 0).length;
  const menuRow = menuId ? (rowMap.get(menuId) ?? null) : null;
  const deleteRow = deleteTargetId ? (rowMap.get(deleteTargetId) ?? null) : null;
  const closeSheet = () => setSheet("");
  const limitsWarn = Boolean(limits && !limits.stale && limits.worst !== "ok");

  return (
    <Page className={cx(ios.ordersPage, l.page)} bar={false}>
      <div className={l.in}>
        <div data-iriss-head="">
          <LargeTitle
            sub={`${activeCount} darbā${withHits ? ` · ${withHits} ar jauniem` : ""}`}
            end={
              <>
                <AdminCollapsedMenuButton />
                <IconBtn icon="more" label="Vairāk" onClick={() => setSheet("more")} />
                <IconBtn icon="plus" label="Jauns pasūtījums" primary onClick={() => router.push("/admin/iriss/pasutijumi/new")} />
              </>
            }
          >
            Pasūtījumi
          </LargeTitle>
        </div>
        {/* Darbiniekiem (bez admina čaulas) otras zonas nav. */}
        {shell ? (
          <div className={ios.phoneOnly}>
            <Segments
              label="Darba vide"
              items={[
                { id: "pro", label: "PRO" },
                { id: "iriss", label: "IRISS" },
              ]}
              value="iriss"
              onChange={(id) => {
                if (id === "pro") router.push(switchAdminWorkspace("pro"));
              }}
            />
          </div>
        ) : null}
        <div className={l.tools}>
          <div role="search" ref={searchBoxRef}>
            <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Vārds, tālrunis, marka" />
          </div>
          <Chips label="Filtrs" value={view} onChange={pickView} items={chips} />
        </div>
        {limitsWarn ? (
          <Grp>
            <Row dot="warn" tt="Limiti" val={limits?.rows.find((r) => r.tone === limits.worst)?.percentLabel} chv onClick={() => setSheet("limits")} data="limiti" />
          </Grp>
        ) : null}

        {visibleRows.length === 0 ? (
          <StateBox
            kind="empty"
            title={searching ? "Nekas nav atrasts" : "Nav pasūtījumu"}
            text={searching ? `Pēc «${searchQuery.trim()}» nav neviena pasūtījuma.` : undefined}
            action={searching ? { label: "Notīrīt meklēšanu", onClick: () => setSearchQuery("") } : undefined}
          />
        ) : null}
        {shownPinnedRows.length > 0 ? (
          <section>
            <Gh end={pinnedRows.length}>Piespraustie</Gh>
            {renderGroup(shownPinnedRows, onReorderPinned)}
          </section>
        ) : null}
        {shownUnpinnedRows.length > 0 ? renderGroup(shownUnpinnedRows, onReorderUnpinned) : null}
        {listWindow.hasMore ? <div ref={listSentinelRef} style={{ height: 1 }} aria-hidden /> : null}
      </div>

      <Sheet open={sheet === "more"} title="Darbības" onClose={closeSheet}>
        <Gh>Kārtot</Gh>
        <Grp>
          {SORT_MODES.map((mode) => (
            <Row
              key={mode}
              tt={IRISS_LIST_SORT_LABEL[mode]}
              ck={sortMode === mode}
              onClick={() => {
                applySort(mode);
                closeSheet();
              }}
            />
          ))}
        </Grp>
        <Grp>
          <Row tt="Rādīt posmus" val={`${IRISS_ORDER_STAGES.filter((k) => statusFilter[k]).length} no ${IRISS_ORDER_STAGES.length}`} chv onClick={() => setSheet("stages")} data="posmi" />
          <Row tt="Mēneša atskaite" chv href="/admin/iriss/atskaite" />
          {limits ? <Row tt="Limiti" chv onClick={() => setSheet("limits")} /> : null}
        </Grp>
        {isAdmin ? (
          <div className={cx(ios.grp, ios.legacyRows)}>
            <AdminIrissOrdersExportButton menu />
            <IrissGoogleContactsBackfillButton menu />
          </div>
        ) : null}
      </Sheet>
      <Sheet open={sheet === "stages"} title="Rādīt posmus" onClose={closeSheet}>
        <Grp>
          {IRISS_ORDER_STAGES.map((k) => (
            <Row key={k} tt={IRISS_ORDER_STAGE_LV[k]} val={statusCounts[k]} ck={statusFilter[k]} onClick={() => toggleStage(k)} />
          ))}
        </Grp>
      </Sheet>
      <Sheet open={sheet === "limits"} title="Limiti" onClose={closeSheet}>
        <IrissLimitsSidebarCard data={limits} />
      </Sheet>
      {menuRow ? (
        <IrissPasutijumiActionsSheet
          key={menuRow.id}
          row={menuRow}
          newHits={newHitsByOrder[menuRow.id] ?? 0}
          offerBadge={badgeOf(menuRow.id)}
          phone={phone}
          busy={actionBusy === menuRow.id}
          onClose={() => setMenuId(null)}
          onPin={onPin}
          onAskDelete={setDeleteTargetId}
          onRestore={(id) => void onRestore(id)}
          onSetStatus={onSetStatus}
          onSetSearch={onSetSearch}
        />
      ) : null}
      <Sheet
        open={Boolean(deleteRow)}
        title="Dzēst pasūtījumu?"
        left="Atcelt"
        onClose={() => setDeleteTargetId(null)}
        footer={
          <Btn onClick={() => void onConfirmDelete()} disabled={Boolean(actionBusy)}>
            {actionBusy ? "Dzēš…" : "Pārvietot uz miskasti"}
          </Btn>
        }
      >
        <Grp>
          <Row tt={deleteRow?.brandModel} sb="To var atjaunot skatā Miskaste." />
        </Grp>
      </Sheet>
      {rowError ? (
        <div className={cx("ios-t", ios.undo)} role="alert">
          <span>{rowError}</span>
          <button type="button" onClick={() => setRowError(null)}>
            Aizvērt
          </button>
        </div>
      ) : null}
    </Page>
  );
}
