"use client";

import { useEffect, useState } from "react";
import { formatUrgentCountdown } from "@/lib/urgent-order";
import { URGENT_ADMIN_REFUNDED_LV } from "@/lib/urgent-order-copy";

const PILL = "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide tabular-nums ring-1";

/**
 * «STEIDZAMI 03:12:40» - atpakaļskaitīšana līdz solītajam termiņam (Nils 05.12, makets 3c).
 * Pēc termiņa - «STEIDZAMI · nokavēts»; ja piemaksa atmaksāta - pelēka atzīme.
 * Pilnībā atmaksāts pasūtījums (`closed`) - nekā: darba vairs nav, nekas nav nokavēts (Nils 30.12).
 */
export function AdminUrgentBadge({
  deadlineIso,
  refunded = false,
  complete = false,
  closed = false,
}: {
  deadlineIso?: string | null;
  refunded?: boolean;
  complete?: boolean;
  closed?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!deadlineIso || complete || refunded || closed) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [deadlineIso, complete, refunded, closed]);

  if (!deadlineIso || closed) return null;
  if (refunded) {
    return (
      <span className={`${PILL} bg-[#f2f2f7] text-[#3a3a3c] ring-[#e5e5ea] normal-case tracking-normal`} data-urgent-badge="refunded">
        {URGENT_ADMIN_REFUNDED_LV}
      </span>
    );
  }
  if (complete) {
    return (
      <span className={`${PILL} bg-[#f2f2f7] text-[#8e8e93] ring-[#e5e5ea]`} data-urgent-badge="done">
        Steidzami
      </span>
    );
  }
  const left = now == null ? null : formatUrgentCountdown(deadlineIso, now);
  const overdue = now != null && left == null;
  return (
    <span
      className={`${PILL} ${overdue ? "bg-[#d70015] ring-[#d70015]" : "bg-[#2563eb] ring-[#2563eb]"} text-white`}
      data-urgent-badge={overdue ? "overdue" : "active"}
      title={`Solītais termiņš: ${new Date(deadlineIso).toLocaleString("lv-LV", { timeZone: "Europe/Riga" })}`}
    >
      {overdue ? "Steidzami · nokavēts" : `Steidzami${left ? ` ${left}` : ""}`}
    </span>
  );
}
