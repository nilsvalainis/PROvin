/**
 * CSDD reģistra tirdzniecības / pavadzīmju filtri (atkar no AutoparksCar tipa).
 */
import type { AutoparksCar } from "@/lib/iriss-autoparks";
import { registryStatusInTrade, type AutoparksRegistry } from "@/lib/iriss-autoparks-registry-schema";

export * from "@/lib/iriss-autoparks-registry-schema";

export type TradeAcceptedCarInput = Pick<AutoparksCar, "status" | "archivedAt" | "registry"> & { archiveReason?: AutoparksCar["archiveReason"] };

/**
 * Vai kartītē ir CSDD tirdzniecības akta pazīme: akta nr. VAI akta (pieņemšanas) datums.
 * Hetzner reģistra nolasījumā (csdd-registrs) akta numura kolonnas nav - ir tikai datums (20.11: 19 no 19 auto bez nr.),
 * tāpēc tikai akta nr. prasība izmeta no pavadzīmju saraksta visus auto, kas Autoparkā nonāca tikai no reģistra.
 */
export function hasTradeAct(reg: Pick<AutoparksRegistry, "tradeActNo" | "tradeActDate"> | undefined | null): boolean {
  return Boolean(reg?.tradeActNo?.trim() || reg?.tradeActDate?.trim());
}

/**
 * VIENĪGAIS avots: vai auto pašlaik ir CSDD tirdzniecības reģistrā pieņemts tirdzniecībā.
 * Nosacījumi: ir tirdzniecības akta pazīme (`hasTradeAct`: nr. vai datums), nav arhīvā, reģistra statuss nav noņemts/pārdots,
 * un pēdējā pilnajā reģistra nolasījumā (Hetzner cron) auto nav atzīmēts kā izņemts (`registry.removedAt`).
 * Autoparka statuss «Pārdots» auto NEizslēdz: kamēr CSDD reģistrā tas vēl ir pieņemts, tam var vajadzēt pavadzīmi
 * (piem. aizvest pircējam); no saraksta to izņem reģistra nolasījums (`removedAt`), kad CSDD to noņem (Nils 20.11).
 * Arī «Pārdots» automātiskais arhīvs (`archiveReason: "sold"`) neizslēdz - izslēdz tikai arhīvs ar roku.
 * Lieto pavadzīmju auto saraksts un ikdienas reģistra sinhronizācija - citur šo filtru nedublēt.
 */
export function isTradeAcceptedCar(car: TradeAcceptedCarInput): boolean {
  // Tas pats kā `autoparksCarArchivedManually` (iriss-autoparks.ts; tur imports būtu cikls).
  if (car.archivedAt && car.archiveReason !== "sold") return false;
  const reg = car.registry;
  if (!hasTradeAct(reg)) return false;
  if (reg!.removedAt) return false;
  return registryStatusInTrade(reg!.status);
}

/** Autoparka auto, kas pašlaik pieņemti tirdzniecībā (secība kā krātuvē). Sk. `isTradeAcceptedCar`. */
export function listTradeAcceptedCars<T extends TradeAcceptedCarInput>(cars: ReadonlyArray<T>): T[] {
  return cars.filter(isTradeAcceptedCar);
}

/**
 * Vai Autoparkā ir vismaz viens CSDD tirdzniecības reģistra ieraksts (akta nr., imports vai izņemšanas atzīme).
 * Ja nav - reģistrs vēl ne reizi nav nolasīts, un "pieņemto" saraksts būtu tukšs nevis tāpēc, ka auto nav, bet datu trūkuma dēļ.
 */
export function tradeRegistryKnown(cars: ReadonlyArray<Pick<AutoparksCar, "registry">>): boolean {
  return cars.some((c) => Boolean(hasTradeAct(c.registry) || c.registry?.importedAt || c.registry?.removedAt));
}

export type WaybillCarsSource = "registry" | "autoparks";

/**
 * Pavadzīmju auto izvēle: tirdzniecībā pieņemtie (`listTradeAcceptedCars`). Kamēr reģistrs vēl nav nolasīts
 * (`tradeRegistryKnown` = false), rāda Autoparka auto, kas nav pārdoti un nav arhīvā, lai izvēlne nebūtu tukša.
 * Tiklīdz pirmais reģistra imports ir noticis, automātiski strādā tikai stingrais filtrs. Datus nemaina.
 */
export function listWaybillCandidateCars<T extends TradeAcceptedCarInput>(cars: ReadonlyArray<T>): { cars: T[]; source: WaybillCarsSource } {
  if (tradeRegistryKnown(cars)) return { cars: listTradeAcceptedCars(cars), source: "registry" };
  return { cars: cars.filter((c) => !c.archivedAt && c.status !== "sold"), source: "autoparks" };
}
