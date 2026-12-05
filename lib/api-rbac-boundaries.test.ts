/**
 * Admin, IRISS un B2B partneru API RBAC robežas (tikai testi).
 * Statiskais slānis: katram maršrutam ir vismaz viena auth pārbaude.
 * Uzvedība: 403 bez lomas, Pavadzīmes šaurums, dīlera IDOR, demo izolācija.
 *
 * Papildu admin middleware matrica: lib/admin-access-matrix.test.ts
 * Admin route aizsargu regex: lib/admin-api-auth-guard.test.ts
 * IRISS route-handler aizsargi: lib/iriss-lomu-simulacija.test.ts
 */
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAdminApiSessionExemptPath } from "@/lib/admin-api-gate";
import {
  decideAdminApiAccess,
  sectionForAdminApiPath,
  type IrissSection,
} from "@/lib/staff-roles";

const ROOT = path.resolve(__dirname, "..");
const API = path.join(ROOT, "app/api");

function walkRoutes(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkRoutes(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

function apiPathname(file: string): string {
  const rel = path.relative(API, file).replace(/\\/g, "/").replace(/\/route\.ts$/, "");
  return `/api/${rel}`.replace(/\/\[[^\]]+\]/g, "/x");
}

function readRouteSources(file: string, seen = new Set<string>()): string {
  if (seen.has(file)) return "";
  seen.add(file);
  let src = fs.readFileSync(file, "utf8");
  const reExport = src.match(/export\s*\{\s*GET\s*\}\s*from\s*["'](.+?)["']/);
  if (reExport) {
    const parent = path.resolve(path.dirname(file), reExport[1]!);
    const candidates = [parent, `${parent}.ts`, path.join(parent, "route.ts")];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        src += `\n${readRouteSources(c, seen)}`;
        break;
      }
    }
  }
  return src;
}

const ADMIN_HANDLER_GUARD =
  /getAdminSession\(|getAdminOrStaffActor\(|requireLogisticsApi\(|requireIrissLogisticsApi\(|requireIrissSectionApi\(|requireAdminOnlyApi\(|requireB2bDemoPlatformAdmin\(|requireAutoparksV2Api\(/;

const PARTNER_GUARD = /resolveActiveB2bPartner/;
const PARTNER_PUBLIC = new Set([
  "/api/partner/login",
  "/api/partner/register",
  "/api/partner/password/forgot",
  "/api/partner/password/reset",
  "/api/partner/verify",
  "/api/partner/verify/resend",
  "/api/partner/lead",
  "/api/partner/session",
]);

const IRISS_STANDALONE_GUARD =
  /verifyIrissAivarsApiToken|verifyCsddRegistrsToken|verifyIrissLogisticsUploadToken|verifyPavadzimesSyncSecret|hashIrissPdToken|readIrissPdByToken|hashIrissOfferLinkToken|openUsableIrissOfferLink|checkRateLimit|irissOfferLinkRequestIsSameOrigin/;

const B2B_DEMO_GUARD = /requireB2bDemoActor|loginB2bDemoUser|bootstrapFirstB2bDemoTenant|clearB2bDemoSessionCookie/;
const B2B_DEMO_PUBLIC = new Set(["/api/b2b-demo/login", "/api/b2b-demo/bootstrap", "/api/b2b-demo/logout"]);

/** Atzīmētas kritiskās API daļas -> sagaidāmā loma vai auth veids (dokumentācijai testos). */
const ROUTE_ROLE_TABLE: ReadonlyArray<{
  path: string;
  role: string;
  section?: IrissSection;
}> = [
  { path: "/api/admin/iriss-scan", role: "staff: radars", section: "radars" },
  { path: "/api/admin/iriss-pavadzimes", role: "staff: pavadzimes (vai admin)", section: "pavadzimes" },
  { path: "/api/admin/iriss/waybill-requests", role: "staff: pavadzimes", section: "pavadzimes" },
  { path: "/api/admin/iriss/logistika/trips", role: "staff: logistika | grāmatvede | serviss" },
  { path: "/api/admin/iriss-piedavajumi", role: "staff: pasutijumi", section: "pasutijumi" },
  { path: "/api/admin/vin-history", role: "tikai admin (requireAdminOnlyApi)" },
  { path: "/api/partner/orders", role: "B2B sesija (resolveActiveB2bPartner)" },
  { path: "/api/partner/wallet/purchase", role: "B2B sesija" },
  { path: "/api/iriss/aivars/waybill-requests", role: "Bearer Aivars token" },
  { path: "/api/iriss/csdd-registrs", role: "Bearer CSDD registrs token" },
  { path: "/api/iriss/pavadzimes/sync", role: "x-sync-secret" },
  { path: "/api/b2b-demo/orders", role: "demo sesija (requireB2bDemoActor)" },
  { path: "/api/admin/b2b-demo/tenants", role: "platform admin (requireB2bDemoPlatformAdmin)" },
];

function collectUnguardedRoutes(
  files: string[],
  guardRe: RegExp,
  opts: { exempt?: (pathname: string) => boolean } = {},
): string[] {
  const bad: string[] = [];
  for (const file of files) {
    const pathname = apiPathname(file);
    if (opts.exempt?.(pathname)) continue;
    const src = readRouteSources(file);
    if (!guardRe.test(src)) bad.push(path.relative(ROOT, file));
  }
  return bad;
}

describe("RBAC: maršruts -> loma (kartes pārbaude)", () => {
  it("IRISS admin API prefiksi sakrīt ar staff-roles karti", () => {
    for (const row of ROUTE_ROLE_TABLE) {
      if (!row.path.startsWith("/api/admin/iriss") && !row.path.startsWith("/api/admin/iriss-")) continue;
      if (!row.section) continue;
      expect(sectionForAdminApiPath(row.path), row.path).toBe(row.section);
    }
  });

  it.each(
    ROUTE_ROLE_TABLE.filter((r) => r.section).map((r) => [r.path, r.section!] as const),
  )("%s atļauts darbiniekam ar %s middleware līmenī", (pathname, section) => {
    expect(decideAdminApiAccess(pathname, { kind: "staff", sections: [section, "atskaite"] })).toBe("allow");
    const other = (["logistika", "pavadzimes", "pasutijumi", "radars"] as IrissSection[]).find((s) => s !== section);
    if (other) {
      expect(decideAdminApiAccess(pathname, { kind: "staff", sections: [other] })).toBe("forbidden");
    }
  });
});

describe("RBAC: statiskais auth slānis (maršruti bez aizsarga)", () => {
  const adminFiles = walkRoutes(path.join(API, "admin"));
  const partnerFiles = walkRoutes(path.join(API, "partner"));
  const irissFiles = [
    ...walkRoutes(path.join(API, "iriss")),
    ...fs
      .readdirSync(API)
      .filter((n) => n.startsWith("iriss"))
      .flatMap((n) => walkRoutes(path.join(API, n))),
  ];
  const demoFiles = walkRoutes(path.join(API, "b2b-demo"));

  it("admin API: katrs route.ts satur session/section guard (izņēmumi gate)", () => {
    const unguarded: string[] = [];
    for (const file of adminFiles) {
      const pathname = apiPathname(file);
      if (isAdminApiSessionExemptPath(pathname) || pathname.includes("/accept-invite")) continue;
      if (pathname.includes("/login") || pathname.includes("/logout")) continue;
      const src = readRouteSources(file);
      if (!ADMIN_HANDLER_GUARD.test(src)) unguarded.push(path.relative(ROOT, file));
    }
    if (unguarded.length > 0) {
      for (const rel of unguarded) {
        it.todo(`P1: ${rel} nav ADMIN_HANDLER_GUARD (session vai section API)`);
      }
    }
    expect(unguarded).toEqual([]);
  });

  it("partner API: sesija vai publisks allowlist", () => {
    const bad = collectUnguardedRoutes(partnerFiles, PARTNER_GUARD, {
      exempt: (p) => PARTNER_PUBLIC.has(p),
    });
    if (bad.length > 0) {
      for (const rel of bad) it.todo(`P1: ${rel} nav partnera sesijas vai allowlist`);
    }
    expect(bad).toEqual([]);
  });

  it("app/api/iriss* API: servisa tokens vai klienta saites + rate limit", () => {
    const bad = collectUnguardedRoutes(irissFiles, IRISS_STANDALONE_GUARD);
    if (bad.length > 0) {
      for (const rel of bad) it.todo(`P1: ${rel} nav IRISS ārējā/klienta auth`);
    }
    expect(bad).toEqual([]);
  });

  it("b2b-demo API: requireB2bDemoActor vai login/bootstrap/logout", () => {
    const bad = collectUnguardedRoutes(demoFiles, B2B_DEMO_GUARD, {
      exempt: (p) => B2B_DEMO_PUBLIC.has(p),
    });
    if (bad.length > 0) {
      for (const rel of bad) it.todo(`P2: ${rel} nav demo sesijas vai publiska ceļa`);
    }
    expect(bad).toEqual([]);
  });

  it("demo API maršruti neimportē maksas vai ārējos produkcijas servisus", () => {
    const forbidden = [
      /@\/lib\/stripe/,
      /from ["']stripe["']/,
      /enqueueCsdd/,
      /csdd-paid-auto/,
      /oneauto/i,
      /carvertical/i,
      /autodna/i,
    ];
    for (const file of demoFiles) {
      const src = fs.readFileSync(file, "utf8");
      for (const re of forbidden) {
        expect(src, path.relative(ROOT, file)).not.toMatch(re);
      }
    }
  });
});

const staffMocks = vi.hoisted(() => ({
  admin: false,
  staffLive: true,
  sections: ["pavadzimes"] as IrissSection[],
  scanCreates: 0,
}));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => (staffMocks.admin ? true : false),
  adminActorLabel: () => "Admin test",
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "tok" }), set: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/staff-session-token", async (orig) => ({
  ...(await orig<typeof import("@/lib/staff-session-token")>()),
  verifyStaffSessionToken: async () => ({
    typ: "staff",
    sid: "ses_test0001",
    uid: "usr_test0001",
    role: "logistics",
    sections: [],
    exp: Date.now() + 60_000,
  }),
}));
vi.mock("@/lib/staff-store", () => ({
  resolveLiveStaffSession: async () =>
    staffMocks.staffLive
      ? {
          user: {
            id: "usr_test0001",
            name: "Test Darbinieks",
            email: "d@example.lv",
            role: "logistics",
            sections: staffMocks.sections,
            status: "active",
          },
        }
      : null,
  touchStaffSession: async () => undefined,
  revokeStaffSession: async () => undefined,
}));
vi.mock("@/lib/iriss-scan-store", () => ({
  isIrissScanStoreEnabled: () => true,
  listIrissScan: async () => [],
  createIrissScan: async () => {
    staffMocks.scanCreates += 1;
    return { id: "scan_1" };
  },
  isSafeIrissScanId: () => true,
}));

describe("RBAC: uzvedība bez vajadzīgās lomas (403, bez blakusiedarbības)", () => {
  beforeEach(() => {
    staffMocks.admin = false;
    staffMocks.staffLive = true;
    staffMocks.sections = ["pavadzimes"];
    staffMocks.scanCreates = 0;
  });
  afterEach(() => vi.clearAllMocks());

  it("darbinieks tikai ar Pavadzīmēm nevar IRISS Radaru API", async () => {
    const { POST } = await import("@/app/api/admin/iriss-scan/route");
    const res = await POST(
      new Request("https://www.provin.lv/api/admin/iriss-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin: "ZZ999ZZ999ZZZZZZZ" }),
      }),
    );
    expect(res.status).toBe(403);
    expect(staffMocks.scanCreates).toBe(0);
  });

  it("bez admin/staff sesijas Radaru GET ir 401", async () => {
    staffMocks.staffLive = false;
    const { GET } = await import("@/app/api/admin/iriss-scan/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });
});

const partnerState = vi.hoisted(() => ({
  partnerId: "ptr_dealer_a0000001",
  email: "dealer-a@example.lv",
  pdfReads: 0,
  walletTouch: 0,
}));

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: async () => ({
    id: partnerState.partnerId,
    email: partnerState.email,
    phone: "+37120000001",
    contactName: "Dealer A",
    companyName: "Dīleris A",
    status: "active",
    walletPrices: { business: null, dealer_raw: null, dealer_pro: null },
    walletHiddenProducts: [],
  }),
}));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async (id: string) =>
    id === "cs_own_0001"
      ? {
          paymentStatus: "paid",
          partnerId: partnerState.partnerId,
          customerEmail: partnerState.email,
          customerDetailsEmail: partnerState.email,
        }
      : id === "cs_other_0002"
        ? {
            paymentStatus: "paid",
            partnerId: "ptr_dealer_b0000002",
            customerEmail: "dealer-b@example.lv",
            customerDetailsEmail: "dealer-b@example.lv",
          }
        : null,
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async (id: string) =>
    id === "cs_own_0001"
      ? { clientReportReadyAt: "2026-01-01T00:00:00.000Z", clientReportFilename: "ZZ999-9.pdf", orderEdits: { customerEmail: partnerState.email } }
      : id === "cs_other_0002"
        ? { clientReportReadyAt: "2026-01-01T00:00:00.000Z", orderEdits: { customerEmail: "dealer-b@example.lv" } }
        : null,
  isSafeOrderDraftSessionId: (id: string) => /^cs_/.test(id),
}));
vi.mock("@/lib/partner-client-report-storage", () => ({
  readClientReportPdf: async () => {
    partnerState.pdfReads += 1;
    return new Uint8Array([37, 80, 68, 70]);
  },
}));
vi.mock("@/lib/b2b-partner-archive-rows", async (orig) => ({
  ...(await orig<typeof import("@/lib/b2b-partner-archive-rows")>()),
}));
vi.mock("@/lib/b2b-wallet-store", () => ({
  updateB2bWallet: async () => {
    partnerState.walletTouch += 1;
    return { ok: false, balanceCents: 0 };
  },
}));
vi.mock("@/lib/rate-limit-memory", () => ({ checkRateLimit: () => ({ ok: true }) }));

describe("RBAC: B2B dīleris IDOR (cita dīlera id)", () => {
  beforeEach(() => {
    partnerState.pdfReads = 0;
    partnerState.walletTouch = 0;
  });

  it("atskaites lejupielāde svešam sessionId atgriež 404 un nelasa PDF", async () => {
    const { GET } = await import("@/app/api/partner/report/[sessionId]/route");
    const res = await GET(new Request("https://www.provin.lv/x"), { params: Promise.resolve({ sessionId: "cs_other_0002" }) });
    expect(res.status).toBe(404);
    expect(partnerState.pdfReads).toBe(0);
  });

  it("savs sessionId atļauts (200)", async () => {
    const { GET } = await import("@/app/api/partner/report/[sessionId]/route");
    const res = await GET(new Request("https://www.provin.lv/x"), { params: Promise.resolve({ sessionId: "cs_own_0001" }) });
    expect(res.status).toBe(200);
    expect(partnerState.pdfReads).toBe(1);
  });

  it("bez partnera sesijas wallet purchase ir 401 un neaiztiek maku", async () => {
    vi.spyOn(await import("@/lib/b2b-partner-auth"), "resolveActiveB2bPartner").mockResolvedValueOnce(null);
    const { POST } = await import("@/app/api/partner/wallet/purchase/route");
    const res = await POST(
      new Request("https://www.provin.lv/api/partner/wallet/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "key_zz999" },
        body: JSON.stringify({ product: "dealer_pro", vin: "ZZ999ZZ999ZZZZZZZ", reportLang: "lv" }),
      }),
    );
    expect(res.status).toBe(401);
    expect(partnerState.walletTouch).toBe(0);
    vi.restoreAllMocks();
  });
});

const demoState = vi.hoisted(() => ({
  actor: null as null | { session: { tenantId: string; role: string }; tenant: { tenantId: string }; user: { name: string; email: string } },
  foreignReads: 0,
}));

vi.mock("@/lib/b2b-demo-api", async (orig) => {
  const actual = await orig<typeof import("@/lib/b2b-demo-api")>();
  return {
    ...actual,
    requireB2bDemoActor: async () => {
      if (!demoState.actor) {
        return { ok: false as const, response: NextResponse.json({ error: "Nepieciešama pieteikšanās." }, { status: 401 }) };
      }
      return { ok: true as const, actor: demoState.actor };
    },
  };
});
vi.mock("@/lib/b2b-demo-store", () => ({
  getB2bDemoTenantOrder: async (tenantId: string, id: string) => {
    demoState.foreignReads += 1;
    if (tenantId !== "tnt_demotena01") return null;
    return id === "ord_demoown01" ? { orderId: id, tenantId, status: "active" } : null;
  },
  listB2bDemoTenantOrderPage: async () => ({ rows: [], page: 1, total: 0 }),
  addB2bDemoTenantOrder: async () => {
    throw new Error("nedrīkst izsaukt ārējo store");
  },
}));

describe("RBAC: demo lietotājs", () => {
  beforeEach(() => {
    demoState.actor = null;
    demoState.foreignReads = 0;
  });

  it("bez sesijas nevar lasīt demo pasūtījumus (401)", async () => {
    const { GET: getOne } = await import("@/app/api/b2b-demo/orders/[id]/route");
    const res = await getOne(new Request("https://demo.provin.lv/x"), { params: Promise.resolve({ id: "ord_demoown01" }) });
    expect(res.status).toBe(401);
    expect(demoState.foreignReads).toBe(0);
  });

  it("lasītājs (viewer) nevar veidot pasūtījumu (403)", async () => {
    demoState.actor = {
      session: { tenantId: "tnt_demotena01", role: "viewer" },
      tenant: { tenantId: "tnt_demotena01" },
      user: { name: "Skatītājs", email: "viewer@example.lv" },
    };
    const { POST } = await import("@/app/api/b2b-demo/orders/route");
    const res = await POST(
      new Request("https://demo.provin.lv/api/b2b-demo/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin: "ZZ999ZZ999ZZZZZZZ" }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("cita tenant pasūtījuma id atgriež 404 (IDOR)", async () => {
    demoState.actor = {
      session: { tenantId: "tnt_demotena01", role: "owner" },
      tenant: { tenantId: "tnt_demotena01" },
      user: { name: "Īpašnieks", email: "owner@example.lv" },
    };
    const { GET } = await import("@/app/api/b2b-demo/orders/[id]/route");
    const res = await GET(new Request("https://demo.provin.lv/x"), { params: Promise.resolve({ id: "ord_demofor01" }) });
    expect(res.status).toBe(404);
    expect(demoState.foreignReads).toBeGreaterThan(0);
  });
});

vi.mock("@/lib/iriss-aivars-api-token", async (orig) => ({
  ...(await orig<typeof import("@/lib/iriss-aivars-api-token")>()),
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: () => false,
}));

describe("RBAC: IRISS ārējie aģenti (tikai token)", () => {
  it("Aivars waybill API bez Bearer ir 401", async () => {
    const { GET } = await import("@/app/api/iriss/aivars/waybill-requests/route");
    const res = await GET(new Request("https://www.provin.lv/api/iriss/aivars/waybill-requests"));
    expect(res.status).toBe(401);
  });

  it("pavadzīmju sync bez secret ir 401", async () => {
    const { POST } = await import("@/app/api/iriss/pavadzimes/sync/route");
    const res = await POST(new Request("https://www.provin.lv/api/iriss/pavadzimes/sync", { method: "POST" }));
    expect(res.status).toBe(401);
  });
});