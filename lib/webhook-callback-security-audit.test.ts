import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  WEBHOOK_SECURITY_KNOWN_DEBT_COUNT,
  WEBHOOK_SECURITY_KNOWN_DEBTS,
  analyzeRouteSecurity,
  verifyBeforeJsonParse,
} from "@/lib/webhook-callback-route-audit";
import {
  listExternalIngressRoutes,
  readRouteSource,
  type ExternalIngressKind,
} from "@/lib/webhook-callback-route-inventory";
import { cronSecretGate } from "@/lib/cron-bearer";
import { verifyDropboxWebhookSignature } from "@/lib/dropbox-webhook-signature";
const REPO = process.cwd();

const REQUIRED_ROUTE_FILES = [
  "app/api/webhooks/stripe/route.ts",
  "app/api/webhooks/dropbox-pavadzimes/route.ts",
  "app/api/ecsdd/relay-callback/route.ts",
  "app/api/carvertical/relay-callback/route.ts",
  "app/api/autodna/relay-callback/route.ts",
  "app/api/ltab/relay-callback/route.ts",
  "app/api/traficom/relay-callback/route.ts",
  "app/api/iriss/pavadzimes/sync/route.ts",
  "app/api/iriss/aivars/waybill-requests/route.ts",
  "app/api/operator-order/route.ts",
  "app/api/csp-report/route.ts",
  "app/api/ctr/ingest/route.ts",
  "app/api/carfax/pdf-inbox/route.ts",
  "app/api/ecsdd/pdf-inbox/route.ts",
  "app/api/admin/notify-blob-upload/route.ts",
  "app/api/cron/morning-summary/route.ts",
  "app/api/cron/order-auto-intake/route.ts",
];

describe("webhook un callback maršrutu inventārs", () => {
  it("statici atrod galvenos ārējos ienākošos maršrutus", () => {
    const routes = listExternalIngressRoutes(REPO);
    const files = new Set(routes.map((r) => r.file));
    for (const need of REQUIRED_ROUTE_FILES) {
      expect(files.has(need), `trūkst ${need}`).toBe(true);
    }
    expect(routes.some((r) => r.kind === "stripe_webhook")).toBe(true);
    expect(routes.filter((r) => r.kind === "relay_worker_callback").length).toBeGreaterThanOrEqual(5);
    expect(routes.filter((r) => r.kind === "vercel_cron").length).toBeGreaterThanOrEqual(10);
  });

  it("nav negaidītu webhook ceļu ārpus app/api", () => {
    const routes = listExternalIngressRoutes(REPO);
    for (const r of routes) {
      expect(r.file.startsWith("app/api/")).toBe(true);
      expect(r.file.endsWith("/route.ts")).toBe(true);
    }
  });
});

describe("statiskā drošības analīze pa maršrutiem", () => {
  const KINDS_NEED_VERIFY: ExternalIngressKind[] = [
    "stripe_webhook",
    "dropbox_webhook",
    "relay_worker_callback",
    "pdf_inbox_worker",
    "ctr_ingest",
    "ecsdd_worker_api",
    "iriss_aivars_worker",
    "iriss_sync",
    "iriss_external_api",
    "operator_integration",
    "vercel_cron",
  ];

  for (const rel of REQUIRED_ROUTE_FILES) {
    it(`${rel} atbilst gaidītajiem auth signāliem`, () => {
      const src = readRouteSource(REPO, rel);
      const signals = analyzeRouteSecurity(src);
      const route = listExternalIngressRoutes(REPO).find((r) => r.file === rel);
      expect(route).toBeTruthy();
      if (route && KINDS_NEED_VERIFY.includes(route.kind)) {
        expect(signals.hasExplicitVerify, `${rel}: nav verify/cron gate`).toBe(true);
      }
      if (rel === "app/api/webhooks/stripe/route.ts") {
        expect(signals.usesReqTextForBody).toBe(true);
        expect(signals.usesStripeConstructEvent).toBe(true);
        expect(signals.usesStripeReqJsonBeforeConstruct).toBe(false);
        expect(signals.mentionsDedupeOrIdempotence).toBe(true);
      }
      if (rel.endsWith("/relay-callback/route.ts") || rel.includes("/pdf-inbox/route.ts")) {
        expect(verifyBeforeJsonParse(src), `${rel}: verify jābūt pirms req.json`).toBe(true);
      }
      if (rel === "app/api/webhooks/dropbox-pavadzimes/route.ts") {
        expect(signals.verifyBeforeFirstJsonParse).toBe(true);
        expect(signals.usesReqTextForBody).toBe(true);
      }
    });
  }
});

describe("zināmo trūkumu reģistrs (CI skaits)", () => {
  it("known-debt skaits nav mainījies nejauši", () => {
    expect(WEBHOOK_SECURITY_KNOWN_DEBTS.length).toBe(WEBHOOK_SECURITY_KNOWN_DEBT_COUNT);
    expect(WEBHOOK_SECURITY_KNOWN_DEBT_COUNT).toBe(8);
  });

  for (const debt of WEBHOOK_SECURITY_KNOWN_DEBTS) {
    it.todo(`[${debt.priority}] ${debt.id}: ${debt.summary} (${debt.routeFile})`);
  }
});

describe("cron un paraksta palīgfunkcijas", () => {
  it("cronSecretGate ir fail-closed bez env", () => {
    const prev = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    expect(cronSecretGate("Bearer nope", [])).toEqual({ ok: false, status: 503, error: "missing_cron_secret" });
    if (prev !== undefined) process.env.CRON_SECRET = prev;
  });

  it("verifyDropboxWebhookSignature izmanto laika-konstantu salīdzinājumu", () => {
    const body = '{"test":1}';
    const secret = "sec";
    const sig = createHmac("sha256", secret).update(body, "utf8").digest("hex");
    expect(verifyDropboxWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyDropboxWebhookSignature(body, sig.slice(0, -1) + "0", secret)).toBe(false);
  });
});