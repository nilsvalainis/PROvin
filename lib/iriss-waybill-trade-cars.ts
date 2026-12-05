/**
 * Pavadzīmes forma (telefons): auto saraksts.
 * Tikai CSDD tirdzniecības reģistrā pieņemtie auto - avots ir `listTradeAcceptedCars`
 * (lib/iriss-autoparks-registry.ts), to pašu lieto ikdienas reģistra sinhronizācija.
 * Kamēr reģistrs vēl nav nolasīts, rāda Autoparka aktīvos auto (sk. `listWaybillCandidateCars`).
 * Atdod tikai drošus laukus - bez cenām un failiem.
 */

import { adminListMatchesSearchQuery } from "@/lib/admin-list-search";
import { AUTOPARKS_STATUS_SHORT_LV, autoparksOwner, type AutoparksCar, type AutoparksOwner } from "@/lib/iriss-autoparks";
import { listWaybillCandidateCars, type WaybillCarsSource } from "@/lib/iriss-autoparks-registry";

export type WaybillTradeCar = {
  id: string;
  brandModel: string;
  vin: string;
  year: string;
  statusLabel: string;
  /** CSDD tirdzniecībā pieņemts (reģistra saraksts). Autoparka rezerves sarakstā - false. */
  accepted: boolean;
  /** Auto firma (Autoparks owner): no tās formā noklusējuma komersanta pārstāvis. */
  owner: AutoparksOwner;
};

const MAX_TRADE_CARS = 200;

function carBrandModel(car: Pick<AutoparksCar, "make" | "model" | "registry">): string {
  const own = `${car.make ?? ""} ${car.model ?? ""}`.replace(/\s+/g, " ").trim();
  if (own) return own.slice(0, 120);
  return (car.registry?.makeModel ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
}

export type { WaybillCarsSource };

export function waybillTradeCars(cars: ReadonlyArray<AutoparksCar>): WaybillTradeCar[] {
  return waybillTradeCarsWithSource(cars).cars;
}

export function waybillTradeCarsWithSource(cars: ReadonlyArray<AutoparksCar>): { cars: WaybillTradeCar[]; source: WaybillCarsSource } {
  const picked = listWaybillCandidateCars(cars);
  const out: WaybillTradeCar[] = [];
  for (const car of picked.cars) {
    const brandModel = carBrandModel(car);
    const vin = (car.vin ?? "").trim().toUpperCase();
    if (!brandModel && !vin) continue;
    out.push({
      id: car.id,
      brandModel,
      vin,
      year: (car.year ?? "").trim(),
      statusLabel: AUTOPARKS_STATUS_SHORT_LV[car.status] ?? "",
      accepted: picked.source === "registry",
      owner: autoparksOwner(car),
    });
  }
  const collator = new Intl.Collator("lv", { sensitivity: "base", numeric: true });
  out.sort((a, b) => collator.compare(a.brandModel, b.brandModel) || a.vin.localeCompare(b.vin));
  return { cars: out.slice(0, MAX_TRADE_CARS), source: picked.source };
}

/**
 * B192-7 (Dzintarzeme Auto) auto izvēle: rāda TIKAI šīs firmas tirdzniecībā pieņemtos auto,
 * nekad SIA ĪRISS auto (sk. j43, Nils 24.10).
 */
export function dzintarzemeAcceptedCars(cars: ReadonlyArray<WaybillTradeCar>): WaybillTradeCar[] {
  // Kamēr CSDD reģistrs nav nolasīts (Autoparka rezerves saraksts - neviens nav `accepted`), B192-7 rāda DZA auto
  // tāpat kā pārējie numuri rāda Autoparka auto; citādi DZA saraksts būtu tukšs datu trūkuma dēļ (20.11).
  const fallback = !cars.some((car) => car.accepted);
  return cars.filter((car) => car.owner === "DZA" && (car.accepted || fallback));
}

/** Meklēšana izvēles logā: marka, modelis vai VIN (daļa). */
export function filterWaybillTradeCars(cars: ReadonlyArray<WaybillTradeCar>, query: string): WaybillTradeCar[] {
  if (!query.trim()) return [...cars];
  return cars.filter((car) => {
    const hay = `${car.brandModel} ${car.vin} ${car.year}`;
    return adminListMatchesSearchQuery(hay, query, { vin: car.vin });
  });
}
