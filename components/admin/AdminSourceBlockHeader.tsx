"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SourceBlockKey } from "@/lib/admin-source-blocks";
import { adminSourceBlockLabel, adminSourceBlockPhoneLabel, SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS, SOURCE_BLOCK_EXTERNAL_URL, type VinRegistryBlockState } from "@/lib/admin-source-blocks";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import { useAdminVinHandoff } from "@/components/admin/AdminVinHandoffContext";
import { SOURCE_BLOCK_LUCIDE } from "@/lib/admin-lucide-registry";
import { companionSourceOpensForBlock, resolveSourceBlockExternalOpen } from "@/lib/admin-vin-urls";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { TRAFFIC_HEADER_STRIP_CLASS } from "@/lib/admin-block-traffic-status";
import type { AutoIngestChip } from "@/lib/admin-auto-ingest";
import { AmxStatusDot, type AmxDotTone } from "@/components/admin/mobile/AdminMobileGlass";
import "@/components/admin/mobile/order-sources-glass.css";

const AutoIngestChipCtx = createContext<Partial<Record<string, AutoIngestChip>>>({});

export function AdminAutoIngestChipProvider({
  chips,
  children,
}: {
  chips: Partial<Record<string, AutoIngestChip>>;
  children: ReactNode;
}) {
  return <AutoIngestChipCtx.Provider value={chips}>{children}</AutoIngestChipCtx.Provider>;
}

const INGEST_CHIP_TONE: Record<AutoIngestChip["tone"], string> = {
  no_data: "bg-orange-50 text-orange-700 border-orange-200",
  failed: "bg-rose-50 text-rose-700 border-rose-200",
};

function ExternalLinkIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

/**
 * Telefona avotu saraksta statuss labajā pusē: punkts + teksts čipā (23.11 - skaidri atšķirams).
 * «Ielasīts» - zaļš, «Daļēji» - oranžs, «Nav datu» / «Kļūda» - sarkans (Nila likums), «Nav ielasīts» - pelēks.
 */
export function sourceBlockPhoneStatus(
  trafficFillLevel: TrafficFillLevel | undefined,
  ingestChip: AutoIngestChip | undefined,
): { label: string; tone: AmxDotTone } | null {
  if (ingestChip?.tone === "failed") return { label: "Kļūda", tone: "err" };
  if (ingestChip?.tone === "no_data") return { label: "Nav datu", tone: "err" };
  if (trafficFillLevel === "complete") return { label: "Ielasīts", tone: "ok" };
  if (trafficFillLevel === "partial") return { label: "Daļēji", tone: "warn" };
  if (trafficFillLevel === "empty") return { label: "Nav ielasīts", tone: "muted" };
  return null;
}

type Props = {
  blockKey: SourceBlockKey;
  className?: string;
  trafficFillLevel?: TrafficFillLevel;
  /** car.info bloks: nosaukums pēc datu valsts, ne vienmēr «ZVIEDRIJAS REĢISTRI». */
  carinfo?: VinRegistryBlockState;
  /** Testiem: piespiedu telefona skats. */
  phone?: boolean;
};

export function AdminSourceBlockHeader({ blockKey, className = "mb-2", trafficFillLevel, carinfo, phone: phoneProp }: Props) {
  const ingestChip = useContext(AutoIngestChipCtx)[blockKey];
  const labelBlocks = carinfo ? { carinfo } : null;
  const label = adminSourceBlockLabel(blockKey, labelBlocks);
  const vin = useAdminVinHandoff()?.vin ?? "";
  const vinAware =
    blockKey === "autodna" ||
    blockKey === "carvertical" ||
    blockKey === "auto_records" ||
    blockKey === "carinfo"
      ? resolveSourceBlockExternalOpen(blockKey, vin)
      : null;
  const href = vinAware?.href ?? SOURCE_BLOCK_EXTERNAL_URL[blockKey];
  const handoffVin = vinAware?.handoffVin ?? null;
  const Icon = SOURCE_BLOCK_LUCIDE[blockKey];

  const companions =
    blockKey === "autodna" ||
    blockKey === "carvertical" ||
    blockKey === "auto_records" ||
    blockKey === "carinfo"
      ? companionSourceOpensForBlock(blockKey, vin)
      : [];

  const phoneHook = useAdminIsPhone();
  const phone = phoneProp ?? phoneHook;
  const phoneStatus = phone ? sourceBlockPhoneStatus(trafficFillLevel, ingestChip) : null;
  const openCompanions = () => {
    for (const extra of companions) {
      window.open(extra.href, "_blank", "noopener,noreferrer");
    }
  };

  // Telefonā nosaukums izvērš avotu turpat (bloka galvenes klikšķis); ārējo avotu atver atsevišķa ↗ poga.
  // Agrāk viss nosaukums bija saite: pieskāriens atvēra citu lapu, un izvērst varēja tikai šaurā bultiņa.
  const phoneRow = (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span className={`provin-source-title inline-flex min-w-0 flex-1 items-center gap-2 font-medium uppercase tracking-wide ${SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS} text-slate-600`}>
        <AdminProvinLucide icon={Icon} />
        <span className="min-w-0 truncate whitespace-nowrap">{adminSourceBlockPhoneLabel(blockKey, labelBlocks)}</span>
      </span>
      {/* Statuss + ↗ kopā: ja garš nosaukums («Nīderlande») neietilpst, abi pāriet nākamajā rindā (order-sources-glass.css). */}
      <span className="inline-flex shrink-0 items-center gap-2" data-source-head-tail>
      {phoneStatus ? (
        <span className="amx inline-flex shrink-0" data-source-status={phoneStatus.tone} title={ingestChip?.label}>
          <AmxStatusDot tone={phoneStatus.tone}>{phoneStatus.label}</AmxStatusDot>
        </span>
      ) : null}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${label} - atvērt avotu jaunā cilnē`}
        data-provin-handoff-vin={handoffVin || undefined}
        onClick={openCompanions}
        className="-my-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 active:bg-slate-200/50"
      >
        <ExternalLinkIcon className="shrink-0" />
      </a>
      </span>
    </div>
  );

  const row = phone ? phoneRow : (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} - atvērt avotu jaunā cilnē`}
      data-provin-handoff-vin={handoffVin || undefined}
      onClick={openCompanions}
      className={`provin-source-title inline-flex max-w-full flex-1 items-center gap-2 font-medium uppercase tracking-wide underline-offset-2 transition hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-provin-accent)] focus-visible:ring-offset-1 ${SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS} text-slate-600`}
    >
      <AdminProvinLucide icon={Icon} />
      <span>{label}</span>
      <ExternalLinkIcon className="shrink-0 opacity-45 text-slate-500" />
      {ingestChip ? (
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal ${INGEST_CHIP_TONE[ingestChip.tone]}`}
        >
          {ingestChip.label}
        </span>
      ) : null}
    </a>
  );

  // Telefonā krāsainās malas vietā - statuss labajā pusē.
  if (trafficFillLevel && !phone) {
    return (
      <div className={`mb-2 overflow-hidden rounded-t-lg ${TRAFFIC_HEADER_STRIP_CLASS[trafficFillLevel]}`}>
        <div className={`px-1.5 py-1 ${className}`}>{row}</div>
      </div>
    );
  }

  return <div className={className}>{row}</div>;
}
