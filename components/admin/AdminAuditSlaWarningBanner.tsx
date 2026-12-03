"use client";

import { AUDIT_PREPARATION_DEADLINE_MS, formatAuditDeadlineRemaining } from "@/lib/admin-audit-deadline";
import { useAdminAuditDeadlineTick } from "@/components/admin/AdminAuditDeadlineTickProvider";

const PILL = "inline-flex max-w-full items-center whitespace-nowrap rounded-full px-3 py-1.5";

export function AdminAuditSlaOrderBanner({
  createdUnixSec,
  hidden = false,
  inactiveLabel,
  windowMs = AUDIT_PREPARATION_DEADLINE_MS,
  variant = "block",
}: {
  /** 03.12: «pill» - viena rinda pasūtījuma augšas 1. rindas labajā pusē (datorā); «block» - pilna platuma josla. */
  variant?: "block" | "pill";
  /** Termiņa garums (ms): audits 48 h, dīlera dati 24 h. */
  windowMs?: number;
  createdUnixSec: number;
  hidden?: boolean;
  /** 20.11 audits: atmaksāts / zaudēts strīds - termiņa vietā šis statuss (kā sarakstā). */
  inactiveLabel?: string;
}) {
  const tick = useAdminAuditDeadlineTick();
  void tick;
  if (inactiveLabel) {
    return (
      <p className={`${variant === "pill" ? PILL : "mb-3 rounded-lg px-3 py-2 leading-snug"} border border-slate-200/90 bg-slate-50 text-[12px] font-semibold text-slate-700`} role="status" data-testid="order-deadline-inactive">
        {inactiveLabel}
      </p>
    );
  }
  if (hidden || !Number.isFinite(createdUnixSec) || createdUnixSec <= 0) return null;
  const { label, status } = formatAuditDeadlineRemaining(createdUnixSec, Date.now(), windowMs);
  const hours = `${Math.round(windowMs / 3_600_000)} h`;
  if (status !== "urgent" && status !== "overdue") return null;
  const overdue = status === "overdue";
  return (
    <p
      className={`${variant === "pill" ? PILL : "mb-3 rounded-lg px-3 py-2 leading-snug"} border text-[12px] font-semibold ${
        overdue
          ? "border-red-200/90 bg-red-50 text-red-950"
          : "border-amber-200/90 bg-amber-50 text-amber-950"
      }`}
      role="status"
    >
      {overdue
        ? label === "Termiņš beidzies"
          ? `${hours} termiņš beidzies.`
          : `${hours} termiņš: ${label.charAt(0).toLowerCase()}${label.slice(1)}.`
        : `${hours} termiņš: atlikušas ${label}.`}
    </p>
  );
}
