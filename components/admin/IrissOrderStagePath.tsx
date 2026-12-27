"use client";

import { Gh, Grp, Row, SwitchRow, cx } from "@/components/admin/ios/ui";
import { TextField } from "@/components/admin/iriss-order/fields";
import o from "@/components/admin/iriss-order/order.module.css";
import {
  IRISS_ORDER_PATH_STAGES,
  IRISS_ORDER_STAGE_LV,
  type IrissOrderStage,
  type IrissOrderStageSignals,
  type IrissPasutijumsRecord,
  isIrissPasutijumsSearchOn,
} from "@/lib/iriss-pasutijumi-types";
import { irissOrderAdvanceReceived, irissOrderStage, irissOrderStageIsAuto, irissOrderStageSource } from "@/lib/iriss-order-stage";
import { irissOrderRoomStamp, irissOrderRoomStatusLabel } from "@/lib/iriss-order-room";
import { formatIrissAdvanceShortDate } from "@/lib/iriss-advance";

type Props = { rec: IrissPasutijumsRecord; signals?: IrissOrderStageSignals | null; onChange: (stage: IrissOrderStage) => void };

function stageState(rec: IrissPasutijumsRecord, signals?: IrissOrderStageSignals | null) {
  const stage = irissOrderStage(rec, signals);
  return { stage, idx: (IRISS_ORDER_PATH_STAGES as readonly string[]).indexOf(stage), auto: irissOrderStageIsAuto(rec, signals) };
}

/** Posma avots zem joslas: «AUTO, PD-0017 · 19.11», «Neaktīvs, iemesls». Ar roku liktam «Meklējam» - nekas. */
export function irissStageNote(rec: IrissPasutijumsRecord, signals?: IrissOrderStageSignals | null): string {
  const { stage, auto } = stageState(rec, signals);
  if (stage === "inactive") return ["Neaktīvs", (rec.inactiveReason ?? "").trim()].filter(Boolean).join(", ");
  if (stage === "searching" && !auto) return "";
  return [auto ? "AUTO" : "", irissOrderStageSource(stage, rec, signals)].filter(Boolean).join(", ");
}

/** P5 posmu josla (makets 23.12): 5 posmi, pieskāriens = maiņa ar roku. «Neaktīvs» ir «···» un «Statuss un vēsture». */
export function IrissOrderStageBar({ rec, signals, onChange }: Props) {
  const { stage, idx } = stageState(rec, signals);
  const note = irissStageNote(rec, signals);
  return (
    <div data-iriss-stage-path={stage}>
      <div className={o.stages} role="group" aria-label="Pasūtījuma posms">
        {IRISS_ORDER_PATH_STAGES.map((s, i) => (
          <button
            key={s}
            type="button"
            aria-current={i === idx ? "step" : undefined}
            className={cx(o.stage, i <= idx && o.stageDone, i === idx && o.stageCur)}
            onClick={() => s !== stage && onChange(s)}
          >
            {IRISS_ORDER_STAGE_LV[s]}
          </button>
        ))}
      </div>
      {note ? <p className={o.stageNote}>{note}</p> : null}
    </div>
  );
}

/** Sadaļa «Statuss un vēsture»: posmi ar avotiem, Neaktīvs ar iemeslu, meklēšanas slēdzis, statusa vēsture. */
export function IrissOrderStatusFields({
  rec,
  signals,
  onChange,
  onInactiveReason,
  onSetSearch,
}: Props & { onInactiveReason: (value: string) => void; onSetSearch: (on: boolean) => void }) {
  const { stage, idx, auto } = stageState(rec, signals);
  const history = [...(rec.statusHistory ?? [])].reverse();
  const paid = rec.advance?.paidAt ? formatIrissAdvanceShortDate(rec.advance.paidAt) : "";
  return (
    <>
      <Grp>
        {IRISS_ORDER_PATH_STAGES.map((s, i) => (
          <Row
            key={s}
            tt={IRISS_ORDER_STAGE_LV[s]}
            sb={[i === idx && auto ? "AUTO" : "", i <= idx ? irissOrderStageSource(s, rec, signals) : ""].filter(Boolean).join(", ")}
            ck={i === idx}
            onClick={() => s !== stage && onChange(s)}
          />
        ))}
        <Row tt="Neaktīvs" ck={stage === "inactive"} onClick={() => stage !== "inactive" && onChange("inactive")} />
        {rec.listStatus === "inactive" ? <TextField label="Neaktīvs iemesls" value={rec.inactiveReason ?? ""} onChange={onInactiveReason} /> : null}
      </Grp>
      <Grp>
        {stage === "reserved" ? <Row tt="Avanss" val={irissOrderAdvanceReceived(rec) ? `Saņemts ${paid}`.trim() : "Nav saņemts"} /> : null}
        <SwitchRow label="Meklēt jaunus sludinājumus" checked={isIrissPasutijumsSearchOn(rec)} onChange={onSetSearch} />
      </Grp>
      <Gh>Vēsture</Gh>
      <Grp>
        {history.length === 0 ? <Row tt="Statusa maiņas vēl nav" /> : null}
        {history.slice(0, 8).map((entry) => (
          <Row
            key={`${entry.at}-${entry.from}-${entry.to}`}
            tt={`${entry.stage ? IRISS_ORDER_STAGE_LV[entry.stage] : irissOrderRoomStatusLabel(entry.to)}${entry.reason ? ` (${entry.reason})` : ""}`}
            sb={[irissOrderRoomStamp(entry.at), entry.by && entry.by !== "operators" ? entry.by : "", entry.from ? `no ${irissOrderRoomStatusLabel(entry.from)}` : ""].filter(Boolean).join(", ")}
          />
        ))}
      </Grp>
    </>
  );
}
