/**
 * B2B partneru maks un demo tenant admin maršruti (bez īstas krātuves / Stripe).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

const PARTNER_ID = "ptr_0123456789abcdef";
const TENANT_ID = "tnt_abc123456789";

const partner = {
  id: PARTNER_ID,
  companyName: "Test SIA",
  companyReg: "40000000000",
  companyAddress: "Rīga",
  status: "active" as const,
  walletPrices: { business: null, dealer_raw: null, dealer_pro: null },
  walletHiddenProducts: [] as string[],
};

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }) }));

vi.mock("@/lib/b2b-partner-store", () => ({
  getB2bPartnerById: async (id: string) => (id === PARTNER_ID ? partner : null),
  updateB2bPartner: vi.fn(async () => ({ ok: true })),
  deleteB2bPartner: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/b2b-wallet-store", () => ({
  readB2bWallet: async () => ({ balanceCents: 5000, ledger: [] }),
  updateB2bWallet: vi.fn(async (_id: string, fn: (w: { balanceCents: number; ledger: unknown[] }) => { value: { ok: boolean } }) => {
    const wallet = { balanceCents: 5000, ledger: [] };
    const r = fn(wallet);
    return r.value;
  }),
}));

vi.mock("@/lib/b2b-wallet", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/b2b-wallet")>();
  return {
    ...orig,
    applyB2bWalletAdjust: (wallet: { balanceCents: number }, o: { amountCents: number }) => ({
      ok: true,
      duplicate: false,
      wallet: { ...wallet, balanceCents: wallet.balanceCents + o.amountCents },
    }),
    parseB2bEuroInput: (s: string) => (s === "10" || s === "10,00" ? 1000 : "invalid"),
    validateB2bWalletPriceInput: () => ({ ok: true, prices: orig.emptyB2bWalletPrices() }),
    buildB2bWalletView: (wallet: unknown) => wallet,
    formatB2bWalletEuro: () => "10,00 €",
    parseB2bWalletHiddenProducts: () => [],
    emptyB2bWalletPrices: orig.emptyB2bWalletPrices,
    B2B_WALLET_PRODUCTS: orig.B2B_WALLET_PRODUCTS,
  };
});

vi.mock("@/lib/b2b-wallet-view", () => ({ buildB2bWalletView: (w: unknown) => w }));

vi.mock("@/lib/b2b-partner-credit-store", () => ({ deleteB2bCreditWallet: vi.fn() }));

vi.mock("@/lib/b2b-demo-store", () => ({
  listB2bDemoAdminTenants: vi.fn(async () => []),
  adminCreateB2bDemoTenant: vi.fn(async () => ({
    tenant: { id: TENANT_ID, name: "Demo", slug: "demo-test" },
    owner: { id: "usr_demo123456789" },
    generatedPassword: null,
  })),
  deleteB2bDemoTenant: vi.fn(async () => ({ ok: true })),
  addB2bDemoTenantOwner: vi.fn(async () => ({ user: { id: "usr_new123456789" }, generatedPassword: null })),
}));

vi.mock("@/lib/b2b-demo-api", () => ({ b2bDemoErrorResponse: (e: unknown) => new Response(JSON.stringify({ error: String(e) }), { status: 500 }) }));

import { PATCH as partnerPATCH } from "@/app/api/admin/partners/[id]/route";
import { GET as walletGET, PATCH as walletPATCH, POST as walletPOST } from "@/app/api/admin/partners/[id]/wallet/route";
import { POST as tenantsPOST } from "@/app/api/admin/b2b-demo/tenants/route";
import { DELETE as tenantDELETE } from "@/app/api/admin/b2b-demo/tenants/[tenantId]/route";
import { POST as tenantOwnersPOST } from "@/app/api/admin/b2b-demo/tenants/[tenantId]/owners/route";

const partnerCtx = { params: Promise.resolve({ id: PARTNER_ID }) };
const tenantCtx = { params: Promise.resolve({ tenantId: TENANT_ID }) };

function jsonReq(url: string, body: unknown, method = "POST") {
  return new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  auth.hasSession = false;
});

describe("B2B partnera maks", () => {
  it("GET wallet bez sesijas 401", async () => {
    const res = await walletGET(new Request("http://localhost/"), partnerCtx);
    expect(res.status).toBe(401);
  });

  it("POST wallet bez sesijas 401", async () => {
    const res = await walletPOST(jsonReq("http://localhost/", { amount: "10", note: "tests" }), partnerCtx);
    expect(res.status).toBe(401);
  });

  it("POST wallet ar sesiju bez summas 400", async () => {
    auth.hasSession = true;
    const res = await walletPOST(jsonReq("http://localhost/", { note: "tests" }), partnerCtx);
    expect(res.status).toBe(400);
  });

  it("POST wallet ar sesiju top-up 200", async () => {
    auth.hasSession = true;
    const res = await walletPOST(jsonReq("http://localhost/", { amount: "10", note: "Tests" }), partnerCtx);
    expect(res.status).toBe(200);
  });

  it("PATCH wallet ar sesiju nederīgs hidden 400", async () => {
    auth.hasSession = true;
    const res = await walletPATCH(jsonReq("http://localhost/", { hidden: "not-array" }, "PATCH"), partnerCtx);
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/admin/partners/[id]", () => {
  it("bez sesijas 401", async () => {
    const res = await partnerPATCH(jsonReq("http://localhost/", { status: "disabled" }, "PATCH"), partnerCtx);
    expect(res.status).toBe(401);
  });

  it("ar sesiju nederīgs id formāts 404", async () => {
    auth.hasSession = true;
    const res = await partnerPATCH(
      jsonReq("http://localhost/", { status: "disabled" }, "PATCH"),
      { params: Promise.resolve({ id: "partner-nav-formata" }) },
    );
    expect(res.status).toBe(404);
  });
});

describe("B2B demo tenanti", () => {
  it("POST tenants bez sesijas 401", async () => {
    const res = await tenantsPOST(jsonReq("http://localhost/api/admin/b2b-demo/tenants", { name: "X", ownerEmail: "a@b.lv" }));
    expect(res.status).toBe(401);
  });

  it("POST tenants ar sesiju 201", async () => {
    auth.hasSession = true;
    const res = await tenantsPOST(
      jsonReq("http://localhost/api/admin/b2b-demo/tenants", { name: "Demo tests", ownerEmail: "tests@piemers.lv" }),
    );
    expect(res.status).toBe(201);
  });

  it("DELETE tenant bez sesijas 401", async () => {
    const res = await tenantDELETE(new Request("http://localhost/", { method: "DELETE" }), tenantCtx);
    expect(res.status).toBe(401);
  });

  it("DELETE tenant ar sesiju nederīgs id 400", async () => {
    auth.hasSession = true;
    const res = await tenantDELETE(new Request("http://localhost/", { method: "DELETE" }), {
      params: Promise.resolve({ tenantId: "bad" }),
    });
    expect(res.status).toBe(400);
  });

  it("POST owners bez sesijas 401", async () => {
    const res = await tenantOwnersPOST(jsonReq("http://localhost/", { email: "o@piemers.lv" }), tenantCtx);
    expect(res.status).toBe(401);
  });

  it("POST owners ar sesiju 201", async () => {
    auth.hasSession = true;
    const res = await tenantOwnersPOST(jsonReq("http://localhost/", { email: "jauns@piemers.lv" }), tenantCtx);
    expect(res.status).toBe(201);
  });
});