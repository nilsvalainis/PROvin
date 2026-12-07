import type { IrissDealerPlate } from "@/lib/iriss-waybill-dealer-plates";

export type CsddActiveWaybill = {
  waybillNo: string;
  validUntil: string;
  brandModel: string;
};

export type CsddPlateEntry = {
  plate: IrissDealerPlate;
  /** Nolasījums izdevās (ja nē - active tukšs un tiek ņemts iepriekšējais). */
  ok: boolean;
  checkedAt: string;
  active: CsddActiveWaybill[];
  error: string;
};

export type CsddPlatesDoc = {
  version: 1;
  updatedAt: string;
  plates: CsddPlateEntry[];
};