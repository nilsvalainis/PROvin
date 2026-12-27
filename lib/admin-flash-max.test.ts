import { describe, expect, it } from "vitest";
import {
  FLASH_MAX_DAILY_JOB_IDS,
  FLASH_MAX_DEFAULT_TIER,
  FLASH_MAX_JOBS,
  FLASH_MAX_OPERATOR_NOTES_MAX_LEN,
  clipFlashMaxOperatorNotes,
  FLASH_MAX_SUMMARY_ONLY_JOB_IDS,
  defaultFlashMaxJobBreadth,
  defaultFlashMaxSelection,
  expandFlashMaxMenuJobs,
  expandFlashMaxRunJobs,
  flashMaxJobBreadth,
  flashMaxJobModelTier,
  flashMaxSelectedJobs,
  flashMaxSelectionWithData,
  flashMaxUnavailableMenuJobs,
  formatFlashMaxNotice,
  isFlashMaxEmptyDataError,
  shouldSkipFlashMaxJob,
  summaryOnlyFlashMaxSelection,
} from "@/lib/admin-flash-max";
import { createDefaultSourceBlocks, emptyCsddFields, emptyVendorAvotuBlock } from "@/lib/admin-source-blocks";

describe("FLASH MAX jobs", () => {
  it("uses per-field models matching standalone ✨ buttons", () => {
    expect(FLASH_MAX_DEFAULT_TIER).toBe("gemini-flash");
    expect(FLASH_MAX_DAILY_JOB_IDS).toEqual([
      "mileage",
      "incidents",
      "csdd",
      "autodna",
      "carvertical",
      "carfax",
      "cc_vin",
      "dealer_comments",
      "dealer_service",
      "dealer_oil",
      "tirgus",
      "seller",
      "photo",
      "technical_risks",
      "inspection",
      "summary",
      "sources_comparison",
    ]);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "dealer_service" && j.group === "daily")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "carfax" && j.group === "daily")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "sources_comparison" && j.group === "daily")).toBe(true);
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "sources_comparison")!)).toBe("gemini-flash");
    expect(FLASH_MAX_JOBS.some((j) => j.id === "cc_vin" && j.group === "daily")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "asv" && j.group === "extra")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "finnik" && j.group === "extra")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "tirgus" && j.group === "daily")).toBe(true);
    // 17.11: noklusējumā atzīmēti visi darbi (arī «Citas sadaļas»), izņemot avotu salīdzinājumu.
    // 05.12 (Nils): bez oficiālās dīlera servisa vēstures un pārdošanas sludinājuma konteksta.
    expect(defaultFlashMaxSelection().selectedIds).toEqual(
      FLASH_MAX_JOBS.map((j) => j.id).filter((id) => !["sources_comparison", "dealer_service", "listing_sales"].includes(id)),
    );
    expect(defaultFlashMaxSelection().selectedIds).toEqual(expect.arrayContaining(["ltab", "tjekbil", "asv", "citi_avoti"]));
    expect(defaultFlashMaxSelection().selectedIds).not.toContain("dealer_service");
    expect(defaultFlashMaxSelection().selectedIds).not.toContain("listing_sales");
    expect(defaultFlashMaxSelection().selectedIds).not.toContain("sources_comparison");
    expect(FLASH_MAX_JOBS.some((j) => j.id === "ltab" && j.group === "extra")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "oneauto")).toBe(false);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "oneauto_oil" || j.id === "oneauto_service")).toBe(false);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "seller" && j.group === "daily")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "photo" && j.group === "daily")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "listing_sales" && j.group === "extra")).toBe(true);
    expect(FLASH_MAX_JOBS.some((j) => j.id === "price")).toBe(false);
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "csdd")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "autodna")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "carvertical")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "ltab")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "cc_vin")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "asv")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "dealer_comments")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "dealer_oil")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "mileage")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "technical_risks")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "inspection")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "summary")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "seller")!)).toBe("gemini-flash");
    expect(flashMaxJobModelTier(FLASH_MAX_JOBS.find((j) => j.id === "photo")!)).toBe("gemini-flash");
  });

  it("clips FLASH MAX operator notes for all selected agents", () => {
    expect(clipFlashMaxOperatorNotes("  labo visus tekstus pēc jaunā AutoDNA  ")).toBe(
      "labo visus tekstus pēc jaunā AutoDNA",
    );
    expect(clipFlashMaxOperatorNotes(null)).toBe("");
    expect(clipFlashMaxOperatorNotes("x".repeat(FLASH_MAX_OPERATOR_NOTES_MAX_LEN + 40))).toHaveLength(
      FLASH_MAX_OPERATOR_NOTES_MAX_LEN,
    );
  });

  it("lets the operator pick extras without changing daily defaults", () => {
    const picked = flashMaxSelectedJobs({
      selectedIds: ["csdd", "ltab", "summary"],
      tiers: defaultFlashMaxSelection().tiers,
      breadths: defaultFlashMaxSelection().breadths,
    });
    expect(picked.map((j) => j.id)).toEqual(["csdd", "ltab", "summary"]);
    expect(summaryOnlyFlashMaxSelection().selectedIds).toEqual([...FLASH_MAX_SUMMARY_ONLY_JOB_IDS]);
  });

  it("expands Citi avoti into one run per section", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.citi_avoti.sections = [
      { ...emptyVendorAvotuBlock(), comments: "", label: "AutoDNA LV", rawUnprocessedData: "x" },
      { ...emptyVendorAvotuBlock(), comments: "", label: "", rawUnprocessedData: "" },
    ];
    const job = FLASH_MAX_JOBS.find((j) => j.id === "citi_avoti")!;
    const runs = expandFlashMaxRunJobs([job], blocks);
    expect(runs.map((r) => r.runLabel)).toEqual(["AutoDNA LV", "Avots 2"]);
    expect(shouldSkipFlashMaxJob(job, blocks, { citiAvotiSectionIndex: 0 })).toBeNull();
    expect(shouldSkipFlashMaxJob(job, blocks, { citiAvotiSectionIndex: 1 })).toBe("no_source_data");
  });

  it("lets the operator run one Citi avoti section", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.citi_avoti.sections = [
      { ...emptyVendorAvotuBlock(), comments: "", label: "AutoDNA LV", rawUnprocessedData: "x" },
      { ...emptyVendorAvotuBlock(), comments: "", label: "CarVertical", rawUnprocessedData: "y" },
    ];
    const menu = expandFlashMaxMenuJobs(FLASH_MAX_JOBS, blocks);
    expect(menu.filter((j) => j.id.startsWith("citi_avoti")).map((j) => j.id)).toEqual([
      "citi_avoti:0",
      "citi_avoti:1",
    ]);
    const job = FLASH_MAX_JOBS.find((j) => j.id === "citi_avoti")!;
    const runs = expandFlashMaxRunJobs([job], blocks, ["citi_avoti:1"]);
    expect(runs.map((r) => r.runId)).toEqual(["citi_avoti:1"]);
    expect(runs[0]?.runLabel).toBe("CarVertical");
  });

  it("skips source comments when the block has no data", () => {
    const empty = createDefaultSourceBlocks();
    const csdd = FLASH_MAX_JOBS.find((j) => j.id === "csdd")!;
    expect(shouldSkipFlashMaxJob(csdd, empty)).toBe("no_source_data");
    expect(shouldSkipFlashMaxJob(FLASH_MAX_JOBS.find((j) => j.id === "sources_comparison")!, empty)).toBe(
      "no_source_data",
    );
    expect(shouldSkipFlashMaxJob(FLASH_MAX_JOBS.find((j) => j.id === "mileage")!, empty)).toBe(
      "no_mileage_data",
    );
  });

  it("does not skip CSDD when the form has data", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = { ...emptyCsddFields(), makeModel: "BMW 320d", comments: "" };
    expect(shouldSkipFlashMaxJob(FLASH_MAX_JOBS.find((j) => j.id === "csdd")!, blocks)).toBeNull();
  });

  it("treats empty-source API errors as skippable", () => {
    expect(isFlashMaxEmptyDataError("empty_source_data")).toBe(true);
    expect(isFlashMaxEmptyDataError("Trūkst avota datu — aizpildi tabulas vai laukus")).toBe(true);
    expect(isFlashMaxEmptyDataError("AI: neizdevās savienoties")).toBe(false);
  });

  it("summarizes mixed results", () => {
    expect(
      formatFlashMaxNotice([
        { id: "csdd", label: "CSDD", status: "ok" },
        { id: "autodna", label: "AutoDNA", status: "skipped", detail: "nav avota datu" },
        { id: "summary", label: "3. Kopsavilkums", status: "error", detail: "timeout" },
      ]),
    ).toMatch(/sagatavoti 1/);
  });

  it("runs mileage and incidents before sources, extras before tech, comparison last", () => {
    const ids = FLASH_MAX_JOBS.map((j) => j.id);
    expect(ids.indexOf("mileage")).toBeLessThan(ids.indexOf("csdd"));
    expect(ids.indexOf("incidents")).toBeLessThan(ids.indexOf("csdd"));
    expect(ids.indexOf("ltab")).toBeLessThan(ids.indexOf("technical_risks"));
    expect(ids.indexOf("citi_avoti")).toBeLessThan(ids.indexOf("technical_risks"));
    expect(ids.indexOf("summary")).toBeLessThan(ids.indexOf("sources_comparison"));
  });

  it("defaults summary trio to wide and other jobs to compact", () => {
    const sel = defaultFlashMaxSelection();
    expect(defaultFlashMaxJobBreadth("csdd")).toBe("compact");
    expect(defaultFlashMaxJobBreadth("summary")).toBe("wide");
    expect(defaultFlashMaxJobBreadth("technical_risks")).toBe("wide");
    expect(defaultFlashMaxJobBreadth("inspection")).toBe("wide");
    expect(sel.breadths.csdd).toBe("compact");
    expect(sel.breadths.summary).toBe("wide");
    const summaryJob = FLASH_MAX_JOBS.find((j) => j.id === "summary")!;
    expect(flashMaxJobBreadth(summaryJob, { ...sel, breadths: { ...sel.breadths, summary: "compact" } })).toBe(
      "compact",
    );
  });
});

describe("17.11: tukšās sadaļas izķeksētas", () => {
  const job = (id: string) => FLASH_MAX_JOBS.find((j) => j.id === id)!;

  it("sludinājuma sadaļas bez ievades tiek izlaistas, ar ievadi - nē", () => {
    const empty = createDefaultSourceBlocks();
    expect(shouldSkipFlashMaxJob(job("seller"), empty)).toBe("no_listing_data");
    expect(shouldSkipFlashMaxJob(job("listing_sales"), empty)).toBe("no_listing_data");
    // Tukšu foto lauku AI neaizpilda (bildes neredz), aizpildītu - slīpē (Nils 27.12).
    expect(shouldSkipFlashMaxJob(job("photo"), empty)).toBe("photo_text_empty");
    const withPaste = createDefaultSourceBlocks();
    withPaste.listing_analysis.listingPasteRaw = "BMW 320d, 2012, 335 000 km";
    expect(shouldSkipFlashMaxJob(job("seller"), withPaste)).toBeNull();
    expect(shouldSkipFlashMaxJob(job("listing_sales"), withPaste)).toBeNull();
    expect(shouldSkipFlashMaxJob(job("photo"), withPaste)).toBe("photo_text_empty");
    const sellerOnly = createDefaultSourceBlocks();
    sellerOnly.listing_analysis.extraSellerName = "SIA Auto";
    expect(shouldSkipFlashMaxJob(job("seller"), sellerOnly)).toBeNull();
    expect(shouldSkipFlashMaxJob(job("listing_sales"), sellerOnly)).toBe("no_listing_data");
  });

  it("27.12: ar roku aizpildītu lauku neizlaiž nekad - arī bez datiem un bildēm", () => {
    const b = createDefaultSourceBlocks();
    b.listing_analysis.photoAnalysis = "<p>Labais spārns ir citā tonī.</p>";
    b.listing_analysis.sellerPortrait = "Privātpersona, atsaucīga.";
    b.csdd.comments = "Apskates izietas laikā.";
    b.ltab.comments = "Viens negadījums.";
    for (const id of ["photo", "seller", "csdd", "ltab"]) expect(shouldSkipFlashMaxJob(job(id), b), id).toBeNull();
    expect(shouldSkipFlashMaxJob(job("mileage"), b)).toBe("no_mileage_data");
    expect(shouldSkipFlashMaxJob(job("mileage"), b, { hasText: true })).toBeNull();
    const unavailable = flashMaxUnavailableMenuJobs(expandFlashMaxMenuJobs(FLASH_MAX_JOBS, b), b, { mileage: "manual" });
    for (const id of ["photo", "seller", "csdd", "ltab", "mileage"]) expect(unavailable[id], id).toBeUndefined();
    expect(unavailable.autodna).toBe("no_source_data");
  });

  it("negadījumi, riski, apskate un kopsavilkums paliek arī bez datiem", () => {
    const empty = createDefaultSourceBlocks();
    for (const id of ["incidents", "technical_risks", "inspection", "summary"]) {
      expect(shouldSkipFlashMaxJob(job(id), empty)).toBeNull();
    }
  });

  it("noklusējuma izvēle bez datiem: paliek tikai sadaļas, kurām nevajag avotu", () => {
    const empty = createDefaultSourceBlocks();
    const unavailable = flashMaxUnavailableMenuJobs(expandFlashMaxMenuJobs(FLASH_MAX_JOBS, empty), empty);
    expect(unavailable.csdd).toBe("no_source_data");
    expect(unavailable.mileage).toBe("no_mileage_data");
    expect(unavailable.seller).toBe("no_listing_data");
    const picked = flashMaxSelectionWithData(defaultFlashMaxSelection(), unavailable);
    expect([...picked.selectedIds].sort()).toEqual(["incidents", "inspection", "summary", "technical_risks"]);
  });

  it("ja visam ir dati, izvēle nemainās (tas pats objekts)", () => {
    const sel = defaultFlashMaxSelection();
    expect(flashMaxSelectionWithData(sel, {})).toBe(sel);
  });

  it("servera 'trūkst sludinājuma ievades' kļūdas skaitās izlaists, ne kļūda", () => {
    expect(isFlashMaxEmptyDataError("missing_seller_input")).toBe(true);
    expect(isFlashMaxEmptyDataError("missing_listing_paste")).toBe(true);
    expect(isFlashMaxEmptyDataError("Ievadi papildus nosaukumu vai sludinājuma aprakstu")).toBe(true);
    expect(isFlashMaxEmptyDataError("rate_limited")).toBe(false);
  });
});

describe("FLASH MAX B2B noklusējums (Nils 01.12)", () => {
  it("B2B: klienta analīzes sadaļas neatķeksētas, pārējās kā parasti", async () => {
    const { defaultFlashMaxSelection, FLASH_MAX_B2B_UNCHECKED_IDS } = await import("@/lib/admin-flash-max");
    const b2b = defaultFlashMaxSelection({ b2b: true }).selectedIds;
    for (const id of ["tirgus", "seller", "photo", "technical_risks", "inspection", "summary", "sources_comparison"]) {
      expect(FLASH_MAX_B2B_UNCHECKED_IDS).toContain(id);
      expect(b2b).not.toContain(id);
    }
    expect(b2b).toEqual(expect.arrayContaining(["mileage", "incidents", "csdd", "autodna", "dealer_comments", "ltab"]));
    // Citām atskaitēm noklusējums nemainās.
    const plain = defaultFlashMaxSelection().selectedIds;
    expect(plain).toEqual(expect.arrayContaining(["tirgus", "seller", "photo", "technical_risks", "inspection", "summary"]));
    expect(defaultFlashMaxSelection({ b2b: false }).selectedIds).toEqual(plain);
  });
});
