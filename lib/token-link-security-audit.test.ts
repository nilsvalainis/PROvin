/**
 * Klientu un partneru tokenu saišu drošības audits (tikai testi, bez produkcijas labojumiem).
 * Jauni it.todo jāpievieno ar TOKEN_LINK_SECURITY_KNOWN_DEBT_COUNT atjaunināšanu.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashClientLinkToken, newClientLinkToken } from "@/lib/client-link-crypto";
import { newIrissCarShareToken } from "@/lib/iriss-car-share-store";
import { newB2bInviteToken } from "@/lib/b2b-partner-invite-token";
import {
  newAuctionArchiveToken,
} from "@/lib/auction-archive-offer-store";
import { newClientReportLinkToken } from "@/lib/client-report-link-store";
import { newIrissOfferLinkToken } from "@/lib/iriss-offer-client-link-token";
import { newIrissPdToken } from "@/lib/iriss-piedavajumi-store";
import { newB2bResetToken, newB2bVerifyToken } from "@/lib/b2b-partner-verify";
import { isPublicSiteAnalyticsPath } from "@/lib/analytics-public-scope";
import { isSafeUnpaidPaymentToken } from "@/lib/admin-unpaid-payment-link";

/** Jāsakrīt ar it.todo(...) skaitu šajā failā (CI aizsardzība pret ne reģistrētu parādu). */
export const TOKEN_LINK_SECURITY_KNOWN_DEBT_COUNT = 6;

const AUDIT_SELF = "lib/token-link-security-audit.test.ts";
const ROOT = process.cwd();
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

function listDirsNamedToken(base: string, acc: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(base);
  } catch {
    return acc;
  }
  for (const name of entries) {
    const full = path.join(base, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (!st.isDirectory()) continue;
    const rel = path.relative(ROOT, full).replaceAll("\\", "/");
    if (name === "[token]") acc.push(rel);
    listDirsNamedToken(full, acc);
  }
  return acc;
}

/** Publiskie ceļi ar tokenu URL vai Authorization Bearer (inventārs). */
const TOKEN_URL_ROUTE_DIRS = [
  "app/a/[token]",
  "app/admin/uzaicinajums/[token]",
  "app/apmaksa/[token]",
  "app/b/[token]",
  "app/klienta-atskaite/[locale]/[token]",
  "app/p/[token]",
  "app/p/d/[token]",
  "app/s/[token]",
  "app/s/marsruts/[token]",
  "app/izsoles-izvele/[locale]/[token]",
  "app/[locale]/papildinajums/[token]",
  "app/api/atskaite/[token]",
  "app/api/izvele/[token]",
] as const;

/** Papildu maršruti: tokens query, galvene vai parakstīta sīkdatne. */
const TOKEN_ACCESS_ROUTE_FILES = [
  "app/api/invoice/download/route.ts",
  "app/api/iriss/logistics/cars/route.ts",
  "app/api/iriss/logistics/documents/route.ts",
  "app/api/partner/password/reset/route.ts",
  "app/api/partner/verify/route.ts",
  "app/api/admin/staff/accept-invite/route.ts",
  "app/[locale]/partneriem/registracija/page.tsx",
  "app/[locale]/partneriem/apstiprinat/page.tsx",
  "app/[locale]/partneriem/parole/page.tsx",
  "app/b/p/[partnerId]/route.ts",
] as const;

/** Kur tiek ģenerēti klientu / partneru piekļuves tokeni. */
const TOKEN_GENERATOR_SOURCES = [
  "lib/client-link-crypto.ts",
  "lib/client-report-link-store.ts",
  "lib/auction-archive-offer-store.ts",
  "lib/order-upsell-store.ts",
  "lib/b2b-partner-invite-token.ts",
  "lib/b2b-partner-verify.ts",
  "lib/iriss-offer-client-link-token.ts",
  "lib/iriss-piedavajumi-store.ts",
  "lib/iriss-car-share-store.ts",
  "lib/iriss-logistics-driver-link-store.ts",
  "lib/staff-store.ts",
] as const;

function entropyBitsFromSample(sampleFn: () => string, decode: (s: string) => Buffer): number {
  const a = sampleFn();
  const b = sampleFn();
  expect(a).not.toBe(b);
  return decode(a).length * 8;
}

describe("token link audits: inventārs", () => {
  it("atrast visus app/ [token] segmentus", () => {
    const found = listDirsNamedToken(path.join(ROOT, "app")).sort();
    for (const expected of TOKEN_URL_ROUTE_DIRS) {
      expect(found, `trūkst ${expected}`).toContain(expected);
    }
  });

  it("token piekļuves maršrutu avoti eksistē", () => {
    for (const rel of TOKEN_ACCESS_ROUTE_FILES) {
      expect(statSync(path.join(ROOT, rel)).isFile()).toBe(true);
    }
  });

  it("ģeneratoru avoti lieto randomBytes vai randomUUID, ne Math.random", () => {
    for (const rel of TOKEN_GENERATOR_SOURCES) {
      if (rel.includes("admin-unpaid")) continue;
      const src = read(rel);
      expect(src, rel).toMatch(/randomBytes|randomUUID/);
      expect(src, rel).not.toMatch(/Math\.random\(\).*token|new\w*Token[\s\S]{0,120}Math\.random/);
    }
    const remind = read("app/api/admin/unpaid-orders/[sessionId]/remind/route.ts");
    expect(remind).toContain("newClientLinkToken");
    expect(read("app/b/p/[partnerId]/route.ts")).toContain("newClientLinkToken");
  });

  it("rēķina un paldies tokeni: HMAC paraksts, ne Math.random", () => {
    const src = read("lib/thanks-session.ts");
    expect(src).toMatch(/hmacSha256Hex|crypto\.subtle/);
    expect(src).toMatch(/constantTimeEqual/);
    expect(src).not.toMatch(/Math\.random/);
  });

  it("ģeneratoru avoti nepublicē tokenus žurnālos (vienkārša statiskā skena)", () => {
    const risky = ["console.log(", "console.info(", "console.debug("];
    for (const rel of [...TOKEN_GENERATOR_SOURCES, ...TOKEN_URL_ROUTE_DIRS.map((d) => `${d}/page.tsx`)]) {
      let src: string;
      try {
        src = read(rel.endsWith(".tsx") ? rel : rel);
      } catch {
        try {
          src = read(`${rel.replace("/page.tsx", "")}/route.ts`);
        } catch {
          continue;
        }
      }
      for (const line of src.split("\n")) {
        if (!risky.some((r) => line.includes(r))) continue;
        expect(line, `${rel}: ${line.trim()}`).not.toMatch(/\btoken\b/i);
      }
    }
  });
});

describe("token link audits: entropija (≥ 128 bit politika)", () => {
  it("PROVIN klienta un Business saites", () => {
    expect(entropyBitsFromSample(newClientLinkToken, (s) => Buffer.from(s, "base64url"))).toBeGreaterThanOrEqual(128);
    expect(entropyBitsFromSample(newClientReportLinkToken, (s) => Buffer.from(s, "base64url"))).toBeGreaterThanOrEqual(256);
    expect(entropyBitsFromSample(newAuctionArchiveToken, (s) => Buffer.from(s, "base64url"))).toBeGreaterThanOrEqual(128);
  });

  it("IRISS piedāvājumu saites", () => {
    expect(entropyBitsFromSample(newIrissOfferLinkToken, (s) => Buffer.from(s, "base64url"))).toBeGreaterThanOrEqual(128);
    expect(entropyBitsFromSample(newIrissPdToken, (s) => Buffer.from(s, "base64url"))).toBeGreaterThanOrEqual(128);
  });

  it("B2B partnera verify / reset / uzaicinājums", () => {
    expect(entropyBitsFromSample(newB2bVerifyToken, (s) => Buffer.from(s.replace(/^ver_/, ""), "hex"))).toBeGreaterThanOrEqual(256);
    expect(entropyBitsFromSample(newB2bResetToken, (s) => Buffer.from(s.replace(/^rst_/, ""), "hex"))).toBeGreaterThanOrEqual(256);
    expect(entropyBitsFromSample(newB2bInviteToken, (s) => Buffer.from(s.replace(/^inv_/, ""), "hex"))).toBeGreaterThanOrEqual(128);
  });

  it("IRISS auto saite /a/[token] (zināms parāds: 64 bit)", () => {
    const bits = entropyBitsFromSample(newIrissCarShareToken, (s) => Buffer.from(s, "base64url"));
    expect(bits).toBe(64);
  });
});

describe("token link audits: hash un salīdzināšana", () => {
  it("klienta saites un atskaites: SHA-256 hash + timingSafeEqual", () => {
    for (const rel of [
      "lib/client-link-crypto.ts",
      "lib/client-report-link-store.ts",
      "lib/iriss-offer-client-link-token.ts",
      "lib/auction-archive-offer-store.ts",
    ]) {
      const src = read(rel);
      expect(src).toMatch(/createHash\(["']sha256["']\)/);
      expect(src).toMatch(/timingSafeEqual/);
    }
  });

  it("B2B e-pasta apstiprināšana un parole: hash + timingSafeEqual", () => {
    const src = read("lib/b2b-partner-verify.ts");
    expect(src).toMatch(/timingSafeEqual/);
    expect(src).toMatch(/hashB2bVerifyToken/);
  });
});

describe("token link audits: noindex un Referrer-Policy", () => {
  it("next.config.ts galvenajiem tokenu ceļiem: noindex un bieži no-referrer", () => {
    const cfg = read("next.config.ts");
    for (const fragment of ["/s/", "/b/", "/api/atskaite/", "/p/", "/a/"]) {
      expect(cfg).toContain(fragment);
    }
    expect(cfg).toMatch(/Referrer-Policy[\s\S]*no-referrer/);
    expect(cfg).toMatch(/noindex, nofollow/);
  });

  it("/apmaksa noindex route galvenēs", () => {
    expect(read("app/apmaksa/[token]/route.ts")).toContain("noindex, nofollow");
  });

  it("atskaites un izsoles lapu galvenes (lib)", () => {
    expect(read("lib/client-report-link.ts")).toContain("no-referrer");
    expect(read("lib/auction-archive-offer.ts")).toContain("no-referrer");
  });
});

describe("token link audits: analītika", () => {
  const SAMPLE = "tok" + "x".repeat(20);

  it("izslēdz atskaiti un izvēli", () => {
    expect(isPublicSiteAnalyticsPath(`/lv/atskaite/${SAMPLE}`)).toBe(false);
    expect(isPublicSiteAnalyticsPath(`/lv/izvele/${SAMPLE}`)).toBe(false);
  });

  it("vēl ļauj citus tokenu ceļus (zināms parāds)", () => {
    expect(isPublicSiteAnalyticsPath(`/s/${SAMPLE}`)).toBe(true);
    expect(isPublicSiteAnalyticsPath(`/b/${SAMPLE}`)).toBe(true);
    expect(isPublicSiteAnalyticsPath(`/p/${SAMPLE}`)).toBe(true);
    expect(isPublicSiteAnalyticsPath(`/a/${SAMPLE}`)).toBe(true);
    expect(isPublicSiteAnalyticsPath(`/apmaksa/${SAMPLE}`)).toBe(true);
  });
});

describe("token link audits: rate limit inventārs", () => {
  const WITH_LIMIT = [
    "app/s/[token]/page.tsx",
    "app/b/[token]/page.tsx",
    "app/p/[token]/page.tsx",
    "app/p/d/[token]/page.tsx",
    "app/a/[token]/page.tsx",
    "app/klienta-atskaite/[locale]/[token]/page.tsx",
    "app/apmaksa/[token]/route.ts",
    "app/api/atskaite/[token]/route.ts",
    "app/izsoles-izvele/[locale]/[token]/page.tsx",
  ] as const;

  const WITHOUT_LIMIT = ["app/[locale]/papildinajums/[token]/page.tsx", "app/s/marsruts/[token]/page.tsx"] as const;

  it.each(WITH_LIMIT)("%s izmanto checkRateLimit", (rel) => {
    expect(read(rel)).toMatch(/checkRateLimit/);
  });

  it.each(WITHOUT_LIMIT)("%s šobrīd bez checkRateLimit (parāds)", (rel) => {
    expect(read(rel)).not.toMatch(/checkRateLimit/);
  });
});

vi.mock("server-only", () => ({}));

const rl = vi.hoisted(() => ({ ok: true }));
const listReminders = vi.hoisted(() => vi.fn(async () => [] as unknown[]));
const paidIdentities = vi.hoisted(() => vi.fn(async () => []));
const publicOrigin = vi.hoisted(() => vi.fn(() => "https://www.provin.lv"));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => rl),
}));
vi.mock("@/lib/admin-unpaid-reminder-store", () => ({
  listUnpaidReminderRecords: () => listReminders(),
  findUnpaidReminderRecord: (records: { paymentTokenHash?: string | null; hidden?: boolean; expiresAt?: string | null; sessionId?: string; email?: string; vin?: string; lang?: string }[], opts: { tokenHash?: string }) =>
    records.find((r) => r.paymentTokenHash === opts.tokenHash) ?? null,
}));
vi.mock("@/lib/admin-unpaid-orders", () => ({
  paidIdentitiesForUnpaidFilter: () => paidIdentities(),
}));
vi.mock("@/lib/site-url", () => ({
  getPublicSiteOrigin: () => publicOrigin(),
}));

import { GET as apmaksaGET } from "@/app/apmaksa/[token]/route";

const APMAKSA_TOKEN = "a".repeat(24);

describe("token link audits: /apmaksa/[token] uzvedība", () => {
  beforeEach(() => {
    rl.ok = true;
    listReminders.mockReset();
    paidIdentities.mockResolvedValue([]);
    expect(isSafeUnpaidPaymentToken(APMAKSA_TOKEN)).toBe(true);
  });

  it("nederīgs tokens → 404 bez sensitīvām detaļām", async () => {
    listReminders.mockResolvedValue([]);
    const res = await apmaksaGET(new Request("https://www.provin.lv/apmaksa/short"), {
      params: Promise.resolve({ token: "short" }),
    });
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("Saite nav derīga.");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("nezināms hash → 404", async () => {
    listReminders.mockResolvedValue([]);
    const res = await apmaksaGET(new Request(`https://www.provin.lv/apmaksa/${APMAKSA_TOKEN}`), {
      params: Promise.resolve({ token: APMAKSA_TOKEN }),
    });
    expect(res.status).toBe(404);
  });

  it("beidzies → 410", async () => {
    const hash = hashClientLinkToken(APMAKSA_TOKEN);
    listReminders.mockResolvedValue([
      {
        sessionId: "cs_test_zz999",
        paymentTokenHash: hash,
        expiresAt: "2020-01-01T00:00:00.000Z",
        hidden: false,
        email: "",
        vin: "ZZ9999",
        lang: "lv",
      },
    ]);
    const res = await apmaksaGET(new Request(`https://www.provin.lv/apmaksa/${APMAKSA_TOKEN}`), {
      params: Promise.resolve({ token: APMAKSA_TOKEN }),
    });
    expect(res.status).toBe(410);
    expect(await res.text()).toContain("vairs nav derīga");
  });

  it("derīgs → 302 uz pasūtījuma lapu", async () => {
    const hash = hashClientLinkToken(APMAKSA_TOKEN);
    listReminders.mockResolvedValue([
      {
        sessionId: "cs_test_zz999",
        paymentTokenHash: hash,
        expiresAt: "2099-01-01T00:00:00.000Z",
        hidden: false,
        email: "",
        vin: "ZZ9999",
        lang: "lv",
      },
    ]);
    const res = await apmaksaGET(new Request(`https://www.provin.lv/apmaksa/${APMAKSA_TOKEN}`), {
      params: Promise.resolve({ token: APMAKSA_TOKEN }),
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("ZZ9999");
  });

  it("rate limit → 429", async () => {
    rl.ok = false;
    const res = await apmaksaGET(new Request(`https://www.provin.lv/apmaksa/${APMAKSA_TOKEN}`), {
      params: Promise.resolve({ token: APMAKSA_TOKEN }),
    });
    expect(res.status).toBe(429);
    expect(listReminders).not.toHaveBeenCalled();
  });

  it("enumerācija: 404 vs 410 atšķiras (zināms parāds)", async () => {
    listReminders.mockResolvedValue([]);
    const missing = await apmaksaGET(new Request(`https://www.provin.lv/apmaksa/${APMAKSA_TOKEN}`), {
      params: Promise.resolve({ token: APMAKSA_TOKEN }),
    });
    expect(missing.status).toBe(404);

    const hash = hashClientLinkToken(APMAKSA_TOKEN);
    listReminders.mockResolvedValue([
      {
        sessionId: "cs_test_zz999",
        paymentTokenHash: hash,
        expiresAt: "2020-01-01T00:00:00.000Z",
        hidden: false,
        email: "",
        vin: "ZZ9999",
        lang: "lv",
      },
    ]);
    const expired = await apmaksaGET(new Request(`https://www.provin.lv/apmaksa/${APMAKSA_TOKEN}`), {
      params: Promise.resolve({ token: APMAKSA_TOKEN }),
    });
    expect(expired.status).toBe(410);
    expect(missing.status).not.toBe(expired.status);
  });
});

describe("token link audits: zināmais parāds (it.todo)", () => {
  it("KNOWN_DEBT_COUNT sakrīt ar it.todo skaitu failā", () => {
    const src = read(AUDIT_SELF);
    const count = (src.match(/^\s+it\.todo\(/gm) ?? []).length;
    expect(count).toBe(TOKEN_LINK_SECURITY_KNOWN_DEBT_COUNT);
  });

  it.todo(
    "P2: IRISS /a/[token] newIrissCarShareToken ir tikai 64 biti (randomBytes(8)), zem 128 bit politikas",
  );
  it.todo(
    "P2: analytics-public-scope neizslēdz /s/, /b/, /p/, /a/, /apmaksa/ - tokenu URL var nonākt publiskajā analītikā",
  );
  it.todo(
    "P2: B2B uzaicinājums (b2b-partner-invite-store) meklē tokenu ar === un glabā plaintext, ne hash + timingSafeEqual",
  );
  it.todo("P2: /apmaksa atšķir 404 (nav) un 410 (beidzies) - token enumerācijas risks");
  it.todo("P2: papildinajums/[token] lapā nav checkRateLimit");
  it.todo("P2: s/marsruts/[token] (šofera maršruts) nav checkRateLimit");
});