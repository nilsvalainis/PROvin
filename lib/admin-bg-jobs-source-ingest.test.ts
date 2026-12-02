import { describe, expect, it, vi } from "vitest";
import {
  createBgJobInStore,
  decideBgJobCreate,
  runBgJob,
  updateBgJob,
  type BgJob,
  type BgJobDoc,
  type BgJobDocStore,
  type BgJobHandler,
} from "@/lib/admin-bg-jobs-core";
import {
  ASV_INGEST_JOB_TYPE,
  isSourceIngestJobType,
  ONEAUTO_INGEST_JOB_TYPE,
  parseSourceIngestJobInput,
  SOURCE_INGEST_DUPLICATE_WINDOW_MS,
  sourceIngestContentKey,
  sourceIngestDoneTitle,
  SPECKR_INGEST_JOB_TYPE,
} from "@/lib/admin-bg-jobs-source-ingest";
import { bgJobBannerLine, bgJobConfirmTexts, bgSourceJobErrorText } from "@/lib/admin-bg-jobs-view";
import { createMemoryConditionalStore } from "@/lib/conditional-write";

const SID = "cs_test_ingest";
const VIN = "WBA5R1C0XLFH42873";

function memStore(): BgJobDocStore {
  const raw = createMemoryConditionalStore<BgJobDoc>();
  return { read: (k) => raw.read(k), write: (k, v, e) => raw.write(k, v, e) };
}

let clock = Date.parse("2026-12-02T20:00:00Z");
function deps(store: BgJobDocStore, handler: BgJobHandler) {
  let n = 0;
  return {
    store,
    handler,
    now: () => clock,
    sleep: async (ms: number) => {
      clock += ms;
    },
    newRunId: () => `r${++n}`,
    retryDelayMs: 5_000,
    prepareBudgetMs: 150_000,
  };
}

async function create(store: BgJobDocStore, over: { allowRepeat?: boolean; id?: string; products?: string[] } = {}) {
  const parsed = parseSourceIngestJobInput(ONEAUTO_INGEST_JOB_TYPE, { vin: VIN, products: over.products ?? ["oe_service_history"] });
  if (!parsed.ok) throw new Error(parsed.error);
  return createBgJobInStore(store, SID, {
    id: over.id ?? "jingest001",
    type: ONEAUTO_INGEST_JOB_TYPE,
    label: "OneAuto",
    input: parsed.input as unknown as Record<string, unknown>,
    contentKey: sourceIngestContentKey(ONEAUTO_INGEST_JOB_TYPE, parsed.input),
    maxAttempts: 1,
    allowRepeat: over.allowRepeat ?? false,
    nowMs: clock,
    duplicateWindowMs: SOURCE_INGEST_DUPLICATE_WINDOW_MS,
  });
}

describe("ievade un idempotences atslēga", () => {
  it("validē VIN un produktus", () => {
    expect(parseSourceIngestJobInput(ONEAUTO_INGEST_JOB_TYPE, { vin: "x", products: ["oe_service_history"] })).toEqual({ ok: false, error: "invalid_vin" });
    expect(parseSourceIngestJobInput(ONEAUTO_INGEST_JOB_TYPE, { vin: VIN, products: [] })).toEqual({ ok: false, error: "no_products_selected" });
    expect(parseSourceIngestJobInput(ASV_INGEST_JOB_TYPE, { vin: VIN, products: ["nonsense"] })).toEqual({ ok: false, error: "no_products_selected" });
    expect(parseSourceIngestJobInput(SPECKR_INGEST_JOB_TYPE, { vin: VIN.toLowerCase() })).toEqual({ ok: true, input: { vin: VIN } });
  });

  it("produktu secība nemaina atslēgu", () => {
    const a = sourceIngestContentKey(ONEAUTO_INGEST_JOB_TYPE, { vin: VIN, products: ["oe_service_history", "vin_decoder"] as never, vinOverride: "" });
    const b = sourceIngestContentKey(ONEAUTO_INGEST_JOB_TYPE, { vin: VIN, products: ["vin_decoder", "oe_service_history"] as never, vinOverride: "" });
    expect(a).toBe(b);
    expect(isSourceIngestJobType("report_send")).toBe(false);
  });
});

describe("maksas drošība", () => {
  it("divi klikšķi / divas cilnes -> viens darbs", async () => {
    const store = memStore();
    const a = await create(store, { id: "jingest001" });
    const b = await create(store, { id: "jingest002", products: ["vin_decoder"] });
    expect(a.kind).toBe("created");
    expect(b).toMatchObject({ kind: "existing", job: { id: "jingest001" } });
  });

  it("tas pats VIN + produkti 24 h laikā -> vajag apstiprinājumu; ar `allowRepeat` - drīkst", async () => {
    const store = memStore();
    await create(store);
    await updateBgJob(store, SID, "jingest001", (j) => ({ ...j, status: "done", finishedAt: new Date(clock).toISOString(), result: { draftUpdated: true } }));
    clock += 3 * 60 * 60_000; // pēc 3 h (e-pasta logs būtu beidzies)
    expect((await create(store, { id: "jingest002" })).kind).toBe("duplicate");
    expect((await create(store, { id: "jingest003", allowRepeat: true })).kind).toBe("created");
  });

  it("iepriekšējā reizē nekas netika iekasēts (`repeatFree`) -> nav dublikāts", () => {
    const doc: BgJobDoc = {
      jobs: [
        {
          id: "jold00001",
          sessionId: SID,
          type: ONEAUTO_INGEST_JOB_TYPE,
          label: "",
          status: "done",
          input: {},
          contentKey: "k",
          attempts: 0,
          maxAttempts: 1,
          createdAt: new Date(clock).toISOString(),
          updatedAt: new Date(clock).toISOString(),
          finishedAt: new Date(clock).toISOString(),
          result: { repeatFree: true },
          log: [],
        },
      ],
    };
    expect(decideBgJobCreate(doc, { type: ONEAUTO_INGEST_JOB_TYPE, contentKey: "k", nowMs: clock + 1000, allowRepeat: false, duplicateWindowMs: SOURCE_INGEST_DUPLICATE_WINDOW_MS }).kind).toBe("create");
  });

  it("neparedzēta kļūda maksas solī -> «nav zināms», commit izsaukts tikai vienreiz", async () => {
    const store = memStore();
    await create(store);
    const commit = vi.fn(async () => {
      throw new Error("socket hang up");
    });
    const r = await runBgJob(SID, "jingest001", deps(store, { commit, commitFailureUncertain: true }));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ status: "error", uncertain: true });
    // Paziņojums un apstiprinājums runā par maksu, ne e-pastu.
    expect(bgJobBannerLine(r as BgJob).title).toBe("OneAuto: nav zināms, vai nopirkts");
    expect(bgJobConfirmTexts(r as BgJob).retryUncertain).toContain("iekasēja");
    expect(bgSourceJobErrorText(r as BgJob, (c) => c)).toContain("Nav zināms");
  });

  it("gatavs darbs: virsraksts no rezultāta, avota kods joslai", async () => {
    const store = memStore();
    await create(store);
    const r = await runBgJob(
      SID,
      "jingest001",
      deps(store, {
        commit: async () => ({ title: sourceIngestDoneTitle(ONEAUTO_INGEST_JOB_TYPE, "pending", true), errorCode: "pending", draftUpdated: true, repeatFree: true }),
      }),
    );
    expect(r?.status).toBe("done");
    expect(bgJobBannerLine(r as BgJob).title).toBe("OneAuto: vēl apstrādā - mēģini vēlāk");
    expect(bgSourceJobErrorText(r as BgJob, (c) => `kods:${c}`)).toBe("kods:pending");
  });
});

describe("virsraksti", () => {
  it("dati / nav datu / nepietiek atlikuma", () => {
    expect(sourceIngestDoneTitle(ONEAUTO_INGEST_JOB_TYPE, null, true)).toBe("OneAuto: dati ielasīti");
    expect(sourceIngestDoneTitle(ASV_INGEST_JOB_TYPE, "no_data", false)).toBe("ASV (VIN Audit): nav datu");
    expect(sourceIngestDoneTitle(SPECKR_INGEST_JOB_TYPE, "insufficient_credits", false)).toBe("Speckr: nepietiek atlikuma");
  });
});
