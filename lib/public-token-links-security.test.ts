/**
 * Publisko tokenu saišu drošība (bez pieteikšanās): entropija, derīgums, vienreizējie tokeni,
 * salīdzināšana, neitrālas kļūdas un žurnāls.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CLIENT_REPORT_LINK_TOKEN_BYTES } from "@/lib/client-report-link";
import { newClientReportLinkToken } from "@/lib/client-report-link-store";
import { newClientLinkToken, clientLinkHashesEqual, hashClientLinkToken } from "@/lib/client-link-crypto";
import {
  b2bVerifyTokensEqual,
  hashB2bVerifyToken,
  isB2bVerifyHashOpen,
  isSafeB2bResetToken,
  isSafeB2bVerifyToken,
  newB2bResetToken,
  newB2bVerifyToken,
} from "@/lib/b2b-partner-verify";
import { newB2bInviteToken } from "@/lib/b2b-partner-invite-token";
import { newIrissOfferLinkToken, hashIrissOfferLinkToken, irissOfferLinkHashesEqual, irissOfferLinkTokensEqual } from "@/lib/iriss-offer-client-link-token";
import { newIrissPdToken } from "@/lib/iriss-piedavajumi-store";
import { isSafeIrissCarShareToken } from "@/lib/iriss-car-share";
import { newIrissCarShareToken } from "@/lib/iriss-car-share-store";
import { newAuctionArchiveToken } from "@/lib/auction-archive-offer-store";

const REPO = process.cwd();

type GeneratorSpec = {
  id: string;
  source: string;
  minEntropyBytes: number;
  sample: () => string;
};

const PUBLIC_TOKEN_GENERATORS: GeneratorSpec[] = [
  { id: "client-report", source: "lib/client-report-link-store.ts", minEntropyBytes: CLIENT_REPORT_LINK_TOKEN_BYTES, sample: () => newClientReportLinkToken() },
  { id: "client-link", source: "lib/client-link-crypto.ts", minEntropyBytes: 16, sample: () => newClientLinkToken() },
  { id: "business-link", source: "lib/client-link-crypto.ts", minEntropyBytes: 16, sample: () => newClientLinkToken() },
  { id: "iriss-offer", source: "lib/iriss-offer-client-link-token.ts", minEntropyBytes: 16, sample: () => newIrissOfferLinkToken() },
  { id: "iriss-pd", source: "lib/iriss-piedavajumi-store.ts", minEntropyBytes: 16, sample: () => newIrissPdToken() },
  { id: "auction-archive", source: "lib/auction-archive-offer-store.ts", minEntropyBytes: 16, sample: () => newAuctionArchiveToken() },
  { id: "b2b-verify", source: "lib/b2b-partner-verify.ts", minEntropyBytes: 16, sample: () => newB2bVerifyToken().replace(/^ver_/, "") },
  { id: "b2b-reset", source: "lib/b2b-partner-verify.ts", minEntropyBytes: 16, sample: () => newB2bResetToken().replace(/^rst_/, "") },
  { id: "b2b-invite", source: "lib/b2b-partner-invite-token.ts", minEntropyBytes: 16, sample: () => newB2bInviteToken().replace(/^inv_/, "") },
  { id: "iriss-car-share", source: "lib/iriss-car-share-store.ts", minEntropyBytes: 16, sample: () => newIrissCarShareToken() },
];

function readSource(rel: string): string {
  return readFileSync(path.join(REPO, rel), "utf8");
}

function walkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? walkFiles(p) : [p];
  });
}

function entropyBytesBase64url(token: string): number {
  return Buffer.from(token, "base64url").length;
}

function entropyBytesHex(token: string): number {
  return Buffer.from(token, "hex").length;
}

describe("publisko tokenu reģistrs: entropija un avots", () => {
  it.each(PUBLIC_TOKEN_GENERATORS)(
    "$id: >= $minEntropyBytes baiti, unikāls, bez Math.random avotā",
    (spec) => {
      const src = readSource(spec.source);
      expect(src).toMatch(/randomBytes|randomUUID/);
      expect(src).not.toMatch(/\bMath\.random\s*\(/);

      const a = spec.sample();
      const b = spec.sample();
      expect(a).not.toBe(b);

      const bits =
        spec.id.startsWith("b2b-") ?
          entropyBytesHex(a) * 8
        : entropyBytesBase64url(a) * 8;
      expect(bits).toBeGreaterThanOrEqual(spec.minEntropyBytes * 8);
    },
  );

  it("iriss-car-share: vecās īsās saites (8 zīmes) joprojām der", () => {
    expect(isSafeIrissCarShareToken("k7Q2xAb1")).toBe(true);
  });
});

describe("salīdzināšana ar timingSafeEqual (hash / tokens)", () => {
  it("client-link heši: vienādi tikai pie pilnas atbilstības", () => {
    const t = newClientLinkToken();
    const h = hashClientLinkToken(t);
    expect(clientLinkHashesEqual(h, h)).toBe(true);
    expect(clientLinkHashesEqual(h, hashClientLinkToken(newClientLinkToken()))).toBe(false);
    expect(clientLinkHashesEqual("zz", h)).toBe(false);
  });

  it("iriss-offer: hash un plaintext token salīdzināšana", () => {
    const t = newIrissOfferLinkToken();
    const h = hashIrissOfferLinkToken(t);
    expect(irissOfferLinkHashesEqual(h, h)).toBe(true);
    expect(irissOfferLinkHashesEqual(h, hashIrissOfferLinkToken(newIrissOfferLinkToken()))).toBe(false);
    expect(irissOfferLinkTokensEqual(t, t)).toBe(true);
    expect(irissOfferLinkTokensEqual(t, newIrissOfferLinkToken())).toBe(false);
  });

  it("B2B verifikācijas tokens: sha256 salīdzināšana", () => {
    const t = newB2bVerifyToken();
    expect(isSafeB2bVerifyToken(t)).toBe(true);
    expect(b2bVerifyTokensEqual(hashB2bVerifyToken(t), t)).toBe(true);
    expect(b2bVerifyTokensEqual(hashB2bVerifyToken(t), newB2bVerifyToken())).toBe(false);
    const reset = newB2bResetToken();
    expect(isSafeB2bResetToken(reset)).toBe(true);
    expect(b2bVerifyTokensEqual(hashB2bVerifyToken(reset), reset)).toBe(true);
  });
});

describe("B2B partnera vienreizējie tokeni (krātuve, mock bez Blob)", () => {
  beforeEach(() => {
    rmSync(path.join(os.tmpdir(), "provin-b2b-partners"), { recursive: true, force: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadStore() {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.resetModules();
    return import("@/lib/b2b-partner-store");
  }

  it("e-pasta apstiprināšana un paroles atiestatīšana: otrais mēģinājums ar to pašu tokenu → invalid", async () => {
    const store = await loadStore();
    const created = await store.createB2bPartner(
      {
        companyName: "SIA Demo",
        companyReg: "40000000000",
        companyAddress: "Rīga",
        contactName: "Anna",
        email: "anna-demo@piemers.lv",
        phone: "+37120000001",
      },
      "ParoleDemo123!",
      { requireEmailVerification: true },
    );
    expect(created.ok).toBe(true);
    if (!created.ok || !created.verifyToken) return;
    const token = created.verifyToken;

    const first = await store.consumeB2bPartnerVerifyToken(token);
    expect(first.ok).toBe(true);

    const again = await store.consumeB2bPartnerVerifyToken(token);
    expect(again.ok).toBe(false);

    const resetReq = await store.requestB2bPartnerPasswordReset("anna-demo@piemers.lv");
    expect(resetReq).not.toBeNull();
    if (!resetReq) return;
    const resetToken = resetReq.token;
    const pwOk = await store.completeB2bPartnerPasswordReset(resetToken, "JaunaParole456!");
    expect(pwOk.ok).toBe(true);
    const resetAgain = await store.completeB2bPartnerPasswordReset(resetToken, "CitaParole789!");
    expect(resetAgain.ok).toBe(false);
  });

  it("beidzies verifikācijas hash tiek noraidīts", async () => {
    const store = await loadStore();
    const created = await store.createB2bPartner(
      {
        companyName: "SIA Termins",
        companyReg: "40000000001",
        companyAddress: "Rīga",
        contactName: "Oskars",
        email: "oskars@piemers.lv",
        phone: "+37120000002",
      },
      "ParoleDemo123!",
      { requireEmailVerification: true },
    );
    if (!created.ok || !created.verifyToken) return;
    const exp = Date.parse("2099-01-01T00:00:00.000Z");
    expect(isB2bVerifyHashOpen(new Date(exp).toISOString(), exp - 1)).toBe(true);
    expect(isB2bVerifyHashOpen("2020-01-01T00:00:00.000Z", Date.now())).toBe(false);
    const partner = await store.getB2bPartnerByEmail("oskars@piemers.lv");
    expect(partner?.emailVerifyExpiresAt).toBeTruthy();
  });
});

describe("krātuve: hash-only vs plaintext (atrest)", () => {
  it("client-report un business/client link faili nesatur plaintext tokenu", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ptl-"));
    vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.resetModules();

    const reportStore = await import("@/lib/client-report-link-store");
    const created = await reportStore.createClientReportLink("cs_ptl_1", { locale: "lv" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const disk = walkFiles(dir).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(disk).not.toContain(created.token);
    expect(disk).toContain(reportStore.hashClientReportLinkToken(created.token));
    rmSync(dir, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it.todo(
    "P2 lib/iriss-offer-client-link-store.ts: token JSON ierakstā glabā arī plaintext token lauku (lēmums: migrācija uz hash)",
  );
  it.todo(
    "P2 lib/iriss-piedavajumi-store.ts: pilnajā piedavajumi/<id>.json ierakstā glabā linkToken plaintext (lēmums: migrācija uz hash)",
  );
  it.todo(
    "P2 lib/iriss-car-share-store.ts: car-share-links.json glabā gan token, gan tokenHash (lēmums: migrācija uz hash)",
  );
  it.todo(
    "P2 lib/b2b-partner-invite-store.ts: uzaicinājumu dokumentā glabā pilnu invite tokenu (lēmums: migrācija uz hash)",
  );
});