"use client";

import { useMemo, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  attachCitiesToCountrySegments,
  buildCountryTimelineSegments,
  countryTimelineCitiesLabel,
  countryTimelineSegmentWeights,
} from "@/lib/admin-pro-overview-bars";
import { buildCountryTimeline } from "@/lib/vehicle-country-timeline";
import { collectWorkspaceCityEvidence } from "@/lib/workspace-country-timeline";
import { buildVehicleLifecycleEvents, lifecycleCountryTimelineEntries } from "@/lib/vehicle-lifecycle-timeline";
import { lifecycleInputFromWorkspaceBlocks } from "@/lib/lifecycle-input-from-blocks";
import { AdminClipboardButton } from "@/components/admin/AdminClipboardButton";
import { AdminVinCopyButton } from "@/components/admin/AdminVinClipboardAndLinks";

const SEGMENT_SHADES = ["#1d1d1f", "#48484a", "#6e6e73", "#8e8e93", "#aeaeb2"] as const;

export type AdminOrderCountryTimelineStripProps = {
  sourceBlocks: WorkspaceSourceBlocks;
  /** VIN galvenes rindā (29.11, makets A). Ja nav padots - VIN bloku nerāda. */
  vin?: string;
  /** Reģistrācijas numurs no CSDD. */
  plate?: string;
  /** Sludinājuma saite (SS.LV poga). */
  listingHref?: string | null;
  /** Aizpildījuma progress 0-100. Ja nav padots - progresu nerāda. */
  progressPct?: number;
  onVinCopied?: () => void;
  /** Papildu elementi VIN grupā (WhatsApp ikona, «OK» pēc kopēšanas). */
  idExtra?: ReactNode;
  /** 03.12 (audita 1. punkts A): kompakta josla citās cilnēs (bez valstu joslas); pilnā tikai PĀRSKATS. */
  compact?: boolean;
  /** Kompaktajā režīmā zem galvenes tajā pašā kartītē (VIN SCAN avotu josla). */
  footer?: ReactNode;
};

/** Valstu laika josla no jau ievadītajiem avotiem + VIN / Reģ. nr. / progress galvenē (makets A, 29.11). */
export function AdminOrderCountryTimelineStrip({
  sourceBlocks,
  vin,
  plate,
  listingHref,
  progressPct,
  onVinCopied,
  idExtra,
  compact = false,
  footer,
}: AdminOrderCountryTimelineStripProps) {
  const segments = useMemo(
    () =>
      // 03.12 (variants A): zem gadiem - pilsētas no notikumu vietām (līdz 2, pārējās «+N»).
      attachCitiesToCountrySegments(
        // 04.12: valstu posmi no tās pašas ķēdes kā PDF «Vēstures kopsavilkums» - serviss citā valstī posmu nerada.
        buildCountryTimelineSegments(
          buildCountryTimeline(
            lifecycleCountryTimelineEntries(
              buildVehicleLifecycleEvents(lifecycleInputFromWorkspaceBlocks(sourceBlocks, listingHref ?? null)),
            ),
          ),
        ),
        collectWorkspaceCityEvidence(sourceBlocks),
      ),
    [sourceBlocks, listingHref],
  );
  const weights = useMemo(() => countryTimelineSegmentWeights(segments), [segments]);
  const showIds = vin !== undefined;
  const vinValue = (vin ?? "").trim();
  const plateValue = (plate ?? "").trim();
  const pct = progressPct === undefined ? null : Math.max(0, Math.min(100, Math.round(progressPct)));

  return (
    <section
      className={`provin-timeline-strip${compact ? " provin-timeline-strip--compact" : ""}`}
      aria-label="Laika josla, visi avoti"
      data-timeline-compact={compact ? "1" : undefined}
    >
      <div className="provin-timeline-head">
        <p className="provin-timeline-label">Laika josla · visi avoti</p>
        <span className="provin-timeline-spacer" aria-hidden />
        {showIds ? (
          <div className="provin-timeline-ids">
            <span className="provin-timeline-grp">
              <span
                className={`provin-timeline-vin${vinValue ? "" : " provin-timeline-vin--empty"}`}
                title="VIN"
              >
                {vinValue || "- VIN -"}
              </span>
              {vinValue ? <AdminVinCopyButton value={vinValue} onCopied={onVinCopied} /> : null}
              {listingHref ? (
                <a
                  href={listingHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="provin-timeline-ss"
                  title={listingHref}
                >
                  <ExternalLink className="h-[11px] w-[11px]" strokeWidth={2.4} aria-hidden />
                  ss.lv
                </a>
              ) : null}
            </span>
            <span className="provin-timeline-sep" aria-hidden />
            <span className="provin-timeline-grp" title="Reģistrācijas numurs no CSDD">
              <span className="provin-timeline-k">Reģ. nr.</span>
              <span className={`provin-timeline-vin${plateValue ? "" : " provin-timeline-vin--empty"}`}>
                {plateValue || "-"}
              </span>
              <AdminClipboardButton
                value={plateValue}
                titleReady="Kopēt reģistrācijas numuru"
                titleCopied="Kopēts"
                ariaReady="Kopēt reģistrācijas numuru starpliktuvē"
                ariaCopied="Reģistrācijas numurs nokopēts"
              />
            </span>
            {idExtra}
          </div>
        ) : null}
        {pct !== null ? (
          <>
            {showIds ? <span className="provin-timeline-sep provin-timeline-sep--pct" aria-hidden /> : null}
            <span className="provin-timeline-grp provin-timeline-progress">
              <span
                className="provin-timeline-mini"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Aizpildījuma progress"
              >
                <i style={{ width: `${pct}%` }} />
              </span>
              <span className="provin-timeline-pct">{pct}%</span>
            </span>
          </>
        ) : null}
      </div>
      {compact ? (
        footer ? <div className="provin-timeline-footer amx amx-src">{footer}</div> : null
      ) : segments.length === 0 ? (
        <p className="provin-timeline-empty">Avotos vēl nav datumu ar valsti.</p>
      ) : (
        <div className="provin-timeline-track">
          {segments.map((s, i) => {
            const cities = countryTimelineCitiesLabel(s.cities);
            const all = (s.cities ?? []).join(", ");
            return (
            <div
              key={`${s.country}-${s.startMs}`}
              className="provin-timeline-seg"
              style={{ flexGrow: weights[i] ?? 1 }}
              title={`${s.country}: ${s.yearLabel}${all ? ` · ${all}` : ""}`}
            >
              <span
                className="provin-timeline-bar"
                style={{ background: SEGMENT_SHADES[Math.min(i, SEGMENT_SHADES.length - 1)] }}
                aria-hidden
              />
              <span className="provin-timeline-text">
                <span className="provin-timeline-country">{s.country}</span>
                <span className="provin-timeline-years">{s.yearLabel}</span>
              </span>
              {cities ? (
                <span className="provin-timeline-cities" data-testid="timeline-cities">
                  {cities}
                </span>
              ) : null}
            </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
