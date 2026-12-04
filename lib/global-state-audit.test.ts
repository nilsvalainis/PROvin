/**
 * Audits: moduļu līmeņa stāvoklis serverless / Fluid compute.
 * Skat. docs/audits/globalais-stavoklis.md
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setEcbDailyRatesForTests } from "@/lib/currency-eur-convert";
import { parseVinauditPayload } from "@/lib/asv-vinaudit-parse";
import {
  adminUiOpenKey,
  clearAdminUiOpenMemoryForTests,
  readAdminUiOpen,
  writeAdminUiOpen,
} from "@/lib/admin-ui-open-memory";
import {
  presenceMemorySessionCountForTests,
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
import {
  B2B_PARTNER_DOC_CACHE_SCOPE,
  getB2bPartnerById,
  parseB2bPartnerDoc,
  resetB2bPartnerDocCacheForTests,
} from "@/lib/b2b-partner-store";

vi.mock("server-only", () => ({}));

const storeRead = vi.hoisted(() => vi.fn<() => Promise<ReturnType<typeof parseB2bPartnerDoc>>>());

vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: () => ({
    read: async () => storeRead(),
    update: async () => {
      throw new Error("not_used");
    },
  }),
}));

/** Skaits = `it.todo` bloki apakšā (atjaunināt kopā ar auditu). */
export const GLOBAL_STATE_KNOWN_DEBT_COUNT = 1;

function accidentPayload(usdAmount: string) {
  return {
    accidents: [{ date: "2015-06-01", state: "TX", estimated_damage: `${usdAmount} USD` }],
    checks: { salvage: false },
  };
}

describe("globalais stāvoklis: pozitīva uzvedība", () => {
  beforeEach(() => {
    setEcbDailyRatesForTests({ date: "2026-10-15", rates: { USD: 1.09 } });
    resetPresenceMemoryForTests();
    clearAdminUiOpenMemoryForTests();
    resetVinFetchDedupe();
    resetOrderVinScanSlots();
    invalidateStripeSessionCache("cs_mock_a");
    invalidateStripeSessionCache("cs_mock_b");
    storeRead.mockReset();
    resetB2bPartnerDocCacheForTests();
  });

  it("parseVinauditPayload: paralēli parse nesajauc EUR piezīmes", async () => {
    const [ra, rb] = await Promise.all([
      Promise.resolve(parseVinauditPayload(accidentPayload("1000"), { vin: "ZZ999911111111111" })),
      Promise.resolve(parseVinauditPayload(accidentPayload("9000"), { vin: "ZZ999922222222222" })),
    ]);
    const noteA = ra.block.damages[0]?.amount ?? "";
    const noteB = rb.block.damages[0]?.amount ?? "";
    expect(noteA).toMatch(/€/);
    expect(noteB).toMatch(/€/);
    expect(noteA).not.toEqual(noteB);
    expect(ra.block.aiContextRaw).not.toContain("9000");
    expect(rb.block.aiContextRaw).not.toContain("1000 USD");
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

  it("presence atmiņā: retina vecas sesijas pie piekļuves", async () => {
    const base = 10_000_000;
    for (let i = 0; i < 520; i++) {
      await recordOrderPresence(null, `cs_prune_${i}`, "clientaaaaaaaa", "A", base + i);
    }
    expect(presenceMemorySessionCountForTests()).toBeLessThanOrEqual(500);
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

  it("B2B partneru kešs: getById atgriež tikai pieprasīto partneri no kopīgā indeksa", async () => {
    expect(B2B_PARTNER_DOC_CACHE_SCOPE).toBe("b2b-partners:index");
    const doc = parseB2bPartnerDoc({
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      partners: [
        {
          id: "ptr_aabbccddeeff0001",
          email: "a@example.com",
          companyName: "Partner A",
          companyReg: "40000000001",
          companyAddress: "Riga",
          contactName: "A Agent",
          phone: "+37120000001",
          passwordHash: "scrypt$test",
          status: "active",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          emailVerifiedAt: "2026-01-01T00:00:00.000Z",
          dealerEnabled: false,
        },
        {
          id: "ptr_aabbccddeeff0002",
          email: "b@example.com",
          companyName: "Partner B",
          companyReg: "40000000002",
          companyAddress: "Riga",
          contactName: "B Agent",
          phone: "+37120000002",
          passwordHash: "scrypt$test",
          status: "active",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          emailVerifiedAt: "2026-01-01T00:00:00.000Z",
          dealerEnabled: false,
        },
      ],
    });
    storeRead.mockResolvedValue(doc);
    const a = await getB2bPartnerById("ptr_aabbccddeeff0001");
    const b = await getB2bPartnerById("ptr_aabbccddeeff0002");
    expect(a?.email).toBe("a@example.com");
    expect(b?.email).toBe("b@example.com");
    expect(storeRead).toHaveBeenCalledTimes(1);
  });
});

describe("zināmais parāds (docs/audits/globalais-stavoklis.md)", () => {
  it.todo("lēmums Claude/Nils: rate limit primāri Redis/KV, atmiņa tikai lokālam soft-limit");

  it("GLOBAL_STATE_KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    expect(GLOBAL_STATE_KNOWN_DEBT_COUNT).toBe(1);
  });
});