import type { ReactNode } from "react";

/**
 * Vienotais PRO admin statusa stils (Nils 03.12): teksts vienmēr neitrāls (melns), krāsa tikai mazā punktā
 * un maigā fonā. OK = tikai zaļš punkts; uzmanība = dzintara punkts + maigs dzintara fons;
 * nopietni = sarkans punkts + maigs sarkans fons (tikai patiesi kritiskam vai datu trūkumam).
 * Nekādu pilnu spilgtu šūnu un krāsainu burtu.
 */
export type AdminStatusTone = "ok" | "warn" | "alert" | "neutral";

const DOT_CLASS: Record<AdminStatusTone, string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  alert: "bg-red-600",
  neutral: "",
};

const TINT_CLASS: Record<AdminStatusTone, string> = {
  ok: "",
  warn: "bg-amber-500/15",
  alert: "bg-red-500/10",
  neutral: "",
};

/** Maigais fons tabulas šūnai / rindai (OK un neitrāls - bez fona). */
export function adminStatusTintClass(tone: AdminStatusTone): string {
  return TINT_CLASS[tone];
}

/** Neitrāls teksts ar mazu krāsainu punktu priekšā. Neitrālam tonim punkta nav. */
export function AdminStatusDot({ tone, children }: { tone: AdminStatusTone; children: ReactNode }) {
  if (tone === "neutral") return <>{children}</>;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 align-baseline" data-admin-status={tone}>
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[tone]}`} />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/** Statusa birka: punkts + maigs fons (uzmanībai / nopietnam). Teksts neitrāls. */
export function AdminStatusPill({ tone, children, className = "" }: { tone: AdminStatusTone; children: ReactNode; className?: string }) {
  const tint = TINT_CLASS[tone];
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded px-1.5 py-px text-[12px] font-medium text-[var(--color-apple-text)] ${tint} ${className}`.trim()}
      data-admin-status={tone}
    >
      {tone !== "neutral" ? <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[tone]}`} /> : null}
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/** Tabulas šūna ar statusu: neitrāls teksts + punkts; uzmanībai/nopietnam maigs fons. */
export function AdminStatusCell({ tone, children, className = "" }: { tone: AdminStatusTone; children: ReactNode; className?: string }) {
  return (
    <td className={`${className} ${TINT_CLASS[tone]}`.trim()}>
      <AdminStatusDot tone={tone}>{children}</AdminStatusDot>
    </td>
  );
}
