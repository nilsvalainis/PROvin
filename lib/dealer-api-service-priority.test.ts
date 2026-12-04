/**
 * Dīlera API prioritāte (Nila «jā» 03.12.2026): VW Touareg gadījums ar viltotu VIN.
 * API (OneAuto OE Service History): 02.09.2021 Delivery inspection + 14.12.2022 Krasta iela 54, Rīga.
 * AutoDNA: 09.2021 «Pirms piegādes sagatavošana» bez km + 12.2022 «Lietuva»; CarVertical km par 33 mazāki.
 */
import { describe, expect, it } from "vitest";

import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import type { CopilotAction } from "@/lib/admin-copilot-types";
import { createDefaultSourceBlocks, type AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import {
  dealerApiCountryForRow,
  dealerApiPlaceCountry,
  dealerApiServiceEvents,
  hasDealerApiServiceHistory,
  matchDealerApiServiceEvent,
} from "@/lib/dealer-api-service-priority";
import { emptyOneautoIngest } from "@/lib/oneauto-to-auto-records";
import { collectUnifiedMileageRows } from "@/lib/unified-mileage";
import { buildVehicleLifecycleEvents } from "@/lib/vehicle-lifecycle-timeline";
import { buildVendorCopilotActions } from "@/lib/vendor-pdf-agent-merge";
import { emptyVendorReportExtract } from "@/lib/vendor-report-extract";

const FAKE_VIN = "WVGZZZCRZNX000001";

const API_TIMELINE = [
  { date: "02.09.2021", odometer: "", place: "Krasta iela 54, Rīga", works: "Delivery inspection" },
  { date: "14.12.2022", odometer: "18420", place: "Krasta iela 54, Rīga", works: "Oil service\nInspection" },
];

function apiAutoRecords(): AutoRecordsBlockState {
  const base = createDefaultSourceBlocks().auto_records;
  return {
    ...base,
    serviceWorks: [
      { date: "14.12.2022", odometer: "18420", location: "Krasta iela 54, Rīga", works: "Eļļas serviss\nApskate" },
      { date: "02.09.2021", odometer: "", location: "Krasta iela 54, Rīga", works: "Piegādes pārbaude" },
    ],
    outvinReport: {
      vehicleInfo: { ...base.outvinReport?.vehicleInfo, vin: FAKE_VIN, model: "Touareg R-Line" } as never,
      equipment: [],
      accidentCheck: "",
      stolenCheck: "",
    },
    oneautoIngest: { ...emptyOneautoIngest(), lastFetchedVin: FAKE_VIN, serviceTimelineOriginal: API_TIMELINE },
  };
}

function blocksWithApi() {
  const b = createDefaultSourceBlocks();
  return { ...b, auto_records: apiAutoRecords() };
}

/** AutoDNA atskaites servisa vēsture kā vendora aģents to izvelk. */
function autodnaActions(): CopilotAction[] {
  const extract = {
    ...emptyVendorReportExtract("autodna"),
    serviceHistory: [
      { date: "01.09.2021", odometer: "", country: "Lietuva", category: "", location: "", works: ["Pirms piegādes sagatavošana"] },
      { date: "01.12.2022", odometer: "18420", country: "Lietuva", category: "", location: "Lietuva", works: ["Eļļas maiņa", "Gaisa filtra maiņa"] },
    ],
  };
  return buildVendorCopilotActions(extract as never, "autodna");
}

describe("dīlera API prioritāte - servisa rindas (03.12)", () => {
  it("vendora servisa darbības ir apzīmētas ar origin=vendor, dīlera izdruka ar origin=dealer", () => {
    const acts = autodnaActions().filter((a) => a.type === "upsert_service_work");
    expect(acts).toHaveLength(2);
    expect(acts.every((a) => a.type === "upsert_service_work" && a.origin === "vendor")).toBe(true);
    const dealer = buildVendorCopilotActions(
      {
        ...emptyVendorReportExtract("dealer"),
        serviceHistory: [{ date: "01.03.2023", odometer: "25000", country: "", category: "", location: "BMW", works: ["Eļļas maiņa"] }],
      } as never,
      "auto_records",
    ).find((a) => a.type === "upsert_service_work");
    expect(dealer && dealer.type === "upsert_service_work" && dealer.origin).toBe("dealer");
  });

  it("AutoDNA nepievieno rindas dīlera tabulai, ja ir OneAuto servisa vēsture", () => {
    const blocks = blocksWithApi();
    expect(hasDealerApiServiceHistory(blocks.auto_records)).toBe(true);
    const res = applyCopilotActions(blocks, autodnaActions(), { onlyAuto: false });
    const rows = res.sourceBlocks.auto_records.serviceWorks;
    expect(rows).toHaveLength(2);
    expect(rows.some((r) => /Lietuva/.test(r.location))).toBe(false);
    expect(rows.some((r) => /Pirms piegādes/.test(r.works))).toBe(false);
    expect(res.skipped.filter((s) => s.reason === "dealer_api_priority")).toHaveLength(2);
  });

  it("bez dīlera API AutoDNA rindas ienāk kā līdz šim", () => {
    const b = createDefaultSourceBlocks();
    const res = applyCopilotActions(b, autodnaActions(), { onlyAuto: false });
    expect(res.sourceBlocks.auto_records.serviceWorks.filter((r) => r.date.trim()).length).toBeGreaterThan(0);
  });

  it("vendora brīvais servisa teksts neienāk, ja ir API", () => {
    const res = applyCopilotActions(
      blocksWithApi(),
      [{ type: "set_service_history", source: "auto_records", text: "09.2021 apkope", origin: "vendor", confidence: "high" }],
      { onlyAuto: false },
    );
    expect(res.skipped[0]?.reason).toBe("dealer_api_priority");
  });

  it("Copilot rinda (bez izcelsmes), kas ir API vizīte (CV km -33), nedublē API rindu", () => {
    const res = applyCopilotActions(
      blocksWithApi(),
      [{ type: "upsert_service_work", source: "auto_records", date: "01.12.2022", odometer: "18387", location: "Lietuva", works: "Apkope", confidence: "high" }],
      { onlyAuto: false },
    );
    expect(res.skipped[0]?.reason).toBe("dealer_api_duplicate");
    expect(res.sourceBlocks.auto_records.serviceWorks).toHaveLength(2);
  });

  it("operatora labojums «dzēst + ielikt» API vizītei iet cauri", () => {
    const res = applyCopilotActions(
      blocksWithApi(),
      [
        { type: "delete_service_work", source: "auto_records", date: "14.12.2022", odometer: "18420", confidence: "high" },
        { type: "upsert_service_work", source: "auto_records", date: "14.12.2022", odometer: "18420", location: "Krasta iela 54, Rīga", works: "Eļļas maiņa", confidence: "high" },
      ] as CopilotAction[],
      { onlyAuto: false, allowDestructive: true },
    );
    expect(res.sourceBlocks.auto_records.serviceWorks.some((r) => r.works === "Eļļas maiņa")).toBe(true);
  });
});

describe("API notikuma salīdzināšana un valsts", () => {
  const events = dealerApiServiceEvents(apiAutoRecords());

  it("API vietas valsts: «Krasta iela 54, Rīga» → Latvija", () => {
    expect(dealerApiPlaceCountry("Krasta iela 54, Rīga")).toBe("Latvija");
    expect(dealerApiPlaceCountry("VW Zentrum, Deutschland")).toBe("Vācija");
    expect(dealerApiPlaceCountry("")).toBe("");
  });

  it("mēnesis + km ±50 sakrīt; bez km - tas pats mēnesis", () => {
    expect(matchDealerApiServiceEvent(events, { date: "12.2022", odometer: "18387" })?.date).toBe("14.12.2022");
    expect(matchDealerApiServiceEvent(events, { date: "01.09.2021", odometer: "" })?.date).toBe("02.09.2021");
    expect(matchDealerApiServiceEvent(events, { date: "01.12.2022", odometer: "18300" })).toBeNull();
    expect(matchDealerApiServiceEvent(events, { date: "01.05.2023", odometer: "18420" })).toBeNull();
  });

  it("vendora rindai valsts no API (Lietuva → Latvija), citām - sava", () => {
    expect(dealerApiCountryForRow(events, { date: "01.12.2022", odometer: "18387", country: "Lietuva" })).toBe("Latvija");
    expect(dealerApiCountryForRow(events, { date: "01.06.2020", odometer: "5", country: "Vācija" })).toBe("Vācija");
    expect(dealerApiCountryForRow([], { date: "01.12.2022", odometer: "18420", country: "Lietuva" })).toBe("Lietuva");
  });

  it("apvienotajā nobraukuma tabulā AutoDNA / CarVertical rindām valsts no API", () => {
    const rows = collectUnifiedMileageRows({
      autoRecordsBlock: apiAutoRecords(),
      manualVendorBlocks: [
        { title: "AutoDNA", mileageRows: [{ date: "12.2022", odometer: "18420", country: "Lietuva" }] },
        { title: "CarVertical", mileageRows: [{ date: "13.12.2022", odometer: "18387", country: "Lietuva" }, { date: "01.03.2020", odometer: "100", country: "Vācija" }] },
      ],
    } as never);
    const vendor = rows.filter((r) => r.sourceLabel === "AutoDNA" || r.sourceLabel === "CarVertical");
    expect(vendor.filter((r) => r.date.includes("2022")).every((r) => r.country === "Latvija")).toBe(true);
    expect(vendor.find((r) => r.date.includes("2020"))?.country).toBe("Vācija");
  });

  it("vēstures lentē AutoDNA dīlera vizītei valsts no API", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: apiAutoRecords(),
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [],
          incidentRows: [],
          vehicleHistoryTimeline: [
            { date: "12.2022", description: "Dīlera vizīte - apkope", country: "Lietuva", odometer: "18420" },
          ],
        },
      ],
    } as never);
    const dna = events.filter((e) => /Dīlera vizīte/.test(`${e.title} ${e.detail}`));
    expect(dna.length).toBeGreaterThan(0);
    expect(dna.every((e) => e.country === "Latvija")).toBe(true);
  });
});

describe("specifikācijas lauki (Nila precizējums 03.12)", () => {
  it("vendors aizpilda tukšos laukus, bet API / esošos nepārraksta", () => {
    const res = applyCopilotActions(
      blocksWithApi(),
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: { model: "Touareg 3.0 TDI (CR7)", engineCode: "CVVA" } as never,
          equipment: [{ code: "PJ1", description: "Panorāmas jumts" }],
          origin: "vendor",
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    const info = res.sourceBlocks.auto_records.outvinReport!.vehicleInfo as unknown as Record<string, string>;
    expect(info.model).toBe("Touareg R-Line");
    expect(info.engineCode).toBe("CVVA");
    expect(res.sourceBlocks.auto_records.outvinReport!.equipment).toHaveLength(1);
  });

  it("vendors nepievieno aprīkojumu, ja API saraksts jau ir", () => {
    const blocks = blocksWithApi();
    blocks.auto_records = {
      ...blocks.auto_records,
      outvinReport: { ...blocks.auto_records.outvinReport!, equipment: [{ code: "1ZA", description: "Bremzes" }] },
    };
    const res = applyCopilotActions(
      blocks,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: {},
          equipment: [{ code: "PJ1", description: "Panorāmas jumts" }],
          origin: "vendor",
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    expect(res.sourceBlocks.auto_records.outvinReport!.equipment).toHaveLength(1);
  });
});
