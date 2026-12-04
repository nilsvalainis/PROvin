/**
 * Ārējo integrāciju retry / idempotences audits (tikai testi, bez produkcijas koda labojumiem).
 * Trūkumi: it.todo ar P1/P2 + fiksēts skaits, lai jauni parādi krīt CI.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createDropboxClient } from "@/lib/dropbox-client";
import { stripeLegacyAuditCheckoutIdempotencyKey } from "@/lib/stripe-checkout-idempotency";
import { notifyReportReadySendFingerprint } from "@/lib/notify-report-ready-send-idempotency-core";
import {
  debitB2bCredit,
  emptyB2bCreditWallet,
  grantB2bCredits,
  rememberB2bDebitKey,
  remainingB2bCredits,
  walletHasDebitKey,
} from "@/lib/b2b-partner-credits";
import { fetchSpeckrVehicleSpecs, speckrIdempotencyKey } from "@/lib/speckr-api";
import { wakeAivars } from "@/lib/iriss-aivars-wake";
import { relayFetch, readEcsddRelayConfig } from "@/lib/ecsdd-auto";
import { saveWaybillPdfToDropbox } from "@/lib/iriss-waybill-dropbox-core";
import { DropboxApiError, type DropboxEntry } from "@/lib/dropbox-client";

const ROOT = process.cwd();

function src(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

/** Statiskais reģistrs: kur serverī raksta ārēji vai izraisa blakusefektus. */
const INTEGRATION_SITES = [
  {
    id: "dropbox_client",
    module: "lib/dropbox-client.ts",
    checks: [
      { label: "429/5xx retry līdz 3", pattern: /res\.status === 429 \|\| res\.status >= 500/ },
      { label: "upload mode add (ne pārraksta)", pattern: /mode: "add" \| "overwrite" = "add"/ },
    ],
  },
  {
    id: "dropbox_waybill",
    module: "lib/iriss-waybill-dropbox-core.ts",
    checks: [
      { label: "idempotents pēc numura", pattern: /Idempotents/ },
      { label: "upload add bez autorename", pattern: /upload\(target, input\.bytes, "add", \{ autorename: false \}\)/ },
    ],
  },
  {
    id: "blob_if_match",
    module: "lib/blob-if-match-put.ts",
    checks: [
      { label: "CAS atkārtojumi", pattern: /BLOB_CAS_ATTEMPTS = 6/ },
      { label: "ifMatch rakstīšana", pattern: /putBlobBodyIfMatch/ },
    ],
  },
  {
    id: "blob_json_read_retry",
    module: "lib/b2b-json-doc-store.ts",
    checks: [
      { label: "JSON lasīšanas atkārtojums", pattern: /JSON_RETRY_DELAY_MS = 300/ },
      { label: "CAS update", pattern: /compareAndSwap/ },
    ],
  },
  {
    id: "client_report_sends",
    module: "lib/client-report-sends.ts",
    checks: [
      { label: "versiju žurnāls", pattern: /recordClientReportSend/ },
      { label: "blob put arhīvam", pattern: /allowOverwrite: true/ },
    ],
  },
  {
    id: "partner_report_pdf",
    module: "lib/partner-client-report-storage.ts",
    checks: [
      { label: "viena PDF pathname uz session", pattern: /client-reports\/\$\{sessionId\}\.pdf/ },
    ],
  },
  {
    id: "smtp_send",
    module: "lib/email/send-transactional.ts",
    checks: [
      { label: "nodemailer sendMail", pattern: /transport\.sendMail\(/ },
    ],
  },
  {
    id: "notify_telegram",
    module: "lib/notify.ts",
    checks: [
      { label: "telegram viens fetch", pattern: /api\.telegram\.org/ },
    ],
  },
  {
    id: "stripe_webhook_dedupe",
    module: "app/api/webhooks/stripe/route.ts",
    checks: [
      { label: "fulfillment dedupe", pattern: /fulfillment already recorded/ },
      { label: "dedupe store", pattern: /stripe-webhook-dedupe/ },
    ],
  },
  {
    id: "stripe_refund_idempotency",
    module: "app/api/admin/dealer-data/refund/route.ts",
    checks: [
      { label: "Stripe idempotencyKey atmaksai", pattern: /idempotencyKey: `provin-dealer-refund-/ },
    ],
  },
  {
    id: "ecsdd_worker",
    module: "lib/ecsdd-auto.ts",
    checks: [
      { label: "relay fetch ar timeout", pattern: /AbortSignal\.timeout/ },
      { label: "auto start idempotence", pattern: /ecsddAutoPrevAllowsStart/ },
    ],
  },
  {
    id: "aivars_wake",
    module: "lib/iriss-aivars-wake.ts",
    checks: [
      { label: "īss timeout", pattern: /AIVARS_WAKE_TIMEOUT_MS = 3000/ },
    ],
  },
  {
    id: "b2b_partner_debit",
    module: "app/api/partner/orders/route.ts",
    checks: [
      { label: "Idempotency-Key header", pattern: /idempotency-key/ },
      { label: "wallet CAS", pattern: /updateB2bCreditWallet/ },
      { label: "atjauno kredītu ja queue_failed", pattern: /forgetB2bDebitKeys/ },
    ],
  },
  {
    id: "b2b_wallet",
    module: "lib/b2b-wallet.ts",
    checks: [
      { label: "purchase idempotency key", pattern: /purchaseKey\(args\.idempotencyKey\)/ },
    ],
  },
  {
    id: "notify_report_ready",
    module: "lib/notify-report-ready-handler.ts",
    checks: [
      { label: "SMTP sūtīšana", pattern: /sendReportReadyEmail/ },
      { label: "sūtīšanas idempotence", pattern: /tryBeginNotifyReportReadySend/ },
    ],
  },
  {
    id: "speckr_api",
    module: "lib/speckr-api.ts",
    checks: [
      { label: "idempotency-key header", pattern: /idempotency-key": speckrIdempotencyKey/ },
    ],
  },
] as const;

/** Reģistrētie trūkumi - nelabo šajā PR. Palielinot/samazinot, atjauno KNOWN_DEBT_COUNT. */
export const INTEGRATION_KNOWN_DEBT = [
  {
    id: "smtp-send-no-transient-retry",
    priority: "P2" as const,
    note: "send-transactional: viens sendMail bez atkārtojuma pie 421/451/5xx - admina/klients e-pasts var pazust.",
  },
  {
    id: "telegram-notify-no-retry-dedupe",
    priority: "P2" as const,
    note: "notifyAdminTelegram un SLA ziņa: bez retry un bez atkārtojuma atslēgas - webhook atkārtojums dublē Telegram.",
  },
  {
    id: "ecsdd-relay-fetch-no-retry",
    priority: "P2" as const,
    note: "relayFetch uz e.csdd releju: viens mēģinājums, 503/429 netiek atkārtots.",
  },
  {
    id: "aivars-wake-no-retry-dedupe",
    priority: "P2" as const,
    note: "wakeAivars: fire-and-forget bez dedupe - atkārtots cron/reminder var divreiz pamodināt Aivaru par vienu darbu.",
  },
  {
    id: "client-report-send-two-step-blob",
    priority: "P2" as const,
    note: "recordClientReportSend: PDF put un žurnāla put atsevišķi - otrā kļūda atstāj arhīvu bez žurnāla ieraksta.",
  },
  {
    id: "plain-blob-put-no-network-retry",
    priority: "P2" as const,
    note: "tiešais @vercel/blob put (piem. partner-client-report-storage, cron-notify) bez 429/5xx atkārtojuma.",
  },
  {
    id: "speckr-fetch-no-http-retry",
    priority: "P2" as const,
    note: "fetchSpeckrVehicleSpecs lieto idempotency-key, bet 429/503/timeout netiek atkārtots.",
  },
] as const;

const KNOWN_DEBT_COUNT = 7;

describe("ārējo integrāciju statiskais reģistrs", () => {
  it.each(INTEGRATION_SITES)("$id ($module)", (site) => {
    const text = src(site.module);
    for (const c of site.checks) {
      expect(text, `${site.id}: ${c.label}`).toMatch(c.pattern);
    }
  });

  it("Stripe checkout.sessions.create ar idempotencyKey (zināmi moduļi)", () => {
    const paths = [
      "app/api/checkout/route.ts",
      "app/api/checkout/test-pricing/route.ts",
      "app/api/checkout/partner/topup/route.ts",
      "lib/manual-order-checkout.ts",
    ];
    const bare = paths.filter((p) => {
      const t = src(p);
      return t.includes("checkout.sessions.create") && !/idempotencyKey|idempotency_key/i.test(t);
    });
    expect(bare).toEqual([]);
  });
});

describe("uzvedība: Dropbox 503 simulācija", () => {
  it("trīs 503 atbildes - retries_exhausted, tieši 3 fetch", async () => {
    vi.useFakeTimers();
    const token = { get: async () => "tok", invalidate: () => undefined };
    const impl = vi.fn(async () => new Response("busy", { status: 503 }));
    const c = createDropboxClient({ token, fetchImpl: impl });
    const p = c.getMetadata("/x");
    const assertion = expect(p).rejects.toMatchObject({ name: "DropboxApiError", status: 503 });
    await vi.runAllTimersAsync();
    await assertion;
    expect(impl).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });
});

describe("uzvedība: waybill PDF Dropbox (papildina iriss-waybill-dropbox-core.test)", () => {
  function entry(name: string, size: number): DropboxEntry {
    return {
      tag: "file",
      id: `id:${name}`,
      name,
      pathLower: `/p/${name}`.toLowerCase(),
      pathDisplay: `/p/${name}`,
      rev: "1",
      size,
      contentHash: "",
      serverModified: "",
    };
  }

  it("503 simulācija: otrais mēģinājums izdodas", async () => {
    let fails = 1;
    const files = new Map<string, DropboxEntry>();
    const client = {
      async listAll() {
        return { entries: [...files.values()], cursor: "" };
      },
      async getMetadata(p: string) {
        for (const e of files.values()) {
          if (e.id === p || e.pathLower === p.toLowerCase() || e.pathDisplay === p) return e;
          const key = p.split("/").pop()?.toLowerCase();
          if (key && e.name.toLowerCase() === key) return e;
        }
        return null;
      },
      async upload(path: string, bytes: Uint8Array) {
        if (fails > 0) {
          fails -= 1;
          throw new DropboxApiError(503, "internal");
        }
        const e = entry(path.split("/").pop() ?? "x.pdf", bytes.byteLength);
        files.set(e.pathLower, e);
        return e;
      },
    };
    const res = await saveWaybillPdfToDropbox({ client, sleep: async () => undefined }, {
      folder: "/p",
      fileName: "P02813_ZZ999-9.pdf",
      waybillNo: "P02813",
      bytes: new Uint8Array([1, 2, 3]),
      attempts: 3,
    });
    expect(res).toMatchObject({ ok: true, reused: false });
  });

  it("dubults saglabājums ar vienu ievadi - viena augšupielāde", async () => {
    const client = {
      entries: [] as DropboxEntry[],
      uploads: 0,
      async listAll() {
        return { entries: this.entries, cursor: "" };
      },
      async getMetadata(p: string) {
        return this.entries.find((e) => e.pathLower === p.toLowerCase()) ?? null;
      },
      async upload(path: string, bytes: Uint8Array) {
        this.uploads += 1;
        const e = entry(path.split("/").pop() ?? "f.pdf", bytes.byteLength);
        this.entries.push(e);
        return e;
      },
    };
    const input = {
      folder: "/p",
      fileName: "P02813_ZZ999-9.pdf",
      waybillNo: "P02813",
      bytes: new Uint8Array([5]),
    };
    await saveWaybillPdfToDropbox({ client, sleep: async () => undefined }, input);
    const again = await saveWaybillPdfToDropbox({ client, sleep: async () => undefined }, input);
    expect(again).toMatchObject({ ok: true, reused: true });
    expect(client.uploads).toBe(1);
  });
});

describe("uzvedība: B2B kredīta atslēga", () => {
  it("walletHasDebitKey aptur otro norakstīšanu ar to pašu atslēgu", () => {
    const now = new Date("2026-12-04T10:00:00.000Z");
    let wallet = grantB2bCredits(emptyB2bCreditWallet(), "business", 3, now);
    const key = "idem_ZZ9999";
    expect(walletHasDebitKey(wallet, key)).toBe(false);
    const first = debitB2bCredit(wallet, "business", now);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    wallet = rememberB2bDebitKey(first.wallet, key);
    const left = remainingB2bCredits(wallet.lots, now).business;
    if (!walletHasDebitKey(wallet, key)) {
      debitB2bCredit(wallet, "business", now);
    }
    expect(remainingB2bCredits(wallet.lots, now).business).toBe(left);
  });
});

describe("uzvedība: Speckr un Aivars worker", () => {
  const SPECKR_VIN = "WVWZZZ1KZAW000001";

  it("Speckr: 429 - viens fetch, bez atkārtojuma viena izsaukuma ietvaros", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 429 }));
    const out = await fetchSpeckrVehicleSpecs(SPECKR_VIN, { env: { SPECKR_API_KEY: "spk_live_x" }, fetchImpl });
    expect(out.outcome).toBe("error");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("Speckr: idempotency-key stabils pa VIN starp izsaukumiem", async () => {
    const body = JSON.stringify({
      vin: SPECKR_VIN,
      title: "Test",
      vehicle: { year: "2020", make: "VW", model: "Golf" },
    });
    const fetchImpl = vi.fn(async () =>
      new Response(body, { status: 200, headers: { "content-type": "application/json" } }),
    );
    const env = { SPECKR_API_KEY: "spk_live_x" };
    await fetchSpeckrVehicleSpecs(SPECKR_VIN, { env, fetchImpl });
    await fetchSpeckrVehicleSpecs(SPECKR_VIN, { env, fetchImpl });
    const calls = fetchImpl.mock.calls as unknown as [string, RequestInit | undefined][];
    const h1 = calls[0]?.[1]?.headers as Record<string, string>;
    const h2 = calls[1]?.[1]?.headers as Record<string, string>;
    expect(h1["idempotency-key"]).toBe(h2["idempotency-key"]);
    expect(h1["idempotency-key"]).toBe(speckrIdempotencyKey(SPECKR_VIN));
  });

  it("wakeAivars: divi izsaukumi ar vienu jobId - divi HTTP (nav dedupe)", async () => {
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));
    const env = {
      IRISS_AIVARS_WAKE_URL: "https://worker.example.invalid/wake",
      IRISS_AIVARS_WAKE_TOKEN: "tok_1234567890123456",
    };
    const jobId = "wbr_zz9999";
    expect(await wakeAivars(jobId, { env, fetchImpl })).toEqual({ ok: true, status: 200 });
    expect(await wakeAivars(jobId, { env, fetchImpl })).toEqual({ ok: true, status: 200 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("relayFetch: 503 netiek atkārtots (viens fetch)", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetchImpl);
    try {
      const config = readEcsddRelayConfig({
        ECSDD_RELAY_URL: "https://relay.example.invalid",
        ECSDD_RELAY_TOKEN: "tok_1234567890123456",
        ECSDD_AUTO_ENABLED: "1",
      });
      expect(config).toBeTruthy();
      const { res } = await relayFetch(config!, "/session");
      expect(res.status).toBe(503);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("P1 labojumi (notify un Stripe checkout)", () => {
  it("notify-report-ready: identiskam saturam v1 un v2 atšķiras atslēga (labota atkārtota sūtīšana)", () => {
    const base = {
      sessionId: "manual_order_1700000000000_zz",
      to: "klients@example.com",
      serverPdfPathname: "admin-report-pdf/x/1.pdf",
      contentKey: "deadbeef",
      attachmentFingerprint: "fp",
    };
    const first = notifyReportReadySendFingerprint({ ...base, expectedVersion: 1 });
    const duplicate = notifyReportReadySendFingerprint({ ...base, expectedVersion: 1 });
    const corrected = notifyReportReadySendFingerprint({ ...base, expectedVersion: 2 });
    expect(first).toBe(duplicate);
    expect(corrected).not.toBe(first);
    expect(src("lib/notify-report-ready-handler.ts")).toMatch(/alreadySent:\s*true/);
  });

  it("checkout.sessions.create: idempotencyKey visos četros moduļos un stabils vienam mēģinājumam", () => {
    const nowMs = 1_700_000_000_000;
    const a = stripeLegacyAuditCheckoutIdempotencyKey({
      vin: "ZZ9999",
      email: "a@example.com",
      phone: "20000001",
      amountCents: 9999,
      listingUrl: "",
      nowMs,
    });
    const b = stripeLegacyAuditCheckoutIdempotencyKey({
      vin: "ZZ9999",
      email: "a@example.com",
      phone: "20000001",
      amountCents: 9999,
      listingUrl: "",
      nowMs: nowMs + 30_000,
    });
    expect(a).toBe(b);
    expect(a).toMatch(/^provin-co-audit-/);
    const routes = [
      "app/api/checkout/route.ts",
      "app/api/checkout/test-pricing/route.ts",
      "app/api/checkout/partner/topup/route.ts",
      "lib/manual-order-checkout.ts",
    ];
    for (const rel of routes) {
      expect(src(rel), rel).toMatch(/idempotencyKey:/);
    }
  });
});

describe("known debt (nelabo ar šo PR)", () => {
  it(`reģistrēto trūkumu skaits ir ${KNOWN_DEBT_COUNT}`, () => {
    expect(INTEGRATION_KNOWN_DEBT.length).toBe(KNOWN_DEBT_COUNT);
    expect(INTEGRATION_KNOWN_DEBT.every((d) => d.priority === "P2")).toBe(true);
    expect(INTEGRATION_KNOWN_DEBT.filter((d) => d.priority === "P2").length).toBe(7);
  });

  for (const debt of INTEGRATION_KNOWN_DEBT) {
    it.todo(`[${debt.priority}] ${debt.id}: ${debt.note}`);
  }
});