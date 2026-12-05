/** CSDD tirdzniecības numuru allowlist (bez aizņemtības / CSDD sinhronizācijas). */

export const IRISS_DEALER_PLATES = ["B193-7", "B762-7", "B192-7"] as const;
export type IrissDealerPlate = (typeof IRISS_DEALER_PLATES)[number];

export type IrissDealerPlateMeta = {
  owner: string;
  bottomText: string;
};

export const IRISS_DEALER_PLATE_META: Record<IrissDealerPlate, IrissDealerPlateMeta> = {
  "B193-7": { owner: "SIA ĪRISS", bottomText: "SIA ĪRISS" },
  "B762-7": { owner: "SIA ĪRISS", bottomText: "SIA ĪRISS" },
  "B192-7": { owner: "SIA Dzintarzeme Auto", bottomText: "Dzintarzeme auto" },
};

export function compactDealerPlate(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function displayDealerPlate(raw: string): IrissDealerPlate | "" {
  const compact = compactDealerPlate(raw);
  if (!compact) return "";
  return IRISS_DEALER_PLATES.find((plate) => compactDealerPlate(plate) === compact) ?? "";
}

export function isAllowlistedWaybillPlate(raw: string): raw is IrissDealerPlate {
  return Boolean(displayDealerPlate(raw));
}