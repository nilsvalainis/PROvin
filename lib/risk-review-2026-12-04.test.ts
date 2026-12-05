import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  blobPutCalls: [] as Array<{ pathname: string; options: Record<string, unknown> }>,
  blobReadResult: { state: "missing" as const },
  createListingPeekMock: vi.fn(),
  getAdminSessionMock: vi.fn(),
  afterMock: vi.fn(),
  sendAdminPushMock: vi.fn(),
  sendListingPeekLeadEmailMock: vi.fn(),
  runQuickEvalAutoMock: vi.fn(),
}));

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (pathname: string, _body: string, options: Record<string, unknown>) => {
    hoisted.blobPutCalls.push({ pathname, options });
    return { etag: '"etag-1"' };
  }),
}));

vi.mock("@/lib/blob-read", () => ({
  readPrivateBlobText: vi.fn(async () => hoisted.blobReadResult),
}));

vi.mock("next/server", async (importOriginal) => {
  const real = await importOriginal<typeof import("next/server")>();
  return {
    ...real,
    after: (cb: () => unknown) => hoisted.afterMock(cb),
  };
});

vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: (...args: unknown[]) => hoisted.sendAdminPushMock(...args),
}));

vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => false,
  sendListingPeekLeadEmail: (...args: unknown[]) => hoisted.sendListingPeekLeadEmailMock(...args),
}));

vi.mock("@/lib/listing-peek-store", () => ({
  createListingPeek: (...args: unknown[]) => hoisted.createListingPeekMock(...args),
  isListingPeekRateLimitExempt: () => false,
}));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: () => hoisted.getAdminSessionMock(),
}));

vi.mock("@/lib/quick-eval-auto", () => ({
  runQuickEvalAuto: (...args: unknown[]) => hoisted.runQuickEvalAutoMock(...args),
}));

import { POST as listingPeekPost } from "@/app/api/listing-peek/route";
import { normalizeAutoRecordsOdometer } from "@/lib/auto-records-paste-parse";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { parseCarverticalOdometerLine } from "@/lib/carvertical-pdf-parse";
import { registryStatusInTrade } from "@/lib/iriss-autoparks-registry";
import { checkRateLimit as checkRateLimitMemory } from "@/lib/rate-limit-memory";
import { getPublicSiteOrigin } from "@/lib/site-url";

/**
 * Neatkarīgā otrā skatījuma riska audita testi (docs/audits/risk-review-2026-12-04.md).
 * - `it.fails`: reāli defekti, kas reproducējas tieši pret pašreizējo `main` kodu (viss mock, bez tīkla).
 * - `it.todo`: reāli defekti, kas ieviesti nesapludinātajos PR zaros (PR zari netiek mainīti).
 */
describe("risk-review-2026-12-04: reproducējamie bugi uz main (it.fails)", () => {
  beforeEach(() => {
    hoisted.blobPutCalls = [];
    hoisted.createListingPeekMock.mockReset().mockResolvedValue({
      ok: true,
      entry: { id: "peek_test_1" },
    });
    hoisted.getAdminSessionMock.mockReset().mockResolvedValue(false);
    hoisted.afterMock.mockReset();
    hoisted.sendAdminPushMock.mockReset();
    hoisted.sendListingPeekLeadEmailMock.mockReset();
    hoisted.runQuickEvalAutoMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it.fails("PR #1721 [P0] lib/blob-if-match-put.ts:43 - pirmā rakstīšana (seen: false, etag: null) nedrīkst padot allowOverwrite: true", async () => {
    await putBlobBodyIfMatch({
      pathname: "test/counter.json",
      body: '{"next":1}',
      token: "mock-token",
      etag: null,
      seen: false,
    });
    expect(hoisted.blobPutCalls).toHaveLength(1);
    expect(hoisted.blobPutCalls[0]?.options.allowOverwrite).toBe(false);
  });

  it.fails("PR #1584 [P1] app/api/listing-peek/route.ts:22-25 - BURST_MAX (5) > DAY_MAX (3) padara rate_limited burst kodu nesasniedzamu", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    const makeReq = () =>
      new Request("https://www.provin.lv/api/listing-peek", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify({
          email: "audit-test@example.com",
          phone: "+37120000000",
          listingUrl: "https://www.ss.lv/msg/lv/transport/cars/volvo/xc60/test-1.html",
          vin: "ZZ999-9",
          heardAbout: "google",
        }),
      });

    for (let i = 0; i < 3; i++) {
      const okRes = await listingPeekPost(makeReq());
      expect(okRes.status).toBe(200);
    }
    const fourth = await listingPeekPost(makeReq());
    expect(fourth.status).toBe(429);
    const body = (await fourth.json()) as { error?: string };
    // Gaidīts, ka burst limits (15 min) nostrādā pirms vai kopā ar 24 h dienas limitu, nevis ir miris kods.
    expect(body.error).toBe("rate_limited");
  });

  it.fails("PR #1584 [P1] lib/rate-limit-memory.ts:12-16 - īsā loga (60 s) pruneStale izdzēš aktīvas 24 h atslēgas", () => {
    vi.useFakeTimers();
    const t0 = new Date("2026-12-04T10:00:00.000Z").getTime();
    vi.setSystemTime(t0);

    const dayKey = "risk-review-day-24h:198.51.100.88";
    const dayWindowMs = 24 * 60 * 60 * 1000;
    expect(checkRateLimitMemory(dayKey, 1, dayWindowMs).ok).toBe(true);
    expect(checkRateLimitMemory(dayKey, 1, dayWindowMs).ok).toBe(false);

    // Pēc 2 minūtēm 24 h logam vēl jābūt spēkā, bet 60 s loga izsaukumi pie >=3000 atslēgām to izdzēš.
    vi.setSystemTime(t0 + 2 * 60 * 1000);
    for (let i = 0; i < 3050; i++) {
      checkRateLimitMemory(`risk-review-short-60s:${i}`, 300, 60_000);
    }

    expect(checkRateLimitMemory(dayKey, 1, dayWindowMs).ok).toBe(false);
  });

  it.fails("PR #1618 [P1] lib/iriss-autoparks-registry.ts:175 - registryStatusInTrade jāatzīst arī apgriezta vārdu secība un pieturzīmes īpašuma apliecībai", () => {
    expect(registryStatusInTrade("Izsniegta īpašuma apliecība")).toBe(false);
    expect(registryStatusInTrade("Īpašuma apliecība - izsniegta")).toBe(false);
    expect(registryStatusInTrade("Īpašuma tiesību apliecība izsniegta")).toBe(false);
  });

  it.fails("PR #1604 [P1] lib/carvertical-pdf-parse.ts:237 - jāatpazīst latviskā jūdžu mērvienība «jūdzes» (ne drukas kļūda «jūdž»)", () => {
    const row = parseCarverticalOdometerLine("03.2024. Latvija 10 000 jūdzes");
    expect(row).not.toBeNull();
    expect(row?.odometer).toBe("16093");
    expect(row?.country).toBe("Latvija");
  });

  it.fails("PR #1604 [P1] lib/auto-records-paste-parse.ts:37 - decimāls nobraukums «12.5 km» nedrīkst kļūt par «125» (10x kļūda)", () => {
    expect(normalizeAutoRecordsOdometer("12.5 km")).not.toBe("125");
  });

  it.fails("PR #1726 [P1] lib/site-url.ts:8 - publiskās CTA bāzes URL bez NEXT_PUBLIC_SITE_URL nedrīkst būt localhost", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(getPublicSiteOrigin()).toBe("https://www.provin.lv");
  });
});

describe("risk-review-2026-12-04: bugi nesapludinātajos PR zaros (it.todo)", () => {
  // PR #1721 - Vienlaicīgums / CAS
  it.todo("PR #1721 [P0] lib/pkd-commission-invoice-store.ts:303-304 - PKD skaitītājs bez migrācijas atiestata numerāciju uz PKD-2026-001 un pārraksta rēķinus");
  it.todo("PR #1721 [P0] lib/blob-json-cas.ts:95-110 - duālā rakstīšana (Blob+FS) padod Blob ETag uz writeFsConditional un 6x mutē produkcijas Blob");
  it.todo("PR #1721 [P0] lib/blob-json-cas.ts:99-105 - pirmajā rakstīšanā seen: false nodod allowOverwrite: true, pieļaujot paralēlas pirmās rakstīšanas race");
  it.todo("PR #1721 [P1] app/api/admin/order-draft/seed-from-stripe/route.ts:92-104 - expectedWorkspaceRevision bez workspace patch ir no-op");
  it.todo("PR #1721 [P1] app/api/admin/*-photo/route.ts - delete*Photo norij Blob del() kļūdas, padarot deleteAdminPhotosBatch allSettled neefektīvu");
  it.todo("PR #1721 [P1] lib/admin-orders.ts:261 un lib/cron-notify-dedupe-store.ts:104 - CC-004/CC-009 izsaucēji joprojām pārraksta ar novecojušu stāvokli");
  it.todo("PR #1721 [P1] lib/blob-json-cas.ts:53 - writeFsConditional .tmp faila nosaukums bez nejauša sufiksā saduras tajā pašā milisekundē");
  it.todo("PR #1721 [P1] lib/listing-peek-store.ts:441-465 - addListingPeekPhoto pievieno ierakstu index.json pirms JPEG saglabāšanas");
  it.todo("PR #1721 [P1] lib/cron-run-lock.ts:66-70 - beginCronRunLock klusām pārvērš Blob/tīkla kļūdas par reason: overlap (HTTP 200)");

  // PR #1574 - Nobraukuma loģika / tipu drošība
  it.todo("PR #1574 [P1] lib/unified-mileage.ts:1719-1722 - parseCitiAvotiMileageFromComments izmet rindas ar tukšu valsts kolonnu");

  // PR #1618 - registryStatusInTrade
  it.todo("PR #1618 [P1] lib/iriss-autoparks-registry.ts:352-359 - šaura frāzes atbilstība un norm.replace(/\\s/g, '') viltus pozitīvu risks + nav CI");

  // PR #1604 - CarVertical parsēšana
  it.todo("PR #1604 [P1] lib/carvertical-pdf-parse.ts:237-260,379 - jūdž drukas kļūda, ASCII \\b pieņem km/h, 0 km zūd, atdalītājs aiz valsts netiek noņemts + nav CI");

  // PR #1584 - Rate limit
  it.todo("PR #1584 [P1] app/api/listing-peek/route.ts:89-95 - email-day limits sadedzina 24 h kvotu pie 503 queue_paused un nelieto normalizeCustomerEmail");
  it.todo("PR #1584 [P1] app/api/partner/orders/bulk/route.ts:85 - bulk patērē 1 vienību 20 VIN vietā (1600 VIN/10 min, ne 80)");
  it.todo("PR #1584 [P1] app/api/b2b-demo/orders/[id]/route.ts:50-64 - DELETE metode izlaista bez checkB2bDemoWriteRateLimit");

  // PR #1642 - no-store / Cache-Control
  it.todo("PR #1642 [P1] lib/http-cache-security-audit.ts:703,851 - extractNextConfigPublicCacheRules regex pārlec bloku robežām (tukšs /lv,/en tests), PRIVATE_CACHE_RE viltus pozitīvi + nav CI");

  // PR #1726 - Iekšējo saišu audits
  it.todo("PR #1726 [P1] lib/public-audits-cta-url.ts:5-7 - publicAuditsPlanCtaUrl un iesaldētās konstantes izvada http://localhost:3000/lv?plan=audits bez NEXT_PUBLIC_SITE_URL");
  it.todo("PR #1726 [P1] components/business-link/BusinessLinkForm.tsx:52 - useMemo(businessLinkLegalHrefsFromDocument) izraisa React hidrācijas kļūdu ar provin-b2b-locale");

  // PR #1770 - Admin navigācija
  it.todo("PR #1770 [P1] components/admin/mobile/AdminMobileChrome.tsx:161-171 - document.referrer nemainās SPA navigācijā un pēc /admin/login ved atpakaļ uz login");
  it.todo("PR #1770 [P1] app/admin/iriss/piedavajumi/[id]/page.tsx:203-210 - generateMetadata dubulto ne-kešotu I/O 5 detaļu lapās un izsauc mutējošo readIrissPdFresh divreiz");
});
