import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BgJob } from "@/lib/admin-bg-jobs-core";
import { createDefaultSourceBlocks, type AutoRecordsBlockState, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildOneautoDisplay, oneautoChargedCostCents, oneautoProductStatusLabel } from "@/lib/oneauto-catalog";
import { canFillAutoRecordsFromSavedOneauto, fillAutoRecordsFromSavedOneauto } from "@/lib/oneauto-ingest-apply";
import { buildOneautoProductResult } from "@/lib/oneauto-product-result";
import { parseOneautoIngestRaw } from "@/lib/oneauto-to-auto-records";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";

/** Viltots VIN un viltota OneAuto atbilde (Lexus NX 03.12 struktūra: VIN Decoder + OE Build Sheet + 204 grafiks). */
const VIN = "JTHTESTAD00000001";
const SID = "cs_test_oneauto_fona_lauki";

const m = vi.hoisted(() => ({ oneauto: vi.fn(), write: vi.fn(), start: { block: null as unknown, mntSummary: "" } }));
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
    if (m.start.mntSummary) blocks.mnt_ee = { ...blocks.mnt_ee, ownersSummary: m.start.mntSummary };
    const next = mutate((m.start.block as AutoRecordsBlockState | null) ?? blocks[key], blocks);
    if (next == null) return { ok: true, written: false, attempts: 1 };
    written = next as AutoRecordsBlockState;
    return { ok: true, written: true, workspaceRevision: 15, attempts: 1 };
  });
  m.start.block = null;
  m.start.mntSummary = "";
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
    expect(written?.oneautoIngest?.lastCostEur).toBe("2,13 €");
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
        lastCostEur: "7,23 €",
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
    // Komplektāciju papildina: admina rinda paliek pirmā, OneAuto rindas klāt.
    expect(next.outvinReport?.equipment?.[0]).toEqual({ code: "X1", description: "Admina rinda" });
    expect(next.outvinReport?.equipment).toHaveLength(121);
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

describe("Nila lēmums B: svaiga ielāde aizpilda tikai tukšos laukus", () => {
  function adminBlock(): AutoRecordsBlockState {
    const r = emptyOutvinDealerReport();
    return {
      ...createDefaultSourceBlocks().auto_records,
      outvinReport: {
        ...r,
        vehicleInfo: { ...r.vehicleInfo, transmission: "Admina kārba", color: "Balta" },
        equipment: [{ code: "X1", description: "Admina rinda" }],
      },
    };
  }

  it("fona darbs: admina vērtības un rindas paliek, tukšie aizpildās, komplektācija papildināta", async () => {
    m.start.block = adminBlock();
    await oneautoIngestHandler.commit(job());
    const vi = written?.outvinReport?.vehicleInfo;
    expect(vi?.transmission).toBe("Admina kārba");
    expect(vi?.color).toBe("Balta");
    expect(vi?.engineCode).toBe("A25A-FXS");
    expect(vi?.productionDate).toBe("22.08.2024");
    const eq = written?.outvinReport?.equipment ?? [];
    expect(eq[0]).toEqual({ code: "X1", description: "Admina rinda" });
    expect(eq).toHaveLength(121);
    // Izcelsme: tikai OneAuto ierakstītie lauki.
    const fp = written?.oneautoIngest?.vehicleFingerprint ?? {};
    expect(fp.engineCode).toBe("A25A-FXS");
    expect(fp.transmission).toBeUndefined();
    expect(fp.color).toBeUndefined();
  });

  it("lauku, kurā joprojām OneAuto vērtība, nākamā ielāde atjauno; admina labojumu - nē", async () => {
    await oneautoIngestHandler.commit(job());
    const first = written!;
    expect(first.outvinReport?.vehicleInfo.engineCode).toBe("A25A-FXS");
    // Admins izlabo krāsu; dzinējs paliek OneAuto vērtība.
    const edited: AutoRecordsBlockState = {
      ...first,
      outvinReport: { ...first.outvinReport!, vehicleInfo: { ...first.outvinReport!.vehicleInfo, color: "Melna" } },
    };
    m.start.block = edited;
    const newBuild = { ...BUILD, result: { ...BUILD.result, oem_engine_desc: "A25A-FXS (2.5 HV)", oem_colour_desc: "Sonic Grey (1L1)" } };
    const display = buildOneautoDisplay({ vin_decoder: DECODER, oe_build_sheet: newBuild });
    m.oneauto.mockResolvedValue({
      status: 200,
      body: {
        ok: true,
        vin: VIN,
        results: { ...RESULTS, oe_build_sheet: { ok: true, payload: newBuild, httpStatus: 200 } },
        display,
        displayOriginal: display,
      },
    });
    await oneautoIngestHandler.commit(job());
    expect(written?.outvinReport?.vehicleInfo.engineCode).toBe("A25A-FXS (2.5 HV)");
    expect(written?.outvinReport?.vehicleInfo.color).toBe("Melna");
    expect(written?.oneautoIngest?.vehicleFingerprint?.color).toBeUndefined();
  });

  it("izcelsme saglabājas pēc melnraksta nolasīšanas (parse)", async () => {
    await oneautoIngestHandler.commit(job());
    const parsed = parseOneautoIngestRaw(JSON.parse(JSON.stringify(written!.oneautoIngest)));
    expect(parsed.vehicleFingerprint?.engineCode).toBe("A25A-FXS");
  });
});

describe("VIN Decoder modelis pret reģistru (Lexus LM, 03.12)", () => {
  it("konfliktā modeli no Decoder neaizpilda, rāda «avoti nesakrīt»; pārējie lauki aizpildās", async () => {
    m.start.mntSummary = "Igaunijas reģ. nr. / modelis: 999TST - LEXUS LM350H\npirmā reģistrācija: 16.12.2024";
    await oneautoIngestHandler.commit(job());
    const vi = written?.outvinReport?.vehicleInfo;
    expect(vi?.model).toBe("");
    expect(vi?.modelSeries).toBe("");
    expect(vi?.transmission).toBe("Continuously Variable Transmission");
    expect(written?.oneautoIngest?.decoderModelConflict).toContain("avoti nesakrīt");
    expect(written?.oneautoIngest?.decoderModelConflict).toContain("LEXUS LM350H");
  });

  it("agrāk no Decoder ierakstīto nepareizo modeli noņem, admina modeli atstāj", async () => {
    await oneautoIngestHandler.commit(job());
    const legacy = written!;
    expect(legacy.outvinReport?.vehicleInfo.modelSeries).toBe("NX");
    m.start.block = {
      ...legacy,
      outvinReport: { ...legacy.outvinReport!, vehicleInfo: { ...legacy.outvinReport!.vehicleInfo, model: "Admina modelis" } },
    };
    m.start.mntSummary = "Igaunijas reģ. nr. / modelis: 999TST - LEXUS LM350H";
    await oneautoIngestHandler.commit(job());
    expect(written?.outvinReport?.vehicleInfo.modelSeries).toBe("");
    expect(written?.outvinReport?.vehicleInfo.model).toBe("Admina modelis");
  });

  it("sakrītoša reģistra modelis (NX 350h) - Decoder modelis aizpildās, atzīmes nav", async () => {
    m.start.mntSummary = "Igaunijas reģ. nr. / modelis: 999TST - LEXUS NX350H";
    await oneautoIngestHandler.commit(job());
    expect(written?.outvinReport?.vehicleInfo.modelSeries).toBe("NX");
    expect(written?.oneautoIngest?.decoderModelConflict).toBeUndefined();
  });
});

describe("Saglabātā summa bez 204 (veci ieraksti, piem. «€7.23»)", () => {
  it("parse atskaita 204 produktu vienreiz un pārvērš to par «nav datu»", () => {
    const raw = {
      lastFetchedVin: VIN,
      selectedProducts: ["vin_decoder", "oe_build_sheet", "oe_service_history", "oe_service_schedule"],
      lastCostEur: "€7.23",
      results: {
        vin_decoder: { ok: true, payload: DECODER, httpStatus: 200 },
        oe_build_sheet: { ok: true, payload: BUILD, httpStatus: 200 },
        oe_service_history: { ok: true, payload: { result: { service_events: [] } }, httpStatus: 200 },
        oe_service_schedule: { ok: true, payload: null, httpStatus: 204 },
      },
    };
    const once = parseOneautoIngestRaw(raw);
    expect(once.lastCostEur).toBe("5,13 €");
    expect(once.results.oe_service_schedule).toMatchObject({ ok: false, error: "no_data" });
    const twice = parseOneautoIngestRaw(JSON.parse(JSON.stringify(once)));
    expect(twice.lastCostEur).toBe("5,13 €");
    expect(oneautoChargedCostCents(twice.selectedProducts, twice.results)).toBe(513);
  });
});
