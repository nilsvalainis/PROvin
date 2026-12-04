import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { oneautoIngestOutcome, oneautoIngestValueForProducts } from "@/lib/oneauto-ingest-apply";
import { emptyOneautoIngest, mergeOneautoProductResults } from "@/lib/oneauto-to-auto-records";
import { asvBlockAfterIngest, asvIngestOutcome, speckrIngestOutcome } from "@/lib/source-ingest-outcomes";

const VIN = "WBA5R1C09LFZ00102";
const NOW = "2026-12-02T20:00:00.000Z";

describe("oneautoIngestOutcome (tā pati loģika pārlūkā un serverī)", () => {
  it("bez rezultātiem un kļūda -> nemaina", () => {
    expect(oneautoIngestOutcome({ value: emptyOneautoIngest(), status: 502, body: { error: "upstream_error" }, effectiveVin: VIN, nowIso: NOW })).toEqual({
      apply: false,
      errorCode: "upstream_error",
    });
  });

  it("nav atlikuma (402) ar rezultātiem -> kods, bet rezultāti saglabājas", () => {
    const o = oneautoIngestOutcome({
      value: emptyOneautoIngest(),
      status: 402,
      body: { error: "insufficient_balance", results: { oe_service_history: { ok: false, error: "insufficient_balance", payload: null } } },
      effectiveVin: VIN,
      nowIso: NOW,
    });
    expect(o.apply).toBe(true);
    expect(o.errorCode).toBe("insufficient_balance");
  });

  it("rezultāti apvienoti ar iepriekšējiem (mergeOneautoProductResults), laiks un VIN atjaunoti", () => {
    const prev = { ...emptyOneautoIngest(), lastFetchedVin: VIN, results: { oe_service_history: { ok: true, payload: { events: [1] } } } };
    const o = oneautoIngestOutcome({
      value: prev,
      status: 200,
      body: { ok: true, vin: VIN, results: { oe_service_history: { ok: false, error: "no_data", payload: null } } } as never,
      effectiveVin: VIN,
      nowIso: NOW,
    });
    expect(o.apply && o.ingest.results).toEqual(mergeOneautoProductResults(prev.results, { oe_service_history: { ok: false, error: "no_data", payload: null } }));
    expect(o.apply && o.ingest.lastFetchedVin).toBe(VIN);
    expect(o.apply && o.ingest.fetchedAt).toBe(NOW);
  });

  it("serveris ņem produktus no darba, ne no bloka", () => {
    const block = createDefaultSourceBlocks().auto_records;
    expect(oneautoIngestValueForProducts(block, ["oe_service_history", "vin_decoder"], "").selectedProducts).toEqual(["oe_service_history", "vin_decoder"]);
  });
});

describe("asvIngestOutcome", () => {
  it("202 / pending -> neko neieraksta", () => {
    expect(asvIngestOutcome({ status: 202, body: { error: "pending" }, products: ["vhr_lite"] })).toEqual({ apply: false, errorCode: "pending" });
  });
  it("kļūda, visi «no_data» -> no_data", () => {
    expect(asvIngestOutcome({ status: 502, body: { error: "upstream_error", results: { vhr_lite: { ok: false, error: "no_data" } } }, products: ["vhr_lite"] })).toEqual({
      apply: false,
      errorCode: "no_data",
    });
  });
  it("bloks -> ieraksta, komentāri paliek admina", () => {
    const fetched = { ...createDefaultSourceBlocks().asv, comments: "x", lastFetchedVin: VIN };
    const o = asvIngestOutcome({ status: 200, body: { block: fetched, results: { vhr_lite: { ok: true } } }, products: ["vhr_lite"] });
    expect(o.apply).toBe(true);
    if (o.apply) expect(asvBlockAfterIngest({ ...createDefaultSourceBlocks().asv, comments: "admins" }, o.block).comments).toBe("admins");
  });
});

describe("speckrIngestOutcome", () => {
  it("402 ar rezultātu -> kods un momentuzņēmums (kā līdz šim)", () => {
    const o = speckrIngestOutcome({ status: 402, body: { error: "insufficient_credits", fetchedAt: NOW, result: { outcome: "needs_payment" } as never }, vin: VIN });
    expect(o.errorCode).toBe("insufficient_credits");
    expect(o.snapshot?.vin).toBe(VIN);
  });
  it("200 bez rezultāta -> upstream_error", () => {
    expect(speckrIngestOutcome({ status: 200, body: { ok: true }, vin: VIN })).toEqual({ errorCode: "upstream_error", snapshot: null });
  });
});
