import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BgJob } from "@/lib/admin-bg-jobs-core";
import { BgJobPermanentError } from "@/lib/admin-bg-jobs-core";
import { makeFieldOriginStamp } from "@/lib/ai-field-origin";
import { PROVIN_AI_PROMPT_VERSION } from "@/lib/ai-prompt-version";
import { recordAiRawOutput } from "@/lib/ai-raw-capture";
import { emptyOrderDraftWorkspace } from "@/lib/admin-order-draft-block-write-core";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

const SID = "cs_test_order_tasks_srv";
const BLOB = `https://abc.private.blob.vercel-storage.com/admin-source-pdf/${SID}/1-a.pdf`;
const VIN = "WBA5R1C0XLFH42873";
const ph = (n: number) => `ih_ph_${String(n).padStart(24, "0")}`;

const m = vi.hoisted(() => ({
  writeBlock: vi.fn(),
  writeWs: vi.fn(),
  readBlocks: vi.fn(),
  fetchPdf: vi.fn(),
  delPdf: vi.fn(),
  vendorParse: vi.fn(),
  ingestPdf: vi.fn(),
  csddHasData: vi.fn(),
  techFetch: vi.fn(),
  techApply: vi.fn(),
  readDraft: vi.fn(),
  importPhotos: vi.fn(),
  aiKey: vi.fn(),
  aiGuard: vi.fn(),
  genSummary: vi.fn(),
  genTech: vi.fn(),
  readBlock: vi.fn(),
  thecarapi: vi.fn(),
  joj: vi.fn(),
  writeEdits: vi.fn(),
  genMileage: vi.fn(),
  genIncidents: vi.fn(),
  genComparison: vi.fn(),
  genTirgus: vi.fn(),
  genListing: vi.fn(),
  genSeller: vi.fn(),
  genSource: vi.fn(),
  readStamps: vi.fn(),
  recordStamp: vi.fn(),
  vision: vi.fn(),
  polish: vi.fn(),
  recover: vi.fn(),
  fromNotes: vi.fn(),
}));

vi.mock("@/lib/manual-field-polish", () => ({ polishManualField: m.polish, recoverManualField: m.recover, writeFieldFromOwnNotes: m.fromNotes }));

vi.mock("@/lib/ai-field-origin-store", () => ({ readFieldOriginStamps: m.readStamps, recordAiFieldWrite: m.recordStamp }));

vi.mock("@/lib/admin-order-draft-block-write", () => ({
  writeOrderDraftBlock: m.writeBlock,
  writeOrderDraftWorkspace: m.writeWs,
  writeOrderDraftOrderEdits: m.writeEdits,
  readOrderDraftSourceBlocks: m.readBlocks,
  readOrderDraftBlock: m.readBlock,
}));
vi.mock("@/lib/thecarapi-cc-vin", () => ({ fetchThecarapiCcVinMerge: m.thecarapi }));
vi.mock("@/lib/joj-asv-api", () => ({ fetchJojAsvMerge: m.joj }));
vi.mock("@/lib/admin-source-pdf-blob-fetch", () => ({ fetchSourcePdfsFromBlob: m.fetchPdf, deleteSourcePdfBlobs: m.delPdf }));
vi.mock("@/lib/vendor-pdf-parse-core", () => ({ runVendorPdfParse: m.vendorParse }));
vi.mock("@/lib/pdf-source-ingest", () => ({ ingestSourcePdfFile: m.ingestPdf }));
vi.mock("@/lib/source-pdf-ai-extract", () => ({ csddParseHasData: m.csddHasData }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: m.techFetch }));
vi.mock("@/lib/csdd-tech-data-apply", () => ({ applyCsddTechDataToBlock: m.techApply, csddVinMatchesOrder: () => true }));
vi.mock("@/lib/source-health-store", () => ({ recordSourceOutcomes: vi.fn() }));
vi.mock("@/lib/admin-order-draft-store", () => ({ readOrderDraftUncached: m.readDraft }));
vi.mock("@/lib/admin-cc-vin-photo-store", () => ({ collectCcVinPhotoIdsFromWorkspace: () => new Set<string>() }));
vi.mock("@/lib/order-vin-scan-photo-import", () => ({ importVinScanAuctionPhotoGroupsToCcVin: m.importPhotos }));
vi.mock("@/lib/admin-ai-dispatch", () => ({ hasAnyAdminAiProviderKey: m.aiKey }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: m.aiGuard }));
vi.mock("@/lib/admin-ai-api-body", () => ({
  parseAiOrderContextFromBody: (b: Record<string, unknown>, sourceBlocks: unknown) => ({ ...b, sourceBlocks }),
}));
vi.mock("@/lib/admin-ai-summary", () => ({ generateSummaryAnalysisWithAi: m.genSummary }));
vi.mock("@/lib/admin-ai-technical-risks", () => ({ generateTechnicalRiskAnalysisWithAi: m.genTech }));
vi.mock("@/lib/admin-ai-mileage-comment", () => ({ generateMileageCommentWithAi: m.genMileage }));
vi.mock("@/lib/admin-ai-incidents-summary", () => ({ generateIncidentsSummaryWithAi: m.genIncidents }));
vi.mock("@/lib/admin-ai-sources-comparison", () => ({ generateSourcesComparisonWithAi: m.genComparison }));
vi.mock("@/lib/admin-ai-tirgus-market", () => ({ generateTirgusMarketWithAi: m.genTirgus }));
vi.mock("@/lib/admin-ai-listing-field", () => ({ generateListingFieldCommentWithAi: m.genListing }));
vi.mock("@/lib/listing-photo-vision-server", () => ({ runListingPhotoVision: m.vision }));
vi.mock("@/lib/admin-ai-seller", () => ({ generateSellerAnalysisWithAi: m.genSeller }));
vi.mock("@/lib/admin-ai-source-comment", () => ({ generateSourceCommentWithAi: m.genSource }));

import {
  aiFieldHandler,
  csddPdfParseHandler,
  csddTechFetchHandler,
  jojIngestHandler,
  thecarapiIngestHandler,
  vendorPdfParseHandler,
  vinScanPhotosHandler,
} from "@/lib/admin-bg-jobs-order-tasks-server";

function job(type: string, input: Record<string, unknown>): BgJob {
  const at = "2026-12-02T20:00:00.000Z";
  return { id: "jx0000001", sessionId: SID, type, label: "", status: "committing", input, contentKey: "k", attempts: 0, maxAttempts: 1, createdAt: at, updatedAt: at, log: [] };
}

/** Servera melnraksts atmiņā: rakstītāji izsauc mutate ar to, kas tur ir. */
let draft: OrderDraftWorkspaceBody;
let edits: Record<string, string>;

beforeEach(() => {
  vi.clearAllMocks();
  draft = emptyOrderDraftWorkspace();
  edits = {};
  m.writeEdits.mockImplementation(async (_sid: string, mutate: (e: Record<string, string>) => Record<string, string> | null) => {
    const fields = mutate({ ...edits });
    if (!fields) return { ok: true, written: false, attempts: 1 };
    edits = { ...edits, ...fields };
    return { ok: true, written: true, workspaceRevision: -1, attempts: 1 };
  });
  m.readBlocks.mockImplementation(async () => mergeSourceBlocksWithDefaults(draft.sourceBlocks));
  m.readBlock.mockImplementation(async (_sid: string, key: keyof WorkspaceSourceBlocks) => mergeSourceBlocksWithDefaults(draft.sourceBlocks)[key]);
  m.readDraft.mockImplementation(async () => ({ workspace: draft, workspaceRevision: 3 }));
  m.writeWs.mockImplementation(async (_sid: string, mutate: (ws: OrderDraftWorkspaceBody) => OrderDraftWorkspaceBody | null) => {
    const next = mutate({ ...draft, sourceBlocks: mergeSourceBlocksWithDefaults(draft.sourceBlocks) });
    if (!next) return { ok: true, written: false, attempts: 1 };
    draft = next;
    return { ok: true, written: true, workspaceRevision: 4, attempts: 1 };
  });
  m.writeBlock.mockImplementation(async (_sid: string, key: keyof WorkspaceSourceBlocks, mutate: (c: unknown, b: unknown) => unknown) => {
    const blocks = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    const next = mutate(blocks[key], blocks);
    if (next == null) return { ok: true, written: false, attempts: 1 };
    draft = { ...draft, sourceBlocks: { ...blocks, [key]: next } };
    return { ok: true, written: true, workspaceRevision: 4, attempts: 1 };
  });
  m.fetchPdf.mockResolvedValue([{ fileName: "a.pdf", buffer: new ArrayBuffer(8), url: BLOB }]);
  m.delPdf.mockResolvedValue(undefined);
  m.aiKey.mockReturnValue(true);
  m.aiGuard.mockResolvedValue({ ok: true });
  m.readStamps.mockResolvedValue({});
  m.recordStamp.mockResolvedValue(undefined);
});

describe("vendor_pdf_parse", () => {
  it("parsē ar saglabāto melnrakstu, ieraksta blokus, izdzēš pagaidu PDF", async () => {
    const base = createDefaultSourceBlocks();
    m.vendorParse.mockResolvedValue({
      status: 200,
      body: {
        ok: true,
        summary: "AutoDNA: 2 ieraksti",
        applied: ["a", "b"],
        changedKeys: ["autodna"],
        patchedSourceBlocks: { autodna: { ...base.autodna, mileagePasteRaw: "PDF" } },
      },
    });
    const r = await vendorPdfParseHandler.commit(job("vendor_pdf_parse", { target: "autodna", blobUrl: BLOB, fileName: "a.pdf" }));
    expect(m.vendorParse).toHaveBeenCalledWith(expect.objectContaining({ sessionId: SID, targetRaw: "autodna", fileName: "a.pdf" }));
    expect(r).toMatchObject({ title: "AutoDNA PDF: ielasīts", errorCode: null, draftUpdated: true });
    expect(r.detail).toContain("Aizpildīts: autodna (2 ieraksti)");
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).autodna.mileagePasteRaw).toBe("PDF");
    expect(m.delPdf).toHaveBeenCalledWith(SID, [BLOB]);
  });

  it("admina labojums citā laukā pa parsēšanas laiku paliek", async () => {
    const base = createDefaultSourceBlocks();
    m.vendorParse.mockImplementation(async () => {
      // Admins saglabā komentāru, kamēr AI lasa PDF.
      draft = { ...draft, sourceBlocks: { ...base, autodna: { ...base.autodna, comments: "admins" } } };
      return { status: 200, body: { ok: true, changedKeys: ["autodna"], patchedSourceBlocks: { autodna: { ...base.autodna, mileagePasteRaw: "PDF" } } } };
    });
    await vendorPdfParseHandler.commit(job("vendor_pdf_parse", { target: "autodna", blobUrl: BLOB, fileName: "a.pdf" }));
    const blocks = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    expect(blocks.autodna.comments).toBe("admins");
    expect(blocks.autodna.mileagePasteRaw).toBe("PDF");
  });

  it("parsēšanas kļūda -> kļūda bez melnraksta ieraksta; PDF paliek atkārtošanai", async () => {
    m.vendorParse.mockResolvedValue({ status: 422, body: { error: "extraction_failed", detail: "PDF nav CARFAX atskaite" } });
    await expect(vendorPdfParseHandler.commit(job("vendor_pdf_parse", { target: "carfax", blobUrl: BLOB, fileName: "a.pdf" }))).rejects.toBeInstanceOf(
      BgJobPermanentError,
    );
    expect(m.writeWs).not.toHaveBeenCalled();
    expect(m.delPdf).not.toHaveBeenCalled();
  });

  it("melnraksta ieraksta kļūda -> rezultātā draftError, PDF nedzēš", async () => {
    m.vendorParse.mockResolvedValue({ status: 200, body: { ok: true, changedKeys: ["ltab"], patchedSourceBlocks: { ltab: { ...createDefaultSourceBlocks().ltab, comments: "x" } } } });
    m.writeWs.mockResolvedValueOnce({ ok: false, error: "store_disabled", attempts: 1 });
    const r = await vendorPdfParseHandler.commit(job("vendor_pdf_parse", { target: "ltab", blobUrl: BLOB, fileName: "a.pdf" }));
    expect(r).toMatchObject({ draftUpdated: false, draftError: "store_disabled" });
    expect(String(r.detail)).toContain("neierakstījās");
    expect(m.delPdf).not.toHaveBeenCalled();
  });

  it("atcelts -> pagaidu PDF izdzēsts", async () => {
    await vendorPdfParseHandler.cleanup!(job("vendor_pdf_parse", { target: "autodna", blobUrl: BLOB, fileName: "a.pdf" }));
    expect(m.delPdf).toHaveBeenCalledWith(SID, [BLOB]);
  });
});

describe("csdd_pdf_parse", () => {
  it("PDF lauki -> CSDD bloks (operatora lauki paliek)", async () => {
    m.ingestPdf.mockResolvedValue({
      result: { rawUnprocessedData: "VIN WBA5R1C0XLFH42873", fields: { ...createDefaultSourceBlocks().csdd, makeModel: "BMW 530E" }, meta: {} },
      plan: "local_parser",
      extract: {},
    });
    m.csddHasData.mockReturnValue(true);
    const r = await csddPdfParseHandler.commit(job("csdd_pdf_parse", { blobUrl: BLOB, fileName: "csdd.pdf" }));
    expect(r).toMatchObject({ title: "CSDD PDF: ielasīts", draftUpdated: true });
    expect(String(r.detail)).toContain("lokālais parsers");
    const csdd = mergeSourceBlocksWithDefaults(draft.sourceBlocks).csdd;
    expect(csdd.makeModel).toBe("BMW 530E");
    expect(csdd.rawUnprocessedData).toContain("WBA5R1C0XLFH42873");
  });

  it("nav datu -> kļūda, neko neraksta", async () => {
    m.ingestPdf.mockResolvedValue({ result: { fields: null }, plan: "ai", extract: {} });
    m.csddHasData.mockReturnValue(false);
    await expect(csddPdfParseHandler.commit(job("csdd_pdf_parse", { blobUrl: BLOB, fileName: "c.pdf" }))).rejects.toThrow(/Neizdevās izvilkt/);
    expect(m.writeBlock).not.toHaveBeenCalled();
  });
});

describe("csdd_tech_fetch", () => {
  it("atrasts -> ieraksta CSDD bloku", async () => {
    m.techFetch.mockResolvedValue({ found: true, message: "Ielasīts no CSDD", data: { vin: VIN } });
    m.techApply.mockImplementation((cur: object) => ({ ...cur, makeModel: "BMW" }));
    const r = await csddTechFetchHandler.commit(job("csdd_tech_fetch", { nr1: VIN, orderVin: VIN }));
    expect(m.techFetch).toHaveBeenCalledWith(VIN, "admin");
    expect(r).toMatchObject({ title: "CSDD reģistrs: ielasīts", errorCode: null, draftUpdated: true });
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).csdd.makeModel).toBe("BMW");
  });

  it("nav atrasts -> rezultāts ar kodu, neko neraksta", async () => {
    m.techFetch.mockResolvedValue({ found: false, message: "Nav atrasts" });
    const r = await csddTechFetchHandler.commit(job("csdd_tech_fetch", { nr1: VIN, orderVin: VIN }));
    expect(r).toMatchObject({ errorCode: "not_found", draftUpdated: false, detail: "Nav atrasts" });
    expect(m.writeBlock).not.toHaveBeenCalled();
  });
});

describe("vin_scan_photos", () => {
  it("ielādētās bildes -> cc_vin galerija (esošās paliek)", async () => {
    const base = createDefaultSourceBlocks();
    draft = {
      ...draft,
      sourceBlocks: { ...base, cc_vin: { ...base.cc_vin, comments: "admins", photoGroups: [{ id: `ih_phg_${"a".repeat(24)}`, title: "Esošā", photos: [{ id: ph(9) }] }] } },
    };
    m.importPhotos.mockResolvedValue({
      groups: [{ title: "Copart 2021 · lot 1", photos: [{ id: ph(1), sourceUrl: "https://img/1.jpg" }, { id: ph(2), sourceUrl: "https://img/2.jpg" }] }],
      failed: 1,
      failedUrls: ["https://img/3.jpg"],
    });
    const r = await vinScanPhotosHandler.commit(job("vin_scan_photos", { groups: [{ title: "Copart 2021 · lot 1", urls: ["https://img/1.jpg", "https://img/2.jpg", "https://img/3.jpg"] }] }));
    expect(r).toMatchObject({ title: "VIN SCAN bildes: ielādētas", failed: 1, draftUpdated: true, detail: "Pievienotas 2 no 3. Neizdevās: 1." });
    const cc = mergeSourceBlocksWithDefaults(draft.sourceBlocks).cc_vin;
    expect(cc.comments).toBe("admins");
    expect(cc.photoGroups?.map((g) => g.photos.length)).toEqual([1, 2]);
  });

  it("nekas jauns -> neraksta", async () => {
    m.importPhotos.mockResolvedValue({ groups: [], failed: 0, failedUrls: [] });
    const r = await vinScanPhotosHandler.commit(job("vin_scan_photos", { groups: [{ title: "X", urls: ["https://img/1.jpg"] }] }));
    expect(r).toMatchObject({ draftUpdated: false, detail: "Jaunu bilžu nav (jau galerijā)." });
    expect(m.writeBlock).not.toHaveBeenCalled();
  });
});

describe("ai_field: manuāli labots lauks (17.12)", () => {
  const MANUAL = "Ražotāja intervāls nav droši zināms. Pirmā reģistrācija Beļģijā 2017. gadā, vienam īpašniekam.";
  const input = {
    field: "summary",
    existingDraftPlain: MANUAL,
    operatorNotes: "jauns fakts no AutoDNA",
    modelTier: "",
    vin: VIN,
    listingUrl: "",
    customerName: "",
    notes: "",
    internalComment: "",
    mileageComment: "",
    sourcesComparisonComment: "",
  };

  beforeEach(async () => {
    draft = { ...draft, iriss: `<p>${MANUAL}</p>` };
    const { makeFieldOriginStamp } = await import("@/lib/ai-field-origin");
    // Pēdējais AI ieraksts bija cits teksts -> operators labojis ar roku.
    m.readStamps.mockResolvedValue({ summary: makeFieldOriginStamp("AI vecais kopsavilkums.") });
  });

  it("papildināšanas režīms: manuālais teksts ir bāze promptā; fakti saglabāti -> ieraksta, nospiedums manualBase", async () => {
    const out = `${MANUAL} 2022. gadā auto ievests Latvijā.`;
    m.genSummary.mockImplementation(async () => {
      recordAiRawOutput("modelis-x", "Neapstrādāts modeļa teksts.");
      return out;
    });
    const r = await aiFieldHandler.commit(job("ai_field", input));
    // 27.12: prompta versija un neapstrādātais modeļa teksts paliek darba datos.
    expect(r.aiTrace).toEqual({ promptVersion: PROVIN_AI_PROMPT_VERSION, raw: [{ model: "modelis-x", text: "Neapstrādāts modeļa teksts." }] });
    expect(draft.iriss).not.toContain("Neapstrādāts");
    const notes = (m.genSummary.mock.calls[0]?.[0] as { operatorNotes: string }).operatorNotes;
    expect(notes).toContain("PAPILDINĀŠANAS REŽĪMS");
    expect(notes).toContain(MANUAL);
    expect(notes.indexOf(MANUAL)).toBeLessThan(notes.indexOf("jauns fakts no AutoDNA"));
    expect(r).toMatchObject({ errorCode: null, draftUpdated: true });
    expect(draft.iriss).toContain("2022. gadā auto ievests");
    expect(m.recordStamp).toHaveBeenCalledWith(SID, "summary", expect.stringContaining("2022. gadā"), { manualBase: true });
  });

  it("AI izmeta «nav droši zināms» un Beļģiju -> lauks paliek, kļūda ar pazudušajiem faktiem", async () => {
    // 17.12 (6. kārta): kopsavilkums pārbauda manuālos faktus pats (pirms garuma saīsināšanas) un met ManualFactsLostError.
    const { ManualFactsLostError, findLostManualFacts } = await import("@/lib/ai-field-origin");
    const gen = "Ražotāja intervāls 30 000 km / 24 mēn. Pirmā reģistrācija 2017. gadā, vienam īpašniekam.";
    m.genSummary.mockImplementation(async (ctx: { manualBasePlain?: string }) => {
      const lost = findLostManualFacts(ctx.manualBasePlain ?? "", gen);
      if (lost.length) throw new ManualFactsLostError(lost);
      return gen;
    });
    await expect(aiFieldHandler.commit(job("ai_field", input))).rejects.toThrow(/Ar roku labots lauks nav mainīts.*nav droši zināms.*Beļģij/);
    expect((m.genSummary.mock.calls[0]?.[0] as { manualBasePlain?: string }).manualBasePlain).toBe(MANUAL);
    expect(draft.iriss).toBe(`<p>${MANUAL}</p>`);
    expect(m.recordStamp).not.toHaveBeenCalled();
  });

  it("«pārrakstīt pilnībā» (overwriteManual) -> parastais režīms, ieraksta, nospiedums bez manualBase", async () => {
    m.genSummary.mockResolvedValue("Pilnīgi jauns kopsavilkums.");
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, overwriteManual: true }));
    expect((m.genSummary.mock.calls[0]?.[0] as { operatorNotes: string }).operatorNotes).toBe("jauns fakts no AutoDNA");
    expect(r).toMatchObject({ draftUpdated: true });
    expect(m.recordStamp).toHaveBeenCalledWith(SID, "summary", "Pilnīgi jauns kopsavilkums.", { manualBase: false });
  });

  it("AI lauks (nospiedums sakrīt) -> parastais režīms", async () => {
    const { makeFieldOriginStamp } = await import("@/lib/ai-field-origin");
    m.readStamps.mockResolvedValue({ summary: makeFieldOriginStamp(MANUAL) });
    m.genSummary.mockResolvedValue("Jauns AI teksts.");
    await aiFieldHandler.commit(job("ai_field", input));
    expect((m.genSummary.mock.calls[0]?.[0] as { operatorNotes: string }).operatorNotes).toBe("jauns fakts no AutoDNA");
  });
});

describe("ai_field", () => {
  const input = {
    field: "summary",
    existingDraftPlain: "",
    operatorNotes: "",
    modelTier: "",
    vin: VIN,
    listingUrl: "",
    customerName: "",
    notes: "",
    internalComment: "",
    mileageComment: "",
    sourcesComparisonComment: "",
  };

  it("ģenerē ar saglabāto melnrakstu un ieraksta lauku (teksts arī rezultātā)", async () => {
    m.genSummary.mockResolvedValue("Kopsavilkums: viss labi.");
    const r = await aiFieldHandler.commit(job("ai_field", input));
    expect(m.genSummary).toHaveBeenCalledWith(expect.objectContaining({ sessionId: SID, vin: VIN }));
    expect(r).toMatchObject({ title: "AI komentārs (kopsavilkums): gatavs", errorCode: null, draftUpdated: true, text: "Kopsavilkums: viss labi." });
    expect(draft.iriss).toContain("Kopsavilkums");
  });

  it("admins pa to laiku rakstīja laukā -> nepārraksta", async () => {
    draft = { ...draft, iriss: "<p>Admina teksts</p>" };
    m.genSummary.mockResolvedValue("AI teksts");
    const r = await aiFieldHandler.commit(job("ai_field", input));
    expect(r).toMatchObject({ errorCode: "field_changed", draftUpdated: false, text: "AI teksts" });
    expect(draft.iriss).toBe("<p>Admina teksts</p>");
  });

  it("tehniskie riski: karte saglabā admina «slēpt izmaksas»", async () => {
    draft = { ...draft, technicalRiskMap: { hide_cost_bands: true } as never };
    m.genTech.mockResolvedValue({ text: "Riski", technicalRiskMap: { risks: [] } });
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "technical_risks" }));
    expect(r).toMatchObject({ draftUpdated: true });
    expect(draft.technicalRiskMap).toMatchObject({ risks: [], hide_cost_bands: true });
  });

  it("nobraukuma komentārs -> tikai `orderEdits.mileageComment` (citi lauki paliek)", async () => {
    edits = { notes: "klienta piezīme", internalComment: "<p>Admina negadījumi</p>" };
    m.genMileage.mockResolvedValue("Nobraukums atbilst.");
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "mileage" }));
    expect(r).toMatchObject({ title: "AI komentārs (nobraukums): gatavs", errorCode: null, draftUpdated: true });
    expect(edits.mileageComment).toContain("Nobraukums atbilst");
    expect(edits.notes).toBe("klienta piezīme");
    expect(edits.internalComment).toBe("<p>Admina negadījumi</p>");
    expect(m.writeWs).not.toHaveBeenCalled();
  });

  it("negadījumu kopsavilkums: admins pa to laiku rakstīja -> nepārraksta, teksts rezultātā", async () => {
    edits = { internalComment: "<p>Admins raksta</p>" };
    m.genIncidents.mockResolvedValue("AI negadījumi");
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "incidents", existingDraftPlain: "" }));
    expect(r).toMatchObject({ errorCode: "field_changed", draftUpdated: false, text: "AI negadījumi" });
    expect(edits.internalComment).toBe("<p>Admins raksta</p>");
  });

  it("avotu salīdzinājums: lauks nemainīts kopš sākuma -> ieraksta", async () => {
    edits = { sourcesComparisonComment: "<p>vecais</p>" };
    m.genComparison.mockResolvedValue("Jaunais salīdzinājums");
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "sources_comparison", existingDraftPlain: "vecais" }));
    expect(r).toMatchObject({ draftUpdated: true, errorCode: null });
    expect(edits.sourcesComparisonComment).toContain("Jaunais salīdzinājums");
  });

  it("tirgus analīze -> tirgus bloks (tukši AI lauki neaizstāj esošos)", async () => {
    const b = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    draft = { ...draft, sourceBlocks: { ...b, tirgus: { ...b.tirgus, listingCreated: "01.11.2026" } } };
    m.genTirgus.mockResolvedValue({ comments: "Cena atbilst tirgum.", listedForSale: "14", listingCreated: "", priceDrop: "-500" });
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "tirgus" }));
    expect(r).toMatchObject({ draftUpdated: true, tirgus: { listedForSale: "14", priceDrop: "-500" } });
    const t = mergeSourceBlocksWithDefaults(draft.sourceBlocks).tirgus;
    expect(t).toMatchObject({ listedForSale: "14", listingCreated: "01.11.2026", priceDrop: "-500" });
    expect(t.comments).toContain("Cena atbilst");
  });

  it("sludinājuma foto analīze un pārdevējs -> listing_analysis lauki", async () => {
    m.genListing.mockResolvedValue("Foto: bez bojājumiem");
    m.genSeller.mockResolvedValue("Pārdevējs: dīleris");
    await aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_photo" }));
    await aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_seller", extraSellerName: "Auto SIA" }));
    expect(m.genListing).toHaveBeenCalledWith(expect.objectContaining({ field: "photoAnalysis" }));
    expect(m.genSeller).toHaveBeenCalledWith(expect.objectContaining({ extraSellerName: "Auto SIA" }));
    const la = mergeSourceBlocksWithDefaults(draft.sourceBlocks).listing_analysis;
    expect(la.photoAnalysis).toContain("bez bojājumiem");
    expect(la.sellerPortrait).toContain("dīleris");
  });

  it("25.12 foto izmēģinājums: tikai ar komandu, cilvēka tekstu neaiztiek, «apstiprinu» bez AI", async () => {
    const photo = (extra: Record<string, unknown>) => aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_photo", ...extra }));
    const setPhoto = (t: string) => {
      const b = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
      draft = { ...draft, sourceBlocks: { ...b, listing_analysis: { ...b.listing_analysis, photoAnalysis: t } } };
    };
    m.vision.mockResolvedValue({ text: "Uz kreisā sliekšņa redzama rūsa.", notes: [], detail: "NEAPSTIPRINĀTS. Pārbaudi: 3. bilde" });
    const r = await photo({ operatorNotes: "skati bildes 10" });
    expect(m.vision).toHaveBeenCalledWith(SID, expect.anything(), 10);
    expect(r).toMatchObject({ draftUpdated: true, detail: expect.stringContaining("NEAPSTIPRINĀTS") });
    expect(m.recordStamp).toHaveBeenLastCalledWith(SID, "listing_photo", "Uz kreisā sliekšņa redzama rūsa.", { manualBase: false });

    m.readStamps.mockResolvedValue({ listing_photo: makeFieldOriginStamp("Uz kreisā sliekšņa redzama rūsa.") });
    await photo({ operatorNotes: "apstiprinu", existingDraftPlain: "Uz kreisā sliekšņa redzama rūsa." });
    expect(m.recordStamp).toHaveBeenLastCalledWith(SID, "listing_photo", "Uz kreisā sliekšņa redzama rūsa.", { manualBase: false, reviewed: true });

    setPhoto("Nila teksts par bildēm.");
    await expect(photo({ operatorNotes: "skati bildes", existingDraftPlain: "Nila teksts par bildēm." })).rejects.toThrow("ar roku rakstīts teksts");
    expect(m.vision).toHaveBeenCalledTimes(1);
    expect(m.genListing).not.toHaveBeenCalled();
  });

  it("avota komentārs (dīlera servisa vēsture) -> tikai šis lauks; cits avots paliek", async () => {
    const b = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    draft = { ...draft, sourceBlocks: { ...b, csdd: { ...b.csdd, comments: "<p>CSDD admina</p>" } } };
    m.genSource.mockResolvedValue("Servisa vēsture pilna.");
    const r = await aiFieldHandler.commit(
      job("ai_field", { ...input, field: "source_comment", blockKey: "auto_records", targetField: "serviceHistoryNotes" }),
    );
    expect(m.genSource).toHaveBeenCalledWith(expect.objectContaining({ blockKey: "auto_records", targetField: "serviceHistoryNotes", sessionId: SID }));
    expect(r).toMatchObject({ title: "AI avota komentārs (auto_records): gatavs", draftUpdated: true });
    const nb = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    expect(nb.auto_records.serviceHistoryNotes).toContain("Servisa vēsture pilna");
    expect(nb.auto_records.comments).toBe(b.auto_records.comments);
    expect(nb.csdd.comments).toBe("<p>CSDD admina</p>");
  });

  it("FlashMax: pārdošanas konteksts -> listing_analysis.listingSalesContext; nav sludinājuma teksta -> «nav datu» kļūda", async () => {
    m.genListing.mockResolvedValue("Pārdošanas konteksts: ilgi tirgū");
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_sales" }));
    expect(m.genListing).toHaveBeenCalledWith(expect.objectContaining({ field: "listingSalesContext" }));
    expect(r).toMatchObject({ draftUpdated: true, errorCode: null });
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).listing_analysis.listingSalesContext).toContain("ilgi tirgū");
    m.genListing.mockRejectedValue(new Error("missing_listing_paste"));
    const again = { ...input, field: "listing_sales", existingDraftPlain: "Pārdošanas konteksts: ilgi tirgū" };
    const { makeFieldOriginStamp } = await import("@/lib/ai-field-origin");
    m.readStamps.mockResolvedValue({ listing_sales: makeFieldOriginStamp("Pārdošanas konteksts: ilgi tirgū") });
    await expect(aiFieldHandler.commit(job("ai_field", again))).rejects.toThrow("Nav iekopēta sludinājuma teksta.");
    // 27.12: to pašu tekstu rakstījis operators -> avota nav, bet lauku noslīpē.
    m.readStamps.mockResolvedValue({});
    m.polish.mockResolvedValue("Pārdošanas konteksts: auto ilgi ir tirgū.");
    expect(await aiFieldHandler.commit(job("ai_field", again))).toMatchObject({ draftUpdated: true });
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).listing_analysis.listingSalesContext).toContain("auto ilgi ir tirgū");
  });

  it("27.12: ar roku rakstīta foto analīze -> noslīpēta ierakstīta, citiem laukiem paliek kā cilvēka fakts", async () => {
    const b = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    const own = "labais sparns cita toni";
    draft = { ...draft, sourceBlocks: { ...b, listing_analysis: { ...b.listing_analysis, photoAnalysis: own } } };
    const { makeFieldOriginStamp } = await import("@/lib/ai-field-origin");
    m.readStamps.mockResolvedValue({ listing_photo: makeFieldOriginStamp("vecs AI teksts") });
    m.genListing.mockResolvedValue("Labais spārns ir citā tonī.");
    await aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_photo", existingDraftPlain: own }));
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).listing_analysis.photoAnalysis).toContain("Labais spārns ir citā tonī.");
    expect(m.recordStamp).toHaveBeenLastCalledWith(SID, "listing_photo", "Labais spārns ir citā tonī.", { manualBase: true, reviewed: true });
  });

  it("27.12: ✨ logā ierakstītais aiziet foto analīzei arī tukšam laukam; FLASH MAX kopējās piezīmes - ne", async () => {
    m.readStamps.mockResolvedValue({});
    m.genListing.mockResolvedValue("Uz sliekšņiem redzama rūsa.");
    const run = (x: Record<string, unknown>) => aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_photo", operatorNotes: "uz sliekšņiem rūsa", ...x }));
    expect(await run({})).toMatchObject({ draftUpdated: true });
    expect(m.genListing).toHaveBeenLastCalledWith(expect.objectContaining({ photoOwnNotes: "uz sliekšņiem rūsa" }));
    expect(m.recordStamp).toHaveBeenLastCalledWith(SID, "listing_photo", "Uz sliekšņiem redzama rūsa.", { manualBase: false, reviewed: true });
    await run({ sharedNotes: true, existingDraftPlain: "Uz sliekšņiem redzama rūsa." });
    expect(m.genListing).toHaveBeenLastCalledWith(expect.objectContaining({ photoOwnNotes: "" }));
  });

  it("27.12: citam laukam bez avota datiem ✨ logā ierakstītais ir pietiekams pamats", async () => {
    m.readStamps.mockResolvedValue({});
    m.genListing.mockRejectedValue(new Error("missing_listing_paste"));
    m.fromNotes.mockResolvedValue("Auto tirgū ir 244 dienas.");
    expect(await aiFieldHandler.commit(job("ai_field", { ...input, field: "listing_sales", operatorNotes: "tirgū 244 dienas" }))).toMatchObject({ draftUpdated: true });
    expect(m.fromNotes).toHaveBeenCalledWith(expect.objectContaining({ notes: "tirgū 244 dienas" }));
  });

  it("27.12: AI papildinātā versija izmeta operatora faktu -> to ieliek atpakaļ; ja nesanāk, teksts paliek", async () => {
    const own = "Zobsiksna mainīta pie 210 000 km Vācijā.";
    edits = { mileageComment: own };
    m.readStamps.mockResolvedValue({});
    m.genMileage.mockResolvedValue("Nobraukums aug vienmērīgi.");
    m.recover.mockResolvedValueOnce(null);
    const j = () => job("ai_field", { ...input, field: "mileage", existingDraftPlain: own });
    await expect(aiFieldHandler.commit(j())).rejects.toThrow("Ar roku labots lauks nav mainīts");
    expect(edits.mileageComment).toBe(own);
    m.recover.mockResolvedValueOnce("Nobraukums aug vienmērīgi. Zobsiksna mainīta pie 210 000 km Vācijā.");
    expect(await aiFieldHandler.commit(j())).toMatchObject({ draftUpdated: true });
    expect(m.recover).toHaveBeenLastCalledWith(expect.objectContaining({ manual: own, augmented: "Nobraukums aug vienmērīgi." }));
    expect(edits.mileageComment).toContain("210 000 km");
  });

  it("FlashMax: komentāra platums nonāk avota komentāra ģenerēšanā", async () => {
    m.genSource.mockResolvedValue("CSDD plaši");
    await aiFieldHandler.commit(job("ai_field", { ...input, field: "source_comment", blockKey: "csdd", commentBreadth: "wide" }));
    expect(m.genSource).toHaveBeenCalledWith(expect.objectContaining({ blockKey: "csdd", commentBreadth: "wide" }));
  });

  it("avota komentārs: admins pa to laiku rakstīja -> nepārraksta", async () => {
    const b = mergeSourceBlocksWithDefaults(draft.sourceBlocks);
    draft = { ...draft, sourceBlocks: { ...b, csdd: { ...b.csdd, comments: "<p>Admins</p>" } } };
    m.genSource.mockResolvedValue("AI CSDD");
    const r = await aiFieldHandler.commit(job("ai_field", { ...input, field: "source_comment", blockKey: "csdd" }));
    expect(r).toMatchObject({ errorCode: "field_changed", draftUpdated: false, text: "AI CSDD" });
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).csdd.comments).toBe("<p>Admins</p>");
  });

  it("AI nav atļauts -> kļūda bez ģenerēšanas", async () => {
    m.aiGuard.mockResolvedValue({ ok: false, error: "ai_demo_only", detail: "AI tikai DEMO" });
    await expect(aiFieldHandler.commit(job("ai_field", input))).rejects.toThrow("AI tikai DEMO");
    expect(m.genSummary).not.toHaveBeenCalled();
  });
});

describe("thecarapi_ingest", () => {
  it("bloks no TheCarApi -> cc_vin; admina komentārs, kas mainīts pa to laiku, paliek", async () => {
    const base = createDefaultSourceBlocks();
    m.thecarapi.mockImplementation(async ({ prev }: { prev: WorkspaceSourceBlocks["cc_vin"] }) => {
      draft = { ...draft, sourceBlocks: { ...base, cc_vin: { ...base.cc_vin, comments: "admins" } } };
      return {
        block: { ...prev, rawUnprocessedData: "TheCarApi dati" },
        parse: { status: "found", summary: "2 izsoles" },
        records: [],
        used: 5,
        cap: 100000,
        fromCache: false,
        cachedAt: "2026-12-02T20:00:00.000Z",
      };
    });
    const r = await thecarapiIngestHandler.commit(job("thecarapi_ingest", { vin: VIN, skipCache: false }));
    expect(m.thecarapi).toHaveBeenCalledWith(expect.objectContaining({ vin: VIN, sessionId: SID, skipCache: false }));
    expect(r).toMatchObject({ title: "TheCarApi: ielasīts", errorCode: null, draftUpdated: true, used: 5, cap: 100000, parseStatus: "found" });
    const cc = mergeSourceBlocksWithDefaults(draft.sourceBlocks).cc_vin;
    expect(cc.rawUnprocessedData).toBe("TheCarApi dati");
    expect(cc.comments).toBe("admins");
  });

  it("izslēgts -> neko neraksta, kods joslai", async () => {
    m.thecarapi.mockResolvedValue({ error: "thecarapi_disabled", parse: { status: "skipped", summary: "izslēgts" }, records: [], used: 0, cap: 0 });
    const r = await thecarapiIngestHandler.commit(job("thecarapi_ingest", { vin: VIN, skipCache: false }));
    expect(r).toMatchObject({ errorCode: "thecarapi_disabled", draftUpdated: false });
    expect(m.writeBlock).not.toHaveBeenCalled();
  });
});

describe("joj_ingest", () => {
  it("maksas darbs: neparedzēta kļūda -> «nav zināms»", () => {
    expect(jojIngestHandler.commitFailureUncertain).toBe(true);
  });

  it("atrasts -> ASV bloks, komentāri paliek", async () => {
    const base = createDefaultSourceBlocks();
    draft = { ...draft, sourceBlocks: { ...base, asv: { ...base.asv, comments: "admina" } } };
    m.joj.mockImplementation(async ({ prev }: { prev: WorkspaceSourceBlocks["asv"] }) => ({
      parse: { status: "found", summary: "Copart 2021" },
      block: { ...prev, comments: "", jojIngest: { ...prev.jojIngest, status: "found", lastFetchedVin: VIN } },
      jojIngest: { ...(prev.jojIngest ?? {}), status: "found", lastFetchedVin: VIN, lot: "12345678", lotDomain: "copart_com" },
      storedPhotoGroups: [],
      failedPhotoGroups: [],
      costUsd: "0,05 $",
    }));
    const r = await jojIngestHandler.commit(job("joj_ingest", { vin: VIN, listingUrl: "", skipCache: false }));
    expect(r).toMatchObject({ title: "JoJ: ielasīts", errorCode: null, draftUpdated: true });
    const asv = mergeSourceBlocksWithDefaults(draft.sourceBlocks).asv;
    expect(asv.comments).toBe("admina");
    expect(asv.jojIngest?.lot).toBe("12345678");
  });

  it("nav atslēgas -> tikai statuss", async () => {
    m.joj.mockResolvedValue({
      error: "missing_joj_credentials",
      parse: { status: "config_missing", summary: "Nav atslēgas" },
      block: createDefaultSourceBlocks().asv,
      jojIngest: { status: "skipped", summary: "Nav atslēgas" },
      storedPhotoGroups: [],
      failedPhotoGroups: [],
      costUsd: "",
    });
    const r = await jojIngestHandler.commit(job("joj_ingest", { vin: VIN, listingUrl: "", skipCache: false }));
    expect(r).toMatchObject({ title: "JoJ: nav atslēgas", errorCode: "missing_joj_credentials" });
    expect(mergeSourceBlocksWithDefaults(draft.sourceBlocks).asv.jojIngest?.status).toBe("skipped");
  });
});
