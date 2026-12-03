import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BgJob } from "@/lib/admin-bg-jobs-core";
import { createDefaultSourceBlocks, type AutoRecordsBlockState, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildOneautoDisplay, oneautoChargedCostCents, oneautoProductStatusLabel } from "@/lib/oneauto-catalog";
import { canFillAutoRecordsFromSavedOneauto, fillAutoRecordsFromSavedOneauto } from "@/lib/oneauto-ingest-apply";
import { buildOneautoProductResult } from "@/lib/oneauto-product-result";

/** Viltots VIN un viltota OneAuto atbilde (Lexus NX 03.12 struktūra: VIN Decoder + OE Build Sheet + 204 grafiks). */
const VIN = "JTHTESTAD00000001";
const SID = "cs_test_oneauto_fona_lauki";

const m = vi.hoisted(() => ({ oneauto: vi.fn(), write: vi.fn(), start: { block: null as unknown } }));
vi.mock("@/lib/oneauto-manual-ingest", () => ({ runOneautoManualIngest: m.oneauto }));
vi.mock("@/lib/asv-manual-ingest", () => ({ runAsvManualIngest: vi.fn() }));
vi.mock("@/lib/speckr-manual-ingest", () => ({ runSpeckrManualIngest: vi.fn() }));
vi.mock("@/lib/admin-order-draft-block-write", () => ({ writeOrderDraftBlock: m.write, readOrderDraftBlock: vi.fn() }));

import { oneautoIngestHandler } from "@/lib/admin-bg-jobs-source-ingest-server";

const options = Array.from({ length: 120 }, (_, i) => ({
  factory_code: `07${String(i).padStart(5, "0")}`,
  factory_desc: `Option ${i}`,
  additional_desc: `Detail ${i}`,
}));

const DECODER = {
  success: true,
  result: {
    manufacturer_desc: "LEXUS",
    model_range_desc: "NX",
    derivative_desc: "350H",
    fuel_type_desc: "PETROL/ELECTRIC",
    transmission_desc: "MANUAL",
    manufactured_year: 2025,
  },
};
const BUILD = {
  success: true,
  result: {
    manufactured_date: "2024-08-22",
    delivered_date: null,
    oem_colour_desc: "Caviar Metallic (223)",
    oem_engine_desc: "A25A-FXS",
    oem_transmission_type_desc: "Continuously Variable Transmission",
    options,
  },
};

const RESULTS = {
  vin_decoder: { ok: true, payload: DECODER, httpStatus: 200 },
  oe_build_sheet: { ok: true, payload: BUILD, httpStatus: 200 },
  oe_service_schedule: { ok: true, payload: null, httpStatus: 204 },
};
const PRODUCTS = ["vin_decoder", "oe_build_sheet", "oe_service_schedule"];

let written: AutoRecordsBlockState | null = null;

function job(): BgJob {
  const at = "2026-12-03T20:27:00.000Z";
  return {
    id: "jlexus001",
    sessionId: SID,
    type: "oneauto_ingest",
    label: "",
    status: "committing",
    input: { vin: VIN, products: PRODUCTS, vinOverride: "" },
    contentKey: "k",
    attempts: 0,
    maxAttempts: 1,
    createdAt: at,
    updatedAt: at,
    log: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  written = null;
  m.write.mockImplementation(async (_sid: string, key: keyof WorkspaceSourceBlocks, mutate: (c: unknown, b: unknown) => unknown) => {
    const blocks = createDefaultSourceBlocks();
    const next = mutate((m.start.block as AutoRecordsBlockState | null) ?? blocks[key], blocks);
    if (next == null) return { ok: true, written: false, attempts: 1 };
    written = next as AutoRecordsBlockState;
    return { ok: true, written: true, workspaceRevision: 15, attempts: 1 };
  });
  m.start.block = null;
  const display = buildOneautoDisplay({ vin_decoder: DECODER, oe_build_sheet: BUILD });
  m.oneauto.mockResolvedValue({
    status: 200,
    body: { ok: true, vin: VIN, results: RESULTS, display, displayOriginal: display },
  });
});

describe("OneAuto fona darbs -> transporta informācija un komplektācija (Lexus 03.12)", () => {
  it("serveris aizpilda ātrumkārbu, dzinēju, krāsu, ražošanas datumu un visu komplektāciju", async () => {
    const r = await oneautoIngestHandler.commit(job());
    expect(r).toMatchObject({ draftUpdated: true, draftBlocks: ["auto_records"] });
    const vi = written?.outvinReport?.vehicleInfo;
    expect(vi?.transmission).toBe("Continuously Variable Transmission");
    expect(vi?.engineCode).toBe("A25A-FXS");
    expect(vi?.color).toBe("Caviar Metallic");
    expect(vi?.colorCode).toBe("223");
    expect(vi?.productionDate).toBe("22.08.2024");
    expect(vi?.model).toBe("LEXUS 350H");
    expect(vi?.fuel).toBe("PETROL/ELECTRIC");
    expect(written?.outvinReport?.equipment).toHaveLength(120);
    // Opcijas ir komplektācijā, nevis AI kontekstā kā «factory code» rindas.
    expect(written?.aiContextRaw ?? "").not.toContain("factory code");
  });

  it("paziņojums saka, kuri produkti deva datus un kuri ne", async () => {
    const r = await oneautoIngestHandler.commit(job());
    expect(r).toMatchObject({
      title: "OneAuto: dati ielasīti (2 no 3)",
      detail: "Ir dati: VIN Decoder, OE Build Sheet (Europe). Nav datu (bez maksas): OE Service Schedule (Europe).",
    });
  });

  it("204 grafiks nav iekasēts: izmaksas 18 + 195 centi", async () => {
    await oneautoIngestHandler.commit(job());
    expect(written?.oneautoIngest?.lastCostEur).toBe("€2.13");
  });
});

describe("204 No Content", () => {
  it("klasificē kā «nav datu» un neskaita izmaksās (arī veci ieraksti ar ok:true)", () => {
    expect(buildOneautoProductResult({ ok: true, status: 204, payload: null })).toMatchObject({ ok: false, error: "no_data" });
    expect(
      oneautoChargedCostCents(["oe_service_schedule", "vin_decoder"], {
        oe_service_schedule: { ok: true, payload: null, httpStatus: 204 },
        vin_decoder: { ok: true, payload: DECODER, httpStatus: 200 },
      }),
    ).toBe(18);
  });

  it("UI: 204 un 206 rāda neitrāli «nav datu · bez maksas», nevis «ielādēts»", () => {
    expect(oneautoProductStatusLabel({ ok: true, payload: null, httpStatus: 204 })).toBe("nav datu · bez maksas");
    expect(oneautoProductStatusLabel({ ok: false, error: "http_206", payload: {}, httpStatus: 206 })).toBe("nav datu · bez maksas");
  });
});

describe("«Aizpildīt no ielādētā» (bez jauna pieprasījuma)", () => {
  function savedBlock(): AutoRecordsBlockState {
    const b = createDefaultSourceBlocks().auto_records;
    return {
      ...b,
      oneautoIngest: {
        vinOverride: "",
        lastFetchedVin: VIN,
        fetchedAt: "2026-12-03T20:27:29.629Z",
        selectedProducts: PRODUCTS as never,
        lastCostEur: "€7.23",
        results: RESULTS as never,
        serviceTimelineOriginal: [],
      },
    };
  }

  it("aizpilda tukšos laukus un komplektāciju no saglabātajiem rezultātiem", () => {
    const block = savedBlock();
    expect(canFillAutoRecordsFromSavedOneauto(block)).toBe(true);
    const next = fillAutoRecordsFromSavedOneauto(block)!;
    expect(next.outvinReport?.vehicleInfo.transmission).toBe("Continuously Variable Transmission");
    expect(next.outvinReport?.vehicleInfo.productionDate).toBe("22.08.2024");
    expect(next.outvinReport?.equipment).toHaveLength(120);
    expect(next.oneautoIngest?.results).toEqual(block.oneautoIngest?.results);
    // Otrreiz nav ko aizpildīt.
    expect(canFillAutoRecordsFromSavedOneauto(next)).toBe(false);
  });

  it("admina ievadītās vērtības un komplektāciju nepārraksta", () => {
    const block = savedBlock();
    const base = createDefaultSourceBlocks().auto_records;
    const filled = fillAutoRecordsFromSavedOneauto(block)!;
    const admin: AutoRecordsBlockState = {
      ...block,
      outvinReport: {
        ...filled.outvinReport!,
        vehicleInfo: { ...filled.outvinReport!.vehicleInfo, transmission: "Admina kārba", color: "Balta", productionDate: "" },
        equipment: [{ code: "X1", description: "Admina rinda" }],
      },
      serviceWorks: base.serviceWorks,
    };
    const next = fillAutoRecordsFromSavedOneauto(admin)!;
    expect(next.outvinReport?.vehicleInfo.transmission).toBe("Admina kārba");
    expect(next.outvinReport?.vehicleInfo.color).toBe("Balta");
    expect(next.outvinReport?.vehicleInfo.productionDate).toBe("22.08.2024");
    expect(next.outvinReport?.equipment).toEqual([{ code: "X1", description: "Admina rinda" }]);
  });

  it("agrāk nogriezto OneAuto komplektāciju (80) papildina līdz pilnai; veco opciju sadaļu AI kontekstā aizstāj", () => {
    const block = savedBlock();
    const filled = fillAutoRecordsFromSavedOneauto(block)!;
    const old: AutoRecordsBlockState = {
      ...filled,
      outvinReport: {
        ...filled.outvinReport!,
        vehicleInfo: { ...filled.outvinReport!.vehicleInfo, productionDate: "" },
        equipment: filled.outvinReport!.equipment.slice(0, 80),
      },
      aiContextRaw: "Admina piezīme\n\nOEM (OneAuto)\nfactory code: 0700001\nfactory desc: Option 1",
    };
    const next = fillAutoRecordsFromSavedOneauto(old)!;
    expect(next.outvinReport?.equipment).toHaveLength(120);
    expect(next.outvinReport?.vehicleInfo.productionDate).toBe("22.08.2024");
    expect(next.aiContextRaw).toContain("Admina piezīme");
    expect(next.aiContextRaw).not.toContain("factory code");
    expect(next.aiContextRaw).toBe("Admina piezīme");
  });

  it("bez saglabātiem rezultātiem nedara neko", () => {
    expect(fillAutoRecordsFromSavedOneauto(createDefaultSourceBlocks().auto_records)).toBeNull();
  });
});
