"use client";

/** «Kas traucē»: viena rinda pasūtījumā, atver lapu no apakšas. Pieskāriens kritērijam tikai atver tā labošanu. */

import { useState } from "react";
import { Gh, Grp, Row, Sheet } from "@/components/admin/ios/ui";
import type { IrissKasTrauceResult } from "@/lib/iriss-kas-traucet";
import { IRISS_NEDER_REASON_LV } from "@/lib/iriss-neder-iemesli";
import { IRISS_DISMISS_REASONS, type IrissDismissReason } from "@/lib/iriss-listings-dismiss";
import type { IrissOrderSection } from "@/lib/iriss-order-tiles";

const days = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? `${n} diena` : `${n} dienas`);

/** Rindas labā vērtība: lielākais ieguvums vai godīgs iemesls, kāpēc tā nav. */
export function kasTrauceValue(view: IrissKasTrauceResult, loading: boolean): string | null {
  if (loading) return "Ielādē";
  if (!view.enough) return "Par maz datu";
  return view.rows[0] ? `+${view.rows[0].gain}` : "Nekas";
}

export function KasTraucet({ view, loading, onOpen }: { view: IrissKasTrauceResult; loading: boolean; onOpen: (section: IrissOrderSection, field: string, id: string) => void }) {
  const [open, setOpen] = useState(false);
  if (view.total === 0 && !loading) return null;
  return (
    <>
      <Row tt="Kas traucē" val={kasTrauceValue(view, loading)} chv={!loading} onClick={loading ? undefined : () => setOpen(true)} data="kas-traucet" />
      <Sheet open={open} title="Kas traucē" onClose={() => setOpen(false)}>
        <Grp>
          <Row tt="Atbilst tagad" val={view.now} data="kas-traucet-tagad" />
        </Grp>
        {view.enough && view.rows.length > 0 ? (
          <>
            <Gh>Klāt, ja maina</Gh>
            <Grp>
              {view.rows.map((r) => (
                <Row
                  key={r.label}
                  tt={r.label}
                  val={`+${r.gain}`}
                  chv
                  data={`kas-traucet-${r.id}`}
                  onClick={() => {
                    setOpen(false);
                    onOpen(r.section, r.field, "");
                  }}
                />
              ))}
            </Grp>
          </>
        ) : null}
        <Grp>
          {!view.enough ? <Row tt="Par maz datu secinājumiem" data="kas-traucet-maz" /> : view.rows.length === 0 ? <Row tt="Nekas netraucē" data="kas-traucet-nekas" /> : null}
          <Row tt="Dati" val={`${view.total} auto, ${view.days ? days(view.days) : "bez datuma"}`} data="kas-traucet-dati" />
        </Grp>
      </Sheet>
    </>
  );
}

/** Pēc «Neder»: pieci īsie iemesli. Aizvēršana iemeslu izlaiž, noraidīšana jau notikusi. */
export function NederReasonSheet({ open, current, onPick, onUndo, onClose }: { open: boolean; current: IrissDismissReason | null; onPick: (reason: IrissDismissReason | "") => void; onUndo: () => void; onClose: () => void }) {
  return (
    <Sheet open={open} title="Kāpēc neder?" onClose={onClose} left="Izlaist">
      <Grp>
        {IRISS_DISMISS_REASONS.map((x) => (
          <Row key={x} tt={IRISS_NEDER_REASON_LV[x]} ck={current === x} data={`neder-${x}`} onClick={() => (current === x ? onPick("") : onPick(x))} />
        ))}
      </Grp>
      <Grp>
        <Row act tt="Atsaukt" onClick={onUndo} data="neder-atsaukt" />
      </Grp>
    </Sheet>
  );
}
