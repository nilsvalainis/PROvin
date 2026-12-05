"use client";

import { AD_CHANNEL_LABELS_LV, isAdChannel } from "@/lib/ad-attribution";
import type { AdminOrderDetailClientModel } from "@/lib/admin-order-detail-client-model";

export function AdminOrderAttributionLines({
  attribution,
}: {
  attribution?: AdminOrderDetailClientModel["attribution"];
}) {
  if (!attribution) {
    return (
      <p className="px-0.5 text-[11px] text-[var(--color-provin-muted)]">
        Reklāmas avots: <span className="font-medium text-[var(--color-apple-text)]">nav datu</span>
        <span className="ml-1.5 text-[10px]">(tikai jaunie pasūtījumi pēc piekrišanas)</span>
      </p>
    );
  }
  const channelLabel =
    attribution.channel && isAdChannel(attribution.channel)
      ? AD_CHANNEL_LABELS_LV[attribution.channel]
      : attribution.channel || "nav datu";
  return (
    <div className="space-y-0.5 px-0.5 text-[11px] text-[var(--color-provin-muted)]">
      <p>
        Reklāmas avots: <span className="font-medium text-[var(--color-apple-text)]">{channelLabel}</span>
        {attribution.campaign ? ` · kampaņa ${attribution.campaign}` : ""}
        {attribution.term ? ` · atslēgvārds ${attribution.term}` : ""}
        {attribution.content ? ` · Reklāma (utm_content) ${attribution.content}` : ""}
      </p>
      <p className="break-all">Pirmā lapa: {attribution.firstLanding || "nav datu"}</p>
      <p className="break-all">
        Pēdējā lapa: {attribution.lastLanding || attribution.landing || "nav datu"}
      </p>
    </div>
  );
}