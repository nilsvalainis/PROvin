"use client";

/**
 * Dīlera pasūtījums telefonā: «Signāli» un «+ Extra» kā pilna platuma rindas pašā dīlera blokā (Nils 03.12:
 * «telefonā neredzu signālus»). Iepriekš tie bija tikai apakšējā doka «PDF» lapā zem dīlera PDF.
 * Tas pats redaktors un tie paši dati kā datora kājenē (`AdminDealerSignalsMenu`) - atšķiras tikai ietvars (lapa no apakšas).
 */

import { useMemo, useState } from "react";
import { AdminMobileSheet } from "@/components/admin/mobile/AdminMobileChrome";
import { AmxCard, AmxIcon } from "@/components/admin/mobile/AdminMobileGlass";
import {
  DealerSignalsCountBadge,
  DealerSignalsEditor,
  dealerSignalsEditorView,
  dealerSignalsReportTranslate,
} from "@/components/admin/AdminDealerSignalsMenu";
import { DealerExtraList } from "@/components/admin/AdminDealerExtraMenu";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  dealerSignalsActiveCount,
  regenerateDealerSignalsFromData,
  type DealerSignalsDetected,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import type { DealerExtraAvailability, DealerExtraKey } from "@/lib/dealer-pdf-extra";

export type MobileDealerSignalsBridge = {
  state: DealerSignalsState | null;
  onChange: (next: DealerSignalsState) => void;
  detect: () => DealerSignalsDetected;
  previewLang: ClientReportLang;
  extra: readonly DealerExtraKey[];
  onExtraChange: (next: DealerExtraKey[]) => void;
  getExtraItems: (selected: readonly DealerExtraKey[]) => DealerExtraAvailability[];
};

/** Prezentācija (bez stāvokļa) - testējama ar SSR. */
export function MobileDealerSignalsRowsView({
  signalsCount,
  extraCount,
  onOpenSignals,
  onOpenExtra,
}: {
  signalsCount: number;
  extraCount: number;
  onOpenSignals: () => void;
  onOpenExtra: () => void;
}) {
  const active = signalsCount > 0;
  return (
    <AmxCard className="overflow-hidden">
      <button
        type="button"
        data-mobile-dealer-signals-row
        data-dealer-signals-active={active ? "true" : "false"}
        className={`amx-row w-full text-left text-[15px] ${active ? "amx-row--signals-on" : ""}`}
        onClick={onOpenSignals}
      >
        <span className="min-w-0 flex-1 font-semibold">Signāli</span>
        {active ? (
          <DealerSignalsCountBadge count={signalsCount} touch />
        ) : (
          <span className="amx-mut text-[14px]">Nav PDF</span>
        )}
        <AmxIcon name="chev" className="h-5 w-5 shrink-0" />
      </button>
      <button
        type="button"
        data-mobile-dealer-extra-row
        className="amx-row w-full text-left text-[15px]"
        onClick={onOpenExtra}
      >
        <span className="min-w-0 flex-1 font-semibold">+ Extra</span>
        <span className="amx-mut tabular-nums text-[14px]">{extraCount > 0 ? `${extraCount} PDF` : "Nav"}</span>
        <AmxIcon name="chev" className="h-5 w-5 shrink-0 text-[var(--amx-soft)]" />
      </button>
    </AmxCard>
  );
}

export function MobileDealerSignalsRows({ sessionId, bridge }: { sessionId: string; bridge: MobileDealerSignalsBridge }) {
  const [sheet, setSheet] = useState<null | "signals" | "extra">(null);
  const translate = useMemo(() => dealerSignalsReportTranslate(sessionId), [sessionId]);
  // Efektīvais stāvoklis (noklusējums ieslēgts + auto ķekši) - tāpat kā datora pogā (Nils 29.11).
  const view = useMemo(() => dealerSignalsEditorView(bridge.state, bridge.detect), [bridge.state, bridge.detect]);
  const count = dealerSignalsActiveCount(view);
  const extraItems = useMemo(
    () => (sheet === "extra" ? bridge.getExtraItems(bridge.extra) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheet, bridge.extra],
  );
  return (
    <>
      <MobileDealerSignalsRowsView
        signalsCount={count}
        extraCount={bridge.extra.length}
        onOpenSignals={() => setSheet("signals")}
        onOpenExtra={() => setSheet("extra")}
      />
      <AdminMobileSheet open={sheet === "signals"} title="Signāli" subtitle="Dīlera PDF" onClose={() => setSheet(null)}>
        {sheet === "signals" ? (
          <div className="pb-4" data-mobile-dealer-signals-sheet>
            <DealerSignalsEditor
              size="touch"
              state={view}
              previewLang={bridge.previewLang}
              translate={translate}
              onChange={bridge.onChange}
              onRegenerate={() => {
                const r = regenerateDealerSignalsFromData(view, bridge.detect());
                bridge.onChange(r.state);
                return r.notice;
              }}
            />
          </div>
        ) : null}
      </AdminMobileSheet>
      <AdminMobileSheet open={sheet === "extra"} title="+ Extra" subtitle="Dīlera PDF" onClose={() => setSheet(null)}>
        {sheet === "extra" ? (
          <div className="pb-4" data-mobile-dealer-extra-sheet>
            <DealerExtraList
              size="touch"
              items={extraItems}
              selected={bridge.extra}
              onToggle={(key, on) => {
                const set = new Set(bridge.extra);
                if (on) set.add(key);
                else set.delete(key);
                bridge.onExtraChange([...set]);
              }}
            />
          </div>
        ) : null}
      </AdminMobileSheet>
    </>
  );
}
