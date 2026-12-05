"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusFilterChip, StatusFilterChipRow } from "@/components/shared/StatusFilterChips";
import { B2B_DEMO_APP_PREFIX } from "@/lib/b2b-demo-host";
import { irissListBudgetText } from "@/lib/iriss-list-budget-text";
import {
  B2B_DEMO_ORDER_PICKER_STATUSES,
  B2B_DEMO_ORDER_STATUS_TONE,
  B2B_DEMO_ORDER_STATUS_LV,
  type B2bDemoOrderListPage,
  type B2bDemoOrderListRow,
} from "@/lib/b2b-demo-types";

export function B2bDemoOrdersList({ initial }: { initial: B2bDemoOrderListPage }) {
  const [page, setPage] = useState(initial);
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(false);

  async function load(nextPage: number, nextStatus: string) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(nextPage), limit: String(initial.limit || 30) });
      if (nextStatus) qs.set("status", nextStatus);
      const res = await fetch(`/api/b2b-demo/orders?${qs}`, { credentials: "include" });
      const data = (await res.json()) as B2bDemoOrderListPage & { error?: string };
      if (res.ok && Array.isArray(data.rows)) setPage(data);
    } finally {
      setLoading(false);
    }
  }

  const from = page.total === 0 ? 0 : (page.page - 1) * page.limit + 1;
  const to = Math.min(page.page * page.limit, page.total);

  return (
    <div className="space-y-3">
      <StatusFilterChipRow layout="scroll">
        <StatusFilterChip
          label="Visi"
          tone="neutral"
          pressed={!status}
          onClick={() => {
            setStatus("");
            void load(1, "");
          }}
        />
        {B2B_DEMO_ORDER_PICKER_STATUSES.map((s) => (
          <StatusFilterChip
            key={s}
            label={B2B_DEMO_ORDER_STATUS_LV[s]}
            tone={B2B_DEMO_ORDER_STATUS_TONE[s]}
            pressed={status === s}
            onClick={() => {
              setStatus(s);
              void load(1, s);
            }}
          />
        ))}
      </StatusFilterChipRow>
      {page.rows.length === 0 ? (
        <p className="text-sm text-slate-500">Šim dīlerim vēl nav pasūtījumu. Citu tenantu dati šeit nav redzami.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {page.rows.map((row) => (
            <OrderRow key={row.orderId} row={row} />
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>
          {loading ? "Ielādē…" : page.total ? `Rāda ${from}-${to} no ${page.total}` : "Nav ierakstu"}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={loading || page.page <= 1}
            className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            onClick={() => void load(page.page - 1, status)}
          >
            Iepriekšējā
          </button>
          <button
            type="button"
            disabled={loading || page.page * page.limit >= page.total}
            className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            onClick={() => void load(page.page + 1, status)}
          >
            Nākamā
          </button>
        </div>
      </div>
    </div>
  );
}

function OrderRow({ row }: { row: B2bDemoOrderListRow }) {
  return (
    <li>
      <Link href={`${B2B_DEMO_APP_PREFIX}/pasutijumi/${row.orderId}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50">
        <span>
          <span className="block font-medium">{row.brandModel || "Bez modeļa"}</span>
          <span className="text-sm text-slate-500">
            {row.clientName || "Bez klienta"}
            {row.vin ? ` · ${row.vin}` : ""}
            {row.totalBudget ? ` · ${irissListBudgetText(row.totalBudget)}` : ""}
          </span>
        </span>
        <span className="text-xs uppercase text-slate-500">{B2B_DEMO_ORDER_STATUS_LV[row.status]}</span>
      </Link>
    </li>
  );
}