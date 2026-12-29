import { lvTerm } from "@/lib/iriss-auction-detail";
import { buildIrissOrderRoomHits, irissOrderRoomCriteriaChecks, irissOrderRoomFit, type IrissOrderRoomHitSource } from "@/lib/iriss-order-room";
import { irissFitUnknownLabel, irissOrderFit } from "@/lib/iriss-order-fit";
import type { IrissListingOrderBrief } from "@/lib/iriss-listings-orders";

/** `near`: pielaidē, rāda neitrāli bez ✕. `missing`: sludinājumā nav datu, ne «der», ne «neder». */
export type ListingCriteriaMark = { id: string; label: string; pass: boolean; near?: boolean; missing?: boolean };

const LABEL: Record<string, string> = {
  year: "Gads",
  km: "Nobraukums",
  gear: "Kārba",
  body: "Virsbūve",
  drive: "Piedziņa",
  color: "Krāsa",
  engine: "Dzinējs",
  kw: "Jauda",
  cc: "Tilpums",
  country: "Valsts",
};

const NBSP = " ";

/**
 * Sludinājuma kartīte: kas sakrīt ar pasūtījuma prasībām (✓) un kas ne (✕), ar auto vērtību pie ✕.
 * Budžetu šeit neliek - kartītei ir sava budžeta rinda ar izmaksām.
 */
export function listingCriteriaMarks(v: IrissOrderRoomHitSource, order: IrissListingOrderBrief): ListingCriteriaMark[] {
  if (!order.criteria) return [];
  const hit = buildIrissOrderRoomHits([v], order.id, {}, new Set([v.id]))[0];
  if (!hit) return [];
  const yearRaw = (hit.firstRegistration.match(/(?:19|20)\d{2}/) ?? hit.year.match(/(?:19|20)\d{2}/))?.[0] ?? "";
  const fit = irissOrderRoomFit(order.fit ?? irissOrderFit(order.criteria), { ...hit, ...v } as typeof hit);
  const out: ListingCriteriaMark[] = fit.notes.map((label, i) => ({ id: `near-${i}`, label, pass: false, near: true }));
  const missing = irissFitUnknownLabel(fit);
  if (missing) out.push({ id: "missing", label: missing, pass: false, missing: true });
  for (const c of irissOrderRoomCriteriaChecks(order.criteria, hit, fit)) {
    if (c.id === "budget") continue;
    const base = LABEL[c.id] ?? c.label;
    let label = base;
    if (!c.pass) {
      // Pie ✕ rāda auto vērtību, lai uzreiz redz, kas neder.
      if (c.id === "year" && yearRaw) label = `${base} ${yearRaw}`;
      if (c.id === "km" && hit.mileageKm != null) {
        label = `${hit.mileageKm.toLocaleString("lv-LV").replace(/\s/g, NBSP)}${NBSP}km`;
      }
      if (c.id === "gear" && hit.transmission) label = `${base}: ${lvTerm(hit.transmission).toLowerCase()}`;
      if (c.id === "engine" && hit.fuel) label = `${base}: ${lvTerm(hit.fuel).toLowerCase()}`;
      if (c.id === "country" && hit.countryCode) label = `${base}: ${hit.countryCode.toUpperCase()}`;
      if (c.id === "kw" && hit.powerKw) label = `${base} ${hit.powerKw}${NBSP}kW`;
      if (c.id === "color" && hit.color) label = `${base}: ${lvTerm(hit.color).toLowerCase()}`;
    }
    out.push({ id: c.id, label, pass: c.pass });
  }
  // Neatbilstošie vispirms - tie ir svarīgāki lēmumam.
  return [...out.filter((m) => !m.pass), ...out.filter((m) => m.pass)];
}
