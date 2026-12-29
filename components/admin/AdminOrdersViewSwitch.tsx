"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useFastOpenCount } from "@/components/admin/useFastOpenCount";

export function AdminOrdersViewSwitch({ pendingCount, fastActive = false }: { pendingCount?: number; /** Rādām «Ātrie» lapā: «Visi» / «Neapmaksāti» ved uz pasūtījumu sarakstu. */ fastActive?: boolean }) {
  const livePath = usePathname();
  const pathname = fastActive ? "/admin/dashboard" : livePath || "/admin/dashboard";
  const sp = useSearchParams();
  const unpaid = !fastActive && sp.get("view") === "unpaid";
  const fast = useFastOpenCount();
  const [count, setCount] = useState<number | null>(pendingCount ?? null);

  useEffect(() => {
    if (fastActive) return;
    if (typeof pendingCount === "number") {
      setCount(pendingCount);
      return;
    }
    let cancelled = false;
    void fetch("/api/admin/unpaid-orders", { credentials: "include" })
      .then((r) => r.json())
      .then((data: { orders?: unknown[] }) => {
        if (!cancelled && Array.isArray(data.orders)) setCount(data.orders.length);
      })
      .catch(() => {
        /* kešs / Stripe - slēdzis paliek bez skaita */
      });
    return () => {
      cancelled = true;
    };
  }, [pendingCount, unpaid]);

  const paidHref = (() => {
    const p = new URLSearchParams(sp.toString());
    p.delete("view");
    const qs = p.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  })();
  const unpaidHref = (() => {
    const p = new URLSearchParams();
    p.set("view", "unpaid");
    return `${pathname}?${p.toString()}`;
  })();

  const pill = (on: boolean) =>
    `inline-flex h-11 min-w-11 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] justify-center transition md:min-w-0 md:justify-start md:h-7 sm:px-3 sm:text-[12.5px] ${
      on ? "bg-white font-semibold text-[var(--color-apple-text)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "font-medium text-[#3a3a3c]"
    }`;

  return (
    <div
      role="tablist"
      aria-label="Pasūtījumu skats"
      className="flex min-w-0 shrink-0 overflow-x-auto rounded-[9px] bg-[#e9e9ee] p-[2px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <Link href={paidHref} scroll={false} prefetch={false} role="tab" aria-selected={!unpaid && !fastActive} className={pill(!unpaid && !fastActive)}>
        Visi
      </Link>
      <Link href={unpaidHref} scroll={false} prefetch={false} role="tab" aria-selected={unpaid} className={pill(unpaid)}>
        Neapmaksāti
        {count != null && count > 0 ? (
          <span className="tabular-nums text-[#8e8e93]">{count}</span>
        ) : null}
      </Link>
      {/* Ātrie vērtējumi ir atsevišķa sadaļa ar savu skaitli; tie nejaucas ar apmaksātajiem. */}
      <Link href="/admin/atras-vertesanas" prefetch={false} role="tab" aria-selected={fastActive} className={pill(fastActive)} data-orders-tab="fast">
        Ātrie
        {fast != null && fast > 0 ? <span className="tabular-nums text-[#8e8e93]">{fast}</span> : null}
      </Link>
    </div>
  );
}
