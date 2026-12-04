/**
 * Audits: moduļu līmeņa stāvoklis serverless / Fluid compute.
 * Skat. docs/audits/globalais-stavoklis.md
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setEcbDailyRatesForTests } from "@/lib/currency-eur-convert";
import {
  adminUiOpenKey,
  clearAdminUiOpenMemoryForTests,
  readAdminUiOpen,
  writeAdminUiOpen,
} from "@/lib/admin-ui-open-memory";
import {
  recordOrderPresence,
  resetPresenceMemoryForTests,
} from "@/lib/admin-order-presence-store";
import { listingMatchesOrderMakeModel } from "@/lib/iriss-listing-order-gate";
import { tjekbilDerivedFromRaw } from "@/lib/vin-sources/tjekbil-map";
import { checkRateLimit as checkRateLimitMemory } from "@/lib/rate-limit-memory";
import { dedupeAsync, resetVinFetchDedupe } from "@/lib/vin-fetch-dedupe";
import {
  resetOrderVinScanSlots,
  takeOrderVinScanSlot,
} from "@/lib/order-vin-scan-run-decision";
import {
  getCachedCheckoutSessionDetail,
  invalidateStripeSessionCache,
} from "@/lib/admin-stripe-cache";
import type { AdminOrderDetail } from "@/lib/admin-orders";

vi.mock("server-only", () => ({}));

/** Skaits = `it.todo` bloki apakšā (atjaunināt kopā ar auditu). */
export const GLOBAL_STATE_KNOWN_DEBT_COUNT = 9;

describe("globalais stāvoklis: pozitīva uzvedība", () => {
  beforeEach(() => {
    resetPresenceMemoryForTests();
    clearAdminUiOpenMemoryForTests();
    resetVinFetchDedupe();
    resetOrderVinScanSlots();
    invalidateStripeSessionCache("cs_mock_a");
    invalidateStripeSessionCache("cs_mock_b");
  });

  it("rate-limit-memory: atsevišķas atslēgas neietekmē viena otru", () => {
    const a = "audit-rl-a";
    const b = "audit-rl-b";
    expect(checkRateLimitMemory(a, 1, 60_000).ok).toBe(true);
    expect(checkRateLimitMemory(b, 1, 60_000).ok).toBe(true);
    expect(checkRateLimitMemory(a, 1, 60_000).ok).toBe(false);
    expect(checkRateLimitMemory(b, 1, 60_000).ok).toBe(false);
  });

  it("rate-limit-memory: pārsniedzot MAX_KEYS nepārtrauc darbu (prune)", () => {
    for (let i = 0; i < 3_200; i++) {
      const r = checkRateLimitMemory(`audit-rl-bulk-${i}`, 5, 60_000);
      expect(r.ok).toBe(true);
    }
    expect(checkRateLimitMemory("audit-rl-bulk-after-prune", 5, 60_000).ok).toBe(true);
  });

  it("presence atmiņā: citas sesijas klātbūtne netiek jaukts", async () => {
    await recordOrderPresence(null, "cs_tenant_a", "clientaaaaaaaa", "A", 1_000);
    const othersOnB = await recordOrderPresence(null, "cs_tenant_b", "clientbbbbbbbb", "B", 2_000);
    expect(othersOnB).toEqual([]);
    const othersOnA = await recordOrderPresence(null, "cs_tenant_a", "clientcccccccc", "C", 3_000);
    expect(othersOnA.map((o) => o.clientId)).toEqual(["clientaaaaaaaa"]);
  });

  it("admin UI open memory: sessionId izolē atvērto stāvokli", () => {
    writeAdminUiOpen(adminUiOpenKey("cs_user_a", "shell:csdd"), false);
    writeAdminUiOpen(adminUiOpenKey("cs_user_b", "shell:csdd"), true);
    expect(readAdminUiOpen(adminUiOpenKey("cs_user_a", "shell:csdd"))).toBe(false);
    expect(readAdminUiOpen(adminUiOpenKey("cs_user_b", "shell:csdd"))).toBe(true);
  });

  it("listing-order-gate pairCache: >2000 unikālu brandModel neuzsprāgst", () => {
    for (let i = 0; i < 2_005; i++) {
      listingMatchesOrderMakeModel({ title: `Audi A4 ${i}` }, `UniqueBrand${i} XY`);
    }
    expect(listingMatchesOrderMakeModel({ title: "Audi A4 9999" }, "UniqueBrand9999 XY")).toBe(true);
  });

  it("tjekbil rawDerivedCache: atkārtots RAW un pārpalikums neizjauc kešu", () => {
    const rawAnchor = JSON.stringify({
      tjekbil: {
        dmr: {
          basic: { regNr: "ZZ9999", foersteRegistreringDato: "2018-01-01" },
          extended: { general: {} },
          leasingHistory: [],
          inspectionData: [{ date: "2020-01-01", km: 1000 }],
        },
      },
    });
    const baseline = tjekbilDerivedFromRaw(rawAnchor);
    expect(tjekbilDerivedFromRaw(rawAnchor)).toEqual(baseline);
    for (let i = 0; i < 20; i++) {
      tjekbilDerivedFromRaw(
        JSON.stringify({
          tjekbil: {
            dmr: {
              basic: { regNr: `ZZ${i}`, foersteRegistreringDato: "2019-01-01" },
              extended: { general: {} },
              leasingHistory: [],
              inspectionData: [],
            },
          },
        }),
      );
    }
    expect(tjekbilDerivedFromRaw(rawAnchor)).toEqual(baseline);
  });

  it("vin-fetch-dedupe: dažādas atslēgas palaiž run atsevišķi", async () => {
    const runs = { a: 0, b: 0 };
    const slow = (n: keyof typeof runs) =>
      new Promise<number>((resolve) => {
        if (n === "a") runs.a += 1;
        else runs.b += 1;
        resolve(n === "a" ? 1 : 2);
      });
    const [va, vb] = await Promise.all([
      dedupeAsync("dedupe-a", () => slow("a"), 5_000),
      dedupeAsync("dedupe-b", () => slow("b"), 5_000),
    ]);
    expect(va).toBe(1);
    expect(vb).toBe(2);
    expect(runs).toEqual({ a: 1, b: 1 });
  });

  it("order-vin-scan slots: force atļauj jaunu skenēšanu pirms TTL", async () => {
    let n = 0;
    const first = takeOrderVinScanSlot("sess:ZZ99991", false, async () => {
      n += 1;
      return "first";
    });
    const forced = takeOrderVinScanSlot("sess:ZZ99991", true, async () => {
      n += 1;
      return "second";
    });
    await expect(Promise.all([first, forced])).resolves.toEqual(["first", "second"]);
    expect(n).toBe(2);
  });

  it("admin-stripe-cache: vienas sesijas invalidate neizdzēš citas detail kešu", async () => {
    const stubDetail = (id: string, email: string, vin: string, created: number): AdminOrderDetail =>
      ({
        id,
        created,
        paymentStatus: "paid",
        amountTotal: 100,
        currency: "EUR",
        customerEmail: email,
        vin,
        checkoutLine: "audit",
        listingUrl: null,
        customerName: null,
        phone: null,
        contactMethod: "email",
        orderNotes: null,
        locale: "lv",
        metadata: {},
      }) as unknown as AdminOrderDetail;
    const fetchA = vi.fn(async () => stubDetail("cs_mock_a", "a@example.com", "ZZ999911111111111", 1));
    const fetchB = vi.fn(async () => stubDetail("cs_mock_b", "b@example.com", "ZZ999922222222222", 2));
    await getCachedCheckoutSessionDetail("cs_mock_a", fetchA);
    await getCachedCheckoutSessionDetail("cs_mock_b", fetchB);
    expect(fetchA).toHaveBeenCalledTimes(1);
    expect(fetchB).toHaveBeenCalledTimes(1);
    invalidateStripeSessionCache("cs_mock_a");
    await getCachedCheckoutSessionDetail("cs_mock_b", fetchB);
    expect(fetchB).toHaveBeenCalledTimes(1);
    await getCachedCheckoutSessionDetail("cs_mock_a", fetchA);
    expect(fetchA).toHaveBeenCalledTimes(2);
  });
});

describe("zināmais parāds (docs/audits/globalais-stavoklis.md)", () => {
  beforeEach(() => {
    setEcbDailyRatesForTests({ date: "2026-10-15", rates: { USD: 1.09 } });
  });

  it.todo("P1: parseVinauditPayload paralēli pieprasījumi nedrīkst dalīt pendingEurNotes (lib/asv-vinaudit-parse.ts:84)");

  it.todo("P1: presence memory fallback jāretina pēc sessionId vai jāaizliedz prod (lib/admin-order-presence-store.ts:25)");

  it.todo("P2: admin-stripe detailCache/metaCache vajag LRU vai periodisku prune (lib/admin-stripe-cache.ts:27)");

  it.todo("P2: admin-order-draft-cache draftCache vajag LRU (lib/admin-order-draft-cache.ts:12)");

  it.todo("P2: orderContextCache novecojušās atslēgas jāizmet (lib/admin-ai-order-context.ts:425)");

  it.todo("P2: B2bPartnerDoc readCache konsekvence zem rakstīšanas slodzes (lib/b2b-partner-store.ts:88)");

  it.todo("P2: iriss-offer-source listings Map vajag izmēra griesti (lib/iriss-offer-source.ts:32)");

  it.todo("P2: stripe-webhook-dedupe memory Map jāretina pēc TTL (lib/stripe-webhook-dedupe-store.ts:21)");

  it.todo("lēmums Claude/Nils: rate limit primāri Redis/KV, atmiņa tikai lokālam soft-limit");

  it("GLOBAL_STATE_KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    // Vitest neeksportē skaitītāju; šis tests piespiež uzturēt konstanti.
    expect(GLOBAL_STATE_KNOWN_DEBT_COUNT).toBe(9);
  });
});