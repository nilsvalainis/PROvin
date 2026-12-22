/**
 * «Autoparks: kam kas trūkst» - kopsavilkums tikai lasīšanai (neko neraksta un ārējus servisus nesauc).
 * Vērtības ir tās pašas, ko rāda kabinets (`autoparksV2Basics`): v2 labojums, CSDD reģistrs, tad v1.
 */
import {
  AUTOPARKS_STATUS_LV,
  autoparksCarArchived,
  isAutoparksOwner,
  type AutoparksCar,
  type AutoparksFile,
  type AutoparksStatus,
} from "@/lib/iriss-autoparks";
import { autoparksV2Basics, carV2Of, type AutoparksV2State } from "@/lib/iriss-autoparks-v2";
import { iegadeFileList } from "@/lib/iriss-autoparks-v2-iegade-files";
import type { CabinetDocument } from "@/lib/iriss-logistics-cabinet";

export const AUTOPARKS_MISSING_GROUPS = ["photo", "tech", "docs", "owner"] as const;
export type AutoparksMissingGroup = (typeof AUTOPARKS_MISSING_GROUPS)[number];

export const AUTOPARKS_MISSING_GROUP_LV: Record<AutoparksMissingGroup, string> = {
  photo: "Titulbilde",
  tech: "Tehniskie lauki",
  docs: "Dokumenti",
  owner: "Īpašnieks",
};

export type AutoparksMissingRow = {
  id: string;
  title: string;
  vin: string;
  status: AutoparksStatus;
  statusLabel: string;
  /** Tikai grupas, kurās kaut kā trūkst; vērtībā - ko tieši. */
  missing: Partial<Record<AutoparksMissingGroup, string[]>>;
  missingCount: number;
};

export type AutoparksMissingReport = {
  /** Pārbaudītie auto (bez arhīva un pārdotajiem). */
  checked: number;
  complete: number;
  /** Cik auto trūkst kaut kā šajā grupā. */
  totals: Record<AutoparksMissingGroup, number>;
  /** Tikai auto, kam kaut kā trūkst; vairāk trūkstošā - augstāk. */
  rows: AutoparksMissingRow[];
};

export type AutoparksMissingInput = {
  cars: readonly AutoparksCar[];
  files: readonly AutoparksFile[];
  v2: AutoparksV2State;
  /** Visi Loģistikas kabineta dokumenti (`carId` = pasūtījuma id vai, bez tā, auto id). */
  cabinetDocs: readonly CabinetDocument[];
};

const has = (v: string | number | null | undefined) => (typeof v === "number" ? Number.isFinite(v) : Boolean(v?.trim()));

export function autoparksMissingReport(input: AutoparksMissingInput): AutoparksMissingReport {
  const docsByCar = new Map<string, CabinetDocument[]>();
  for (const d of input.cabinetDocs) docsByCar.set(d.carId, [...(docsByCar.get(d.carId) ?? []), d]);

  const live = input.cars.filter((c) => !autoparksCarArchived(c));
  const totals: Record<AutoparksMissingGroup, number> = { photo: 0, tech: 0, docs: 0, owner: 0 };
  const rows: AutoparksMissingRow[] = [];

  for (const car of live) {
    const v2 = carV2Of(input.v2, car.id);
    const b = autoparksV2Basics(car, v2);
    const missing: AutoparksMissingRow["missing"] = {};

    if (!v2.mainPhoto?.thumbBlobPath) missing.photo = ["Titulbilde"];

    // Elektroauto nav darba tilpuma, tāpēc tas netiek prasīts.
    const fuel = b.sale?.fuel.value ?? "";
    const electric = /elektr|electric/i.test(fuel) && !/hibr|hybrid|benz|d[īi]ze/i.test(fuel);
    const tech = (
      [
        [b.vin.trim().length === 17, "VIN"],
        [has(b.year) || has(b.firstRegDate.value), "Gads"],
        [has(b.firstRegDate.value), "Pirmā reģistrācija"],
        [has(b.mileageKm.value), "Nobraukums"],
        [has(fuel), "Degviela"],
        [electric || has(b.displacementCm3.value), "Tilpums"],
        [has(b.powerKw.value), "Jauda"],
        [has(b.gearbox.value), "Ātrumkārba"],
        [has(b.color), "Krāsa"],
      ] as const
    ).flatMap(([ok, label]) => (ok ? [] : [label]));
    if (tech.length) missing.tech = tech;

    const files = iegadeFileList({
      cabinetDocs: docsByCar.get(car.orderId || car.id) ?? [],
      v1Files: input.files.filter((f) => f.carId === car.id),
      numberCheckFileId: v2.numberCheck.fileId,
    });
    if (!files.some((f) => f.group === "pirkums" && f.tag === "Rēķins")) {
      missing.docs = files.length ? ["Pirkuma rēķins"] : ["Pirkuma rēķins", "Nav neviena dokumenta"];
    }

    // Kabinets bez vērtības klusējot rāda SIA ĪRISS; te redzams, ka to neviens nav norādījis.
    if (!isAutoparksOwner(v2.fields.owner) && !isAutoparksOwner(car.owner)) missing.owner = ["Nav norādīts (skaitās SIA ĪRISS)"];

    const groups = AUTOPARKS_MISSING_GROUPS.filter((g) => missing[g]);
    if (!groups.length) continue;
    for (const g of groups) totals[g] += 1;
    rows.push({
      id: car.id,
      title: b.title,
      vin: b.vin,
      status: car.status,
      statusLabel: AUTOPARKS_STATUS_LV[car.status],
      missing,
      missingCount: groups.reduce((n, g) => n + missing[g]!.length, 0),
    });
  }
  rows.sort((a, b) => b.missingCount - a.missingCount || a.title.localeCompare(b.title, "lv"));
  return { checked: live.length, complete: live.length - rows.length, totals, rows };
}

export function parseAutoparksMissingGroup(raw: string | null): AutoparksMissingGroup | null {
  return (AUTOPARKS_MISSING_GROUPS as readonly string[]).includes(raw ?? "") ? (raw as AutoparksMissingGroup) : null;
}
