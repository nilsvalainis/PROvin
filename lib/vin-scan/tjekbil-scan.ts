/**
 * tjekbil.dk VIN SCAN rinda ar to pašu datu apjomu, ko pasūtījuma sēkla (`fetchTjekbil`):
 * nobraukuma žurnāls, apskates un meklēto TL vēsture. Līdz 26.11 VIN SCAN lasīja tikai DMR `basic`.
 * Tīra loģika (bez tīkla).
 */
import { mapTjekbilPayload, tjekbilLiens, type TjekbilDmrResponse } from "@/lib/vin-sources/tjekbil-map";
import type { TjekbilExtras } from "@/lib/vin-sources/tjekbil";
import type { VinScanParse } from "@/lib/vin-scan/types";

export function tjekbilScanWithExtras(base: VinScanParse, dmr: TjekbilDmrResponse, extras: TjekbilExtras): VinScanParse {
  if (base.status !== "found") return base;
  const mapped = mapTjekbilPayload({ dmr, mileagelogs: extras.mileagelogs, wanted: extras.wanted });
  const wanted = (extras.wanted?.length ?? 0) > 0;
  const lien = tjekbilLiens(dmr).length > 0;
  const inspections = mapped.timeline
    .filter((row) => row.date && /apskate/i.test(row.event))
    .map((row) => ({
      date: row.date,
      result: row.event.includes(":") ? row.event.slice(row.event.indexOf(":") + 1).trim() : row.event,
      ...(row.odometer ? { odometer: row.odometer } : {}),
    }));
  const detail = [base.detail, mapped.ownersSummary, mapped.statusRecords, ...mapped.notes].filter(Boolean).join("\n");
  return {
    ...base,
    detail,
    mileage: mapped.mileage.map((row) => ({ date: row.date, odometer: row.odometer })),
    ...(inspections.length ? { inspections } : {}),
    flags: {
      ...base.flags,
      registrationCountry: "DK",
      ...(wanted ? { wanted: true } : {}),
      ...(lien ? { lien: true } : {}),
    },
  };
}
