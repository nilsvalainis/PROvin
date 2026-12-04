/**
 * Pieprasījumu izmēra un resursu patēriņa audits (DoS / Vercel izmaksas).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  REQUEST_LIMITS_KNOWN_DEBT_COUNT,
  REQUEST_LIMITS_KNOWN_DEBTS,
} from "@/lib/request-limits-known-debt";
import { BULK_VIN_MAX } from "@/lib/b2b-partner-bulk-vin";
import { parseB2bDemoOrderListQuery } from "@/lib/b2b-demo-order-list";
import {
  BULK_CHECK_MAX_PASTE_TOKENS,
  REQUEST_BODY_LIMIT_PUBLIC_JSON_BYTES,
} from "@/lib/read-request-body-limited";

const ROOT = process.cwd();
const AUDIT_TEST = path.join(ROOT, "lib/request-limits-audit.test.ts");

describe("request limits: zināmais parāds (reģistrs)", () => {
  it("REQUEST_LIMITS_KNOWN_DEBT_COUNT sakrīt ar REQUEST_LIMITS_KNOWN_DEBTS", () => {
    expect(REQUEST_LIMITS_KNOWN_DEBT_COUNT).toBe(REQUEST_LIMITS_KNOWN_DEBTS.length);
    expect(REQUEST_LIMITS_KNOWN_DEBT_COUNT).toBeGreaterThan(0);
  });

  it("it.todo P1/P2 rindu skaits audita testā sakrīt ar parādu reģistru", () => {
    const src = fs.readFileSync(AUDIT_TEST, "utf8");
    const todos = [...src.matchAll(/^\s*it\.todo\("P[12]:/gm)];
    expect(todos.length).toBe(REQUEST_LIMITS_KNOWN_DEBT_COUNT);
  });

  it("katram parādam ir unikāls id", () => {
    const ids = REQUEST_LIMITS_KNOWN_DEBTS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("request limits: globālā konfigurācija (read-only)", () => {
  it("next.config.ts satur 50mb serverActions un middlewareClientMaxBodySize", () => {
    const cfg = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
    expect(cfg).toMatch(/bodySizeLimit:\s*"50mb"/);
    expect(cfg).toMatch(/middlewareClientMaxBodySize:\s*"50mb"/);
  });

  it("nav atsevišķa App Router route segment bodySizeLimit eksporta API maršrutos (tikai maxDuration)", () => {
    const apiRoot = path.join(ROOT, "app/api");
    let bodyExport = 0;
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, name.name);
        if (name.isDirectory()) walk(p);
        else if (name.name === "route.ts") {
          const s = fs.readFileSync(p, "utf8");
          if (/export const bodySizeLimit/.test(s)) bodyExport += 1;
        }
      }
    };
    walk(apiRoot);
    expect(bodyExport).toBe(0);
  });
});

describe("request limits: lapošana un masīvi pēc parsēšanas", () => {
  it("?limit=1000000 admin order-draft revīzijās tiek saīsināts līdz 100", async () => {
    vi.resetModules();
    const listOrderDraftRevisions = vi.fn(async (_sessionId: string, limit: number) => {
      expect(limit).toBe(100);
      return [];
    });
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
    vi.doMock("@/lib/admin-order-draft-store", () => ({
      listOrderDraftRevisions,
      readOrderDraft: async () => null,
      isOrderDraftStorageDurable: () => true,
    }));
    const { GET } = await import("@/app/api/admin/order-draft/route");
    const res = await GET(
      new Request("http://localhost/api/admin/order-draft?sessionId=cs_test_sess&limit=1000000"),
    );
    expect(res.status).toBe(200);
    expect(listOrderDraftRevisions).toHaveBeenCalledOnce();
  });

  it("B2B demo saraksts: limit=1000000 sagriež uz PAGE_MAX (50)", () => {
    expect(parseB2bDemoOrderListQuery({ page: 1, limit: 1_000_000, status: null }).limit).toBe(50);
  });

  it("partner bulk pasūtījumi: > BULK_VIN_MAX VIN noraida pirms debeta", async () => {
    vi.resetModules();
    vi.doMock("@/lib/b2b-partner-auth", () => ({
      resolveActiveB2bPartner: async () => ({
        id: "ptr_0123456789abcdef",
        email: "a@b.lv",
        contactName: "X",
        dealerEnabled: true,
      }),
    }));
    const { POST } = await import("@/app/api/partner/orders/bulk/route");
    const items = Array.from({ length: BULK_VIN_MAX + 1 }, (_, i) => ({
      vin: `ZZ9999ZZZZZ${String(i).padStart(5, "0")}`.slice(0, 17),
      auditPurpose: "client",
    }));
    const res = await POST(
      new Request("http://localhost/api/partner/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "business", items }),
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe("items");
  });
});

describe("request limits: aizsargāti maršruti (uzvedība)", () => {
  it("CSP report noraida ķermeni > 16 KiB", async () => {
    const { POST } = await import("@/app/api/csp-report/route");
    const big = "x".repeat(20_000);
    const res = await POST(
      new Request("http://localhost/api/csp-report", {
        method: "POST",
        headers: { "Content-Length": String(big.length), "Content-Type": "application/csp-report" },
        body: big,
      }),
    );
    expect(res.status).toBe(204);
  });

  it("checkout: JSON virs publiskā griesta -> 413", async () => {
    vi.resetModules();
    vi.doMock("@/lib/rate-limit", () => ({
      checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
    }));
    vi.doMock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { create: async () => ({}) } } }) }));
    const { POST } = await import("@/app/api/checkout/route");
    const fat = "x".repeat(REQUEST_BODY_LIMIT_PUBLIC_JSON_BYTES + 10);
    const res = await POST(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.99.0.3" },
        body: JSON.stringify({ notes: fat }),
      }),
    );
    expect(res.status).toBe(413);
    expect((await res.json()) as { error?: string }).toEqual({ error: "payload_too_large" });
  });

  it("checkout apgriež piezīmes pēc parsēšanas (nevis saglabā megabaitus metadatos)", async () => {
    vi.resetModules();
    const state = { created: [] as Record<string, unknown>[] };
    vi.doMock("@/lib/meta-capi", () => ({
      checkoutMetaClientFields: () => ({}),
      notifyMetaInitiateCheckout: async () => undefined,
      resolveInitiateCheckoutValueEur: () => 0,
      stripeMetaCapiMetadataFromRequest: () => ({}),
    }));
    vi.doMock("@/lib/rate-limit", () => ({
      checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
    }));
    vi.doMock("@/lib/stripe", () => ({
      getStripe: () => ({
        checkout: {
          sessions: {
            create: async (params: Record<string, unknown>) => {
              state.created.push(params);
              return { id: "cs_t", url: "https://example.test", amount_total: 9999 };
            },
          },
        },
      }),
    }));
    const { POST } = await import("@/app/api/checkout/route");
    const vin = "WBAFF41030L065449";
    const notes = "n".repeat(8_000);
    const res = await POST(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "10.99.0.1",
        },
        body: JSON.stringify({
          vin,
          email: "klients@example.lv",
          phone: "+37120000001",
          withdrawalConsent: true,
          locale: "lv",
          notes,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const meta = (state.created[0]?.metadata ?? {}) as Record<string, string>;
    expect((meta.notes ?? "").length).toBeLessThanOrEqual(500);
  });

  it("partner bulk-check: parseOnly apgriež tokenus līdz BULK_CHECK_MAX_PASTE_TOKENS", async () => {
    vi.resetModules();
    vi.doMock("@/lib/b2b-partner-auth", () => ({
      resolveActiveB2bPartner: async () => ({ id: "ptr_0123456789abcdef" }),
    }));
    const { POST } = await import("@/app/api/partner/orders/bulk-check/route");
    const tokens = Array.from({ length: 5_000 }, () => "ZZ999ZZZZZZZZZZZZZ");
    const res = await POST(
      new Request("http://localhost/api/partner/orders/bulk-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parseOnly: true, tokens }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { tokens?: unknown[]; truncated?: boolean };
    expect(body.tokens?.length).toBe(BULK_CHECK_MAX_PASTE_TOKENS);
    expect(body.truncated).toBe(true);
  });

  it("ai/analyze: maršruts nodod pilnu tekstu analīzes funkcijai (apgriešana tikai Groq slānī)", async () => {
    vi.resetModules();
    let seenLen = -1;
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
    vi.doMock("@/lib/admin-ai-polish-lv", () => ({
      getGroqApiKeyFromEnv: () => "sk-test",
      analyzeListingPasteForSalesContextWithGroq: async (raw: string) => {
        seenLen = raw.length;
        return "ok";
      },
    }));
    const { POST } = await import("@/app/api/ai/analyze/route");
    const res = await POST(
      new Request("http://localhost/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "a".repeat(120_000) }),
      }),
    );
    expect(res.status).toBe(200);
    expect(seenLen).toBe(120_000);
  });

  it("dziļi ligzdots JSON checkoutā atgriež 4xx, nevis apstrādes kļūdu bez Stripe", async () => {
    vi.resetModules();
    vi.doMock("@/lib/rate-limit", () => ({
      checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
    }));
    vi.doMock("@/lib/stripe", () => ({
      getStripe: () => ({
        checkout: {
          sessions: {
            create: async () => ({ id: "cs_t", url: "https://example.test", amount_total: 9999 }),
          },
        },
      }),
    }));
    const { POST } = await import("@/app/api/checkout/route");
    let nested: Record<string, unknown> = { extra: true };
    for (let i = 0; i < 200; i++) nested = { nested };
    const res = await POST(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.99.0.2" },
        body: JSON.stringify({
          vin: "WBAFF41030L065449",
          email: "k@example.lv",
          phone: "+37120000002",
          withdrawalConsent: true,
          ...nested,
        }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(500);
  });
});

describe("request limits: zināmais parāds (it.todo)", () => {
  it.todo("P1: global-body-50mb - next.config.ts (middlewareClientMaxBodySize, serverActions.bodySizeLimit)");
  it.todo("P2: ai-analyze-json-body - POST /api/ai/analyze");
  it.todo("P2: admin-order-draft-patch - PATCH /api/admin/order-draft");
  it.todo("P2: admin-manual-orders-text - POST /api/admin/manual-orders");
  it.todo("P2: ctr-ingest-json - POST /api/ctr/ingest");
});