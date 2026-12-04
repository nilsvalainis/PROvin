import { describe, expect, it, vi } from "vitest";
import { buildBgJob, decideBgJobCreate, type BgJob } from "@/lib/admin-bg-jobs-core";
import {
  AI_FIELD_JOB_TYPE,
  applyParsedBlocksToCurrent,
  CSDD_PDF_JOB_TYPE,
  CSDD_TECH_JOB_TYPE,
  isOrderTaskJobType,
  orderTaskDoneTitle,
  parseOrderTaskJobInput,
  VENDOR_PDF_JOB_TYPE,
  vendorPdfNoticeText,
  VIN_SCAN_PHOTOS_JOB_TYPE,
} from "@/lib/admin-bg-jobs-order-tasks";
import { bgJobBannerLine, bgJobConfirmTexts } from "@/lib/admin-bg-jobs-view";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";

const SID = "cs_test_order_tasks";
const BLOB = `https://abc.private.blob.vercel-storage.com/admin-source-pdf/${SID}/1733170000000-autodna.pdf`;
const VIN = "WBA5R1C09LFZ00102";

describe("parseOrderTaskJobInput", () => {
  it("avota PDF: tikai šī pasūtījuma Blob ceļš un zināms bloks; scope = bloks", () => {
    const ok = parseOrderTaskJobInput(VENDOR_PDF_JOB_TYPE, SID, { target: "autodna", blobUrl: BLOB, fileName: "a.pdf" });
    expect(ok).toMatchObject({ ok: true, spec: { scope: "autodna", input: { target: "autodna", blobUrl: BLOB, fileName: "a.pdf" } } });
    expect(ok.ok && ok.spec.label).toBe("AutoDNA PDF · a.pdf");
    const otherOrder = BLOB.replace(SID, "cs_cits_pasutijums");
    expect(parseOrderTaskJobInput(VENDOR_PDF_JOB_TYPE, SID, { target: "autodna", blobUrl: otherOrder })).toEqual({ ok: false, error: "invalid_blob_url" });
    expect(parseOrderTaskJobInput(VENDOR_PDF_JOB_TYPE, SID, { target: "nav_tads", blobUrl: BLOB })).toEqual({ ok: false, error: "invalid_target" });
    expect(parseOrderTaskJobInput(VENDOR_PDF_JOB_TYPE, SID, { target: "autodna", blobUrl: "http://evil.example/x.pdf" })).toEqual({
      ok: false,
      error: "invalid_blob_url",
    });
  });

  it("CSDD PDF: bez scope; faila nosaukums attīrīts", () => {
    const r = parseOrderTaskJobInput(CSDD_PDF_JOB_TYPE, SID, { blobUrl: BLOB, fileName: "csdd\u0000.pdf" });
    expect(r).toMatchObject({ ok: true, spec: { input: { blobUrl: BLOB, fileName: "csdd.pdf" } } });
    expect(r.ok && r.spec.scope).toBeUndefined();
  });

  it("CSDD reģistrs: VIN vai numurzīme, citādi kļūda", () => {
    expect(parseOrderTaskJobInput(CSDD_TECH_JOB_TYPE, SID, { nr1: VIN.toLowerCase(), orderVin: VIN })).toMatchObject({
      ok: true,
      spec: { input: { nr1: VIN, orderVin: VIN } },
    });
    expect(parseOrderTaskJobInput(CSDD_TECH_JOB_TYPE, SID, { nr1: "!!" })).toEqual({ ok: false, error: "invalid_nr1" });
  });

  it("VIN SCAN bildes: tikai https, tukšas grupas izmet", () => {
    const r = parseOrderTaskJobInput(VIN_SCAN_PHOTOS_JOB_TYPE, SID, {
      groups: [
        { title: "Copart 2021", urls: ["https://img.example/1.jpg", "http://img.example/2.jpg", 5] },
        { title: "Tukša", urls: [] },
      ],
    });
    expect(r).toMatchObject({ ok: true, spec: { input: { groups: [{ title: "Copart 2021", urls: ["https://img.example/1.jpg"] }] } } });
    expect(parseOrderTaskJobInput(VIN_SCAN_PHOTOS_JOB_TYPE, SID, { groups: [] })).toEqual({ ok: false, error: "no_photos" });
  });

  it("AI lauks: tikai zināmie lauki; scope = lauks; avotu blokus neņem no pārlūka", () => {
    const r = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, {
      field: "summary",
      existingDraftPlain: "vecais",
      vin: VIN,
      sourceBlocks: { csdd: { makeModel: "X" } },
    });
    expect(r).toMatchObject({ ok: true, spec: { scope: "summary", input: { field: "summary", existingDraftPlain: "vecais", vin: VIN } } });
    expect(r.ok && "sourceBlocks" in r.spec.input).toBe(false);
    expect(parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { field: "nav_tads" })).toEqual({ ok: false, error: "invalid_field" });
  });

  it("TheCarApi / JoJ: derīgs VIN; JoJ lots un neielādēto bilžu atkārtojums", () => {
    expect(parseOrderTaskJobInput("thecarapi_ingest", SID, { vin: VIN.toLowerCase(), skipCache: true })).toMatchObject({
      ok: true,
      spec: { input: { vin: VIN, skipCache: true } },
    });
    expect(parseOrderTaskJobInput("joj_ingest", SID, { vin: "123" })).toEqual({ ok: false, error: "invalid_vin" });
    const r = parseOrderTaskJobInput("joj_ingest", SID, {
      vin: VIN,
      knownLot: { lot: "123-45x!", domain: "copart_com" },
      retryPhotoGroups: [{ title: "Copart", urls: ["https://img/1.jpg", "ftp://x"] }],
    });
    expect(r).toMatchObject({
      ok: true,
      spec: { input: { vin: VIN, knownLot: { lot: "123-45x", domain: "copart_com" }, retryPhotoGroups: [{ title: "Copart", urls: ["https://img/1.jpg"] }] } },
    });
  });

  it("veidu saraksts", () => {
    expect(isOrderTaskJobType(VENDOR_PDF_JOB_TYPE)).toBe(true);
    expect(isOrderTaskJobType("report_send")).toBe(false);
  });
});

describe("scope: viens aktīvs darbs katram blokam / laukam", () => {
  const at = "2026-12-02T20:00:00.000Z";
  const mk = (scope: string): BgJob =>
    buildBgJob({ id: `j${scope}0001`, sessionId: SID, type: VENDOR_PDF_JOB_TYPE, label: "", input: {}, contentKey: scope, maxAttempts: 1, nowIso: at, scope });
  const nowMs = Date.parse(at) + 1000;

  it("AutoDNA notiek - CarVertical drīkst sākt, otrs AutoDNA rāda esošo", () => {
    const doc = { jobs: [mk("autodna")] };
    expect(decideBgJobCreate(doc, { type: VENDOR_PDF_JOB_TYPE, contentKey: "x", nowMs, allowRepeat: true, scope: "carvertical" }).kind).toBe("create");
    expect(decideBgJobCreate(doc, { type: VENDOR_PDF_JOB_TYPE, contentKey: "y", nowMs, allowRepeat: true, scope: "autodna" }).kind).toBe("existing");
  });

  it("bez scope - kā līdz šim (viss veids kopā)", () => {
    const job = buildBgJob({ id: "jnoscope01", sessionId: SID, type: "oneauto_ingest", label: "", input: {}, contentKey: "k", maxAttempts: 1, nowIso: at });
    expect(job.scope).toBeUndefined();
    expect(decideBgJobCreate({ jobs: [job] }, { type: "oneauto_ingest", contentKey: "z", nowMs, allowRepeat: true }).kind).toBe("existing");
  });
});

describe("applyParsedBlocksToCurrent", () => {
  it("bloks nav mainīts kopš parsēšanas sākuma -> parsētā versija", () => {
    const base = createDefaultSourceBlocks();
    const patched = { autodna: { ...base.autodna, mileagePasteRaw: "PDF teksts" } };
    const r = applyParsedBlocksToCurrent({ current: base, base, patched, changedKeys: ["autodna"] });
    expect(r.changed).toEqual(["autodna"]);
    expect(r.blocks.autodna.mileagePasteRaw).toBe("PDF teksts");
  });

  it("admins pa to laiku mainīja citu lauku tajā pašā blokā - abi paliek", () => {
    const base = createDefaultSourceBlocks();
    const current = { ...base, autodna: { ...base.autodna, comments: "admina komentārs" } };
    const patched = { autodna: { ...base.autodna, mileagePasteRaw: "PDF teksts" } };
    const r = applyParsedBlocksToCurrent({ current, base, patched, changedKeys: ["autodna"] });
    expect(r.blocks.autodna.mileagePasteRaw).toBe("PDF teksts");
    expect(r.blocks.autodna.comments).toBe("admina komentārs");
  });

  it("citi bloki netiek aiztikti; nemainīts rezultāts - nekas nav jāraksta", () => {
    const base = createDefaultSourceBlocks();
    const current = { ...base, csdd: { ...base.csdd, makeModel: "BMW X5" } };
    const r = applyParsedBlocksToCurrent({ current, base, patched: { autodna: base.autodna }, changedKeys: ["autodna"] });
    expect(r.changed).toEqual([]);
    expect(r.blocks.csdd.makeModel).toBe("BMW X5");
  });

  it("listing_analysis - tikai titulbilde un tikai, ja tā vēl nav iestatīta", () => {
    const base = createDefaultSourceBlocks();
    const cover = { id: "ph_1" } as unknown as NonNullable<typeof base.listing_analysis.coverPhoto>;
    const patched = { listing_analysis: { ...base.listing_analysis, coverPhoto: cover, svešs: "nē" } as never };
    const r = applyParsedBlocksToCurrent({ current: base, base, patched, changedKeys: ["listing_analysis"] });
    expect(r.blocks.listing_analysis.coverPhoto).toEqual(cover);
    expect((r.blocks.listing_analysis as unknown as Record<string, unknown>).svešs).toBeUndefined();
    const withCover = { ...base, listing_analysis: { ...base.listing_analysis, coverPhoto: null as never } };
    expect(applyParsedBlocksToCurrent({ current: withCover, base, patched, changedKeys: ["listing_analysis"] }).changed).toEqual([]);
  });

  it("cc_vin - noklusētā komentāra politika tāpat kā pārlūkā", () => {
    const base = createDefaultSourceBlocks();
    const policy = vi.fn((next: typeof base.cc_vin) => ({ ...next, comments: "politika" }));
    const patched = { cc_vin: { ...base.cc_vin, records: [{ x: 1 }] as never } };
    const r = applyParsedBlocksToCurrent({ current: base, base, patched, changedKeys: ["cc_vin"], ccVinPolicy: policy });
    expect(policy).toHaveBeenCalledTimes(1);
    expect(r.blocks.cc_vin.comments).toBe("politika");
  });
});

describe("paziņojuma teksti", () => {
  it("PDF ielasīts / kļūda / rindā", () => {
    const base = { attempts: 0, maxAttempts: 1, uncertain: undefined, scope: "autodna" } as const;
    expect(bgJobBannerLine({ ...base, type: VENDOR_PDF_JOB_TYPE, status: "running" }).title).toBe("AutoDNA PDF: lasa fonā");
    expect(
      bgJobBannerLine({ ...base, type: VENDOR_PDF_JOB_TYPE, status: "done", result: { title: orderTaskDoneTitle(VENDOR_PDF_JOB_TYPE, "autodna", true) } }).title,
    ).toBe("AutoDNA PDF: ielasīts");
    expect(bgJobBannerLine({ ...base, type: VENDOR_PDF_JOB_TYPE, status: "error", error: "nav datu" })).toEqual({ title: "AutoDNA PDF: kļūda", detail: "nav datu" });
    expect(bgJobBannerLine({ ...base, type: CSDD_PDF_JOB_TYPE, status: "queued", scope: undefined }).title).toBe("CSDD PDF: rindā");
  });

  it("AI komentārs: gatavs; VIN SCAN bildes", () => {
    expect(orderTaskDoneTitle(AI_FIELD_JOB_TYPE, "summary", true)).toBe("AI komentārs (kopsavilkums): gatavs");
    expect(orderTaskDoneTitle(VIN_SCAN_PHOTOS_JOB_TYPE, undefined, true)).toBe("VIN SCAN bildes: ielādētas");
    expect(bgJobConfirmTexts({ type: AI_FIELD_JOB_TYPE, scope: "inspection" }).cancel).toBe("Atcelt (AI komentārs (apskates plāns))?");
  });

  it("PDF parsēšanas kopsavilkums kā līdz šim", () => {
    const t = vendorPdfNoticeText(
      {
        summary: "Nolasīti 3 ieraksti",
        patchedSourceBlocks: {},
        changedKeys: ["autodna"],
        applied: ["a", "b"],
        skipped: [{ label: "x", reason: "bad_date" }, { label: "y", reason: "mileage_already_filled" }],
        notes: ["piezīme"],
      },
      "a.pdf",
    );
    expect(t).toBe("Nolasīti 3 ieraksti Aizpildīts: autodna (2 ieraksti). Neievietoti 1: x (bad_date). piezīme");
    expect(vendorPdfNoticeText({}, "b.pdf")).toBe("„b.pdf” apstrādāts. Jaunu rindu nebija - tabulas jau atbilst atskaitei.");
  });
});

describe("ai_field: jaunie lauki (02.12)", () => {
  const base = { existingDraftPlain: "", operatorNotes: "", modelTier: "", vin: VIN };

  it("avota komentārs: scope = bloks/lauks/sekcija (paralēli drīkst citus avotus); nederīgs bloks/lauks - kļūda", () => {
    const a = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field: "source_comment", blockKey: "auto_records", targetField: "serviceHistoryNotes" });
    expect(a).toMatchObject({ ok: true, spec: { scope: "source_comment:auto_records:serviceHistoryNotes" } });
    const c = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field: "source_comment", blockKey: "citi_avoti", citiAvotiSectionIndex: 2 });
    expect(c).toMatchObject({ ok: true, spec: { scope: "source_comment:citi_avoti:s2", input: { targetField: "comments", citiAvotiSectionIndex: 2 } } });
    expect(parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field: "source_comment", blockKey: "listing_analysis" })).toEqual({
      ok: false,
      error: "invalid_block_key",
    });
    expect(parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field: "source_comment", blockKey: "csdd", targetField: "serviceHistoryNotes" })).toEqual({
      ok: false,
      error: "invalid_target_field",
    });
  });

  it("orderEdits / tirgus / sludinājuma lauki: scope = lauks, nosaukums paziņojumā", () => {
    for (const field of ["incidents", "mileage", "sources_comparison", "tirgus", "listing_photo", "listing_seller"]) {
      const r = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field, extraSellerName: "Auto SIA" });
      expect(r.ok && r.spec.scope).toBe(field);
    }
    const s = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field: "listing_seller", extraSellerName: "Auto SIA" });
    expect(s.ok && (s.spec.input as { extraSellerName?: string }).extraSellerName).toBe("Auto SIA");
    expect(orderTaskDoneTitle(AI_FIELD_JOB_TYPE, "mileage", true)).toBe("AI komentārs (nobraukums): gatavs");
    expect(orderTaskDoneTitle(AI_FIELD_JOB_TYPE, "source_comment:csdd", true)).toBe("AI avota komentārs (csdd): gatavs");
    expect(parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, SID, { ...base, field: "flashmax" })).toEqual({ ok: false, error: "invalid_field" });
  });
});

