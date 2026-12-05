"use client";

import Link from "next/link";
import { AdminBusinessLinkButton } from "@/components/admin/AdminBusinessLinkButton";
import { AdminClientLinkButton } from "@/components/admin/AdminClientLinkButton";
import { AdminCreateManualOrderButton } from "@/components/admin/AdminCreateManualOrderButton";
import { AdminOrdersExportButton } from "@/components/admin/AdminOrdersExportButton";
import { AdminOrdersSearchBar } from "@/components/admin/AdminOrdersSearchBar";
import { AdminOrdersTablePageClient } from "@/components/admin/AdminOrdersTablePageClient";
import { AdminOrdersViewSwitch } from "@/components/admin/AdminOrdersViewSwitch";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";

export type AdminDashboardArchChip = {
  st: string;
  label: string;
  count: number;
  active: boolean;
};

export type AdminDashboardOrdersSectionProps = {
  orders: SerializedAdminOrderTableRow[];
  reviewQueueOrders: SerializedAdminOrderTableRow[];
  showUnpaidViewSwitch: boolean;
  doneOrder: "desc" | "asc";
  moreHref: string;
  matchQuery: string;
  activeCount: number;
  doneShown: number;
  doneTotal: number;
  matched: number;
  loadMoreCount: number;
  archChips: AdminDashboardArchChip[];
  amountChip: {
    showAll: boolean;
    ordersCount: number;
    allCount: number;
    hiddenByAmount: number;
  } | null;
};

export function AdminDashboardOrdersSection({
  orders,
  reviewQueueOrders,
  showUnpaidViewSwitch,
  doneOrder,
  moreHref,
  matchQuery,
  activeCount,
  doneShown,
  doneTotal,
  matched,
  loadMoreCount,
  archChips,
  amountChip,
}: AdminDashboardOrdersSectionProps) {
  const amountChipEl =
    amountChip && (amountChip.hiddenByAmount > 0 || amountChip.showAll) ? (
      <Link
        href={amountChip.showAll ? "/admin/dashboard" : "/admin/dashboard?show_all=1"}
        title={
          amountChip.showAll
            ? `Rāda visus apmaksātos pasūtījumus (${amountChip.allCount}). Klikšķis: tikai virs 10 €.`
            : `Rāda tikai pasūtījumus virs 10 € (${amountChip.ordersCount} no ${amountChip.allCount}). Slēpti: ${amountChip.hiddenByAmount}. Klikšķis: rādīt visus.`
        }
        aria-pressed={!amountChip.showAll}
        className={`admin-nav-link inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] transition ${
          amountChip.showAll ? "bg-[#e9e9ee] text-[#8e8e93]" : "bg-[#e9e9ee] font-semibold text-[#3a3a3c]"
        }`}
      >
        &gt;10 €
        <span className="hidden sm:inline">
          · {amountChip.showAll ? `visi ${amountChip.allCount}` : `${amountChip.ordersCount}/${amountChip.allCount}`}
        </span>
        {amountChip.showAll ? null : <span aria-hidden>✓</span>}
      </Link>
    ) : null;

  const archChipEls = archChips.map(({ st, label, count, active }) => (
    <Link
      key={st}
      href={active ? "/admin/dashboard" : `/admin/dashboard?arh=${st}`}
      aria-pressed={active}
      className={`admin-nav-link inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] transition ${
        active
          ? "bg-[#1d1d1f] font-semibold text-white"
          : st === "chose_refund"
            ? "bg-[#fdecec] text-[#c62828]"
            : "bg-[#e9e9ee] text-[#3a3a3c]"
      }`}
    >
      {label} · {count}
    </Link>
  ));

  return (
    <>
      <AdminOrdersTablePageClient
        orders={orders}
        reviewQueueOrders={reviewQueueOrders}
        showUnpaidViewSwitch={showUnpaidViewSwitch}
        doneOrder={doneOrder}
        toolbarSearch={<AdminOrdersSearchBar />}
        toolbarInfo={
          <>
            {amountChipEl}
            {archChipEls}
          </>
        }
        toolbarActions={
          <>
            <AdminClientLinkButton />
            <AdminBusinessLinkButton />
            <AdminCreateManualOrderButton compact />
          </>
        }
      />
      {matchQuery && matched === 0 ? (
        <p className="mt-6 text-center text-sm text-[#86868b]">Nekas netika atrasts pēc „{matchQuery}”.</p>
      ) : null}
      <div className="mt-6 flex flex-col items-center gap-2 pb-[var(--admin-tabbar-h,5.5rem)] md:pb-0">
        <p className="text-xs text-[#86868b]">
          Aktīvie: {activeCount} · izpildītie: {doneShown} no {doneTotal}
        </p>
        {doneShown < doneTotal ? (
          <Link
            href={moreHref}
            scroll={false}
            prefetch={false}
            className="rounded-lg border border-[#d2d2d7] bg-white px-4 py-2 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
          >
            Ielādēt vēl {loadMoreCount}
          </Link>
        ) : null}
      </div>
      <div className="mt-8 flex flex-wrap items-start justify-end gap-3 border-t border-slate-100/80 pt-4 max-md:hidden">
        <AdminOrdersExportButton />
      </div>
    </>
  );
}

export type AdminDashboardOrdersEmptyToolbarProps = Pick<
  AdminDashboardOrdersSectionProps,
  "archChips" | "amountChip"
>;

/** Tukšs / tikai vadīklas bez rindām. */
export function AdminDashboardOrdersEmptyToolbar({ archChips, amountChip }: AdminDashboardOrdersEmptyToolbarProps) {
  const amountChipEl =
    amountChip && (amountChip.hiddenByAmount > 0 || amountChip.showAll) ? (
      <Link
        href={amountChip.showAll ? "/admin/dashboard" : "/admin/dashboard?show_all=1"}
        title={
          amountChip.showAll
            ? `Rāda visus apmaksātos pasūtījumus (${amountChip.allCount}). Klikšķis: tikai virs 10 €.`
            : `Rāda tikai pasūtījumus virs 10 € (${amountChip.ordersCount} no ${amountChip.allCount}). Slēpti: ${amountChip.hiddenByAmount}. Klikšķis: rādīt visus.`
        }
        aria-pressed={!amountChip.showAll}
        className={`admin-nav-link inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] transition ${
          amountChip.showAll ? "bg-[#e9e9ee] text-[#8e8e93]" : "bg-[#e9e9ee] font-semibold text-[#3a3a3c]"
        }`}
      >
        &gt;10 €
        <span className="hidden sm:inline">
          · {amountChip.showAll ? `visi ${amountChip.allCount}` : `${amountChip.ordersCount}/${amountChip.allCount}`}
        </span>
        {amountChip.showAll ? null : <span aria-hidden>✓</span>}
      </Link>
    ) : null;

  const archChipEls = archChips.map(({ st, label, count, active }) => (
    <Link
      key={st}
      href={active ? "/admin/dashboard" : `/admin/dashboard?arh=${st}`}
      aria-pressed={active}
      className={`admin-nav-link inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] transition ${
        active
          ? "bg-[#1d1d1f] font-semibold text-white"
          : st === "chose_refund"
            ? "bg-[#fdecec] text-[#c62828]"
            : "bg-[#e9e9ee] text-[#3a3a3c]"
      }`}
    >
      {label} · {count}
    </Link>
  ));

  return (
    <div className="mt-4 flex items-center justify-between gap-1.5">
      <AdminOrdersViewSwitch />
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {amountChipEl}
        {archChipEls}
        <AdminClientLinkButton />
        <AdminBusinessLinkButton />
        <AdminCreateManualOrderButton compact />
      </div>
    </div>
  );
}