import { WAYBILL_ROUTE_MAX } from "@/lib/iriss-waybill-create";
import { buildWaybillMobilePayload, initialWaybillMobileForm, type WaybillMobileCar } from "@/lib/iriss-waybill-mobile-form";
import { clampHours } from "@/lib/iriss-waybill-ios";
import type { SubmitBody } from "./useWaybillDesk";

export type IosAddress = { text: string; kavId: string; street?: string; houseName: string; houseNo: string };
export type IosForm = {
  plate: string;
  src: "list" | "other";
  car: WaybillMobileCar | null;
  model: { text: string; makeId?: string; modelId?: string } | null;
  /** null = noklusējums (Rīgas iela 75, Tukums). */
  addr: IosAddress | null;
  /** null = noklusējums no kataloga; "" = bez CSDD nodaļas. */
  officeId: string | null;
  officeName: string;
  rep: string;
  repId: string;
  hours: number;
  note: string;
};

export function newIosForm(plate: string, opts: { car?: WaybillMobileCar | null; hours?: number } = {}): IosForm {
  return {
    plate,
    src: "list",
    car: opts.car ?? null,
    model: null,
    addr: null,
    officeId: null,
    officeName: "",
    rep: "",
    repId: "",
    hours: clampHours(opts.hours ?? 48),
    note: "",
  };
}

/** Auto no saraksta, pieņemts tirdzniecībā: pavadzīme no akta (tikai laiks un pārstāvis). */
export const formTradeAct = (f: IosForm): boolean => f.src === "list" && f.car?.accepted === true;
export const formHasAuto = (f: IosForm): boolean => (f.src === "list" ? Boolean(f.car) : Boolean(f.model?.text.trim()));
/** Adrese, nodaļa un pārstāvis ir tikai «Cits auto» un nepieņemtam auto no saraksta. */
export const formShowsRoute = (f: IosForm): boolean => !formTradeAct(f);

export function buildIosPayload(f: IosForm, defaults: { csddOfficeId: string }): { ok: true; body: SubmitBody } | { ok: false; error: string } {
  const other = f.src === "other";
  const built = buildWaybillMobilePayload({
    ...initialWaybillMobileForm(f.plate),
    plateTouched: true,
    plate: f.plate,
    car: other ? null : f.car,
    manual: other,
    autoChoice: other ? "manual" : "list",
    manualBrandModel: other ? (f.model?.text ?? "") : "",
    hoursPreset: f.hours,
    comment: f.note,
    from: !formTradeAct(f) && f.addr ? "other" : "tukums",
    fromAddress: f.addr ? f.addr.text.slice(0, WAYBILL_ROUTE_MAX) : "",
    representative: formTradeAct(f) ? f.rep : "",
  });
  if (!built.ok) return built;
  const body: SubmitBody = { ...built.payload };
  if (!formTradeAct(f)) {
    if (other && f.model?.makeId && f.model.modelId) body.csddModel = { makeId: f.model.makeId, modelId: f.model.modelId };
    if (f.addr?.kavId) {
      body.address = { kavId: f.addr.kavId, ...(f.addr.street ? { street: f.addr.street } : {}), houseName: f.addr.houseName, houseNo: f.addr.houseNo };
      // Ar adresi nodaļa ir obligāta (arī tukša).
      body.csddOfficeId = f.officeId ?? defaults.csddOfficeId;
    } else if (f.officeId !== null) body.csddOfficeId = f.officeId;
    if (f.repId) body.csddRepresentativeId = f.repId;
  }
  return { ok: true, body };
}
