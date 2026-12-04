/**
 * IRISS pavadzīmju pieprasījumu API integrācija (Vitest): admin + Aivars maršruti, CSDD pilnībā mock.
 * Tikai izdomātas numurzīmes (ZZ888-8 u.c.) un VIN WBA000…; bez tīkla, Stripe un īstas CSDD/OWS.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import {
  DEFAULT_WAYBILL_ROUTE_FROM,
  DEFAULT_WAYBILL_ROUTE_TO,
  toAivarsWaybillAction,
} from "@/lib/iriss-waybill-create";
import { classifyWaybillForAuto, hiddenFromAivars } from "@/lib/iriss-waybill-auto";
import { displayDealerPlate, emptyWaybillPlateStates, type WaybillPlateState } from "@/lib/iriss-waybill-plates";
import type { WaybillRequest, WaybillRequestsDoc } from "@/lib/iriss-waybill-requests";
import { isWaybillStopRequest } from "@/lib/iriss-waybill-stop";
import type { IrissSection } from "@/lib/staff-roles";
import { ALLOWED_SCRIPTS } from "@/scripts/iriss-ttr/waybill-worker-core.mjs";

/** Izdomātas numurzīmes allowlist testiem (repo publisks - nekādu īstu reģistru). */
const platesFix = vi.hoisted(() => ({
  standard: "ZZ888-8",
  alt: "ZZ777-7",
  manualOnly: "ZZ666-6",
  removed: "ZZ999-9",
  outside: "ZZ000-0",
}));

const mem = vi.hoisted(() => ({
  doc: null as WaybillRequestsDoc | null,
  sections: ["pavadzimes"] as IrissSection[],
  admin: true,
  plateBusy: false,
  busyNumber: "P00001",
  createPayloads: [] as unknown[],
  woken: [] as string[],
  pushes: [] as unknown[],
  afterFns: [] as Array<() => unknown>,
  replaceCalls: [] as unknown[],
  autoLive: false,
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/iriss-waybill-plates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/iriss-waybill-plates")>();
  const LIST = [platesFix.standard, platesFix.alt, platesFix.manualOnly] as const;
  type FixturePlate = (typeof LIST)[number];
  const compact = actual.compactDealerPlate;
  const display = (raw: string): FixturePlate | "" => {
    const c = compact(raw);
    return LIST.find((p) => compact(p) === c) ?? "";
  };
  const meta = {
    [platesFix.standard]: { owner: "Testsuite ĪRISS", bottomText: "Testsuite" },
    [platesFix.alt]: { owner: "Testsuite ĪRISS", bottomText: "Testsuite" },
    [platesFix.manualOnly]: { owner: "Testsuite Auto", bottomText: "Testsuite auto" },
  };
  return {
    ...actual,
    IRISS_DEALER_PLATES: LIST,
    IRISS_DEALER_PLATE_META: meta,
    displayDealerPlate: display,
    isAllowlistedWaybillPlate: (raw: string): raw is FixturePlate => Boolean(display(raw)),
    emptyWaybillPlateStates: () => LIST.map((plate) => ({ plate, busy: false })),
    loadingWaybillPlateStates: () => LIST.map((plate) => ({ plate, busy: false, loading: true })),
  };
});

vi.mock("@/lib/iriss-waybill-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/iriss-waybill-auto")>();
  const pf = platesFix;
  const AUTO_WAYBILL_PLATES = {
    [pf.standard]: { company: "iriss" as const, ctx: "ctx1" as const },
    [pf.alt]: { company: "iriss" as const, ctx: "ctx1" as const },
    [pf.manualOnly]: { company: "dzintarzeme" as const, ctx: "ctx2" as const },
  };
  return {
    ...actual,
    AUTO_WAYBILL_PLATES,
    classifyWaybillForAuto: (
      req: Parameters<typeof actual.classifyWaybillForAuto>[0],
      opts: Parameters<typeof actual.classifyWaybillForAuto>[1],
    ) => {
      const plate = displayDealerPlate(req.vehicle.plate);
      if (plate === pf.manualOnly) {
        return { standard: false, reason: "tikai ar roku" };
      }
      const base = actual.classifyWaybillForAuto(req, opts);
      if (!base.standard || !plate) return base;
      const meta = AUTO_WAYBILL_PLATES[plate as keyof typeof AUTO_WAYBILL_PLATES];
      if (!meta) return { standard: false, reason: "numurs nav sarakstā" };
      return {
        standard: true,
        plate,
        ...meta,
        flow: "flow" in base ? base.flow : "new",
        ...("replace" in base && base.replace ? { replace: base.replace } : {}),
      };
    },
  };
});

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => (mem.admin ? { ok: true } : null),
  adminActorLabel: () => "Nils tests",
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "token" }), set: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/staff-session-token", async (orig) => ({
  ...(await orig<typeof import("@/lib/staff-session-token")>()),
  verifyStaffSessionToken: async () => ({
    typ: "staff",
    sid: "ses_zz000001",
    uid: "usr_partner01",
    role: "logistics",
    sections: [],
    exp: Date.now() + 60_000,
  }),
}));
vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (opts: { parse: (raw: unknown) => unknown; empty: () => unknown }) => ({
    read: async () => opts.parse(mem.doc ?? opts.empty()),
    update: async (_key: string, fn: (doc: unknown) => Promise<{ value: unknown; next?: unknown }>) => {
      const decision = await fn(opts.parse(mem.doc ?? opts.empty()));
      if (decision.next !== undefined) mem.doc = JSON.parse(JSON.stringify(decision.next)) as WaybillRequestsDoc;
      return decision.value;
    },
  }),
}));
vi.mock("@/lib/staff-store", () => ({
  resolveLiveStaffSession: async () => ({
    user: {
      id: "usr_partner01",
      name: "Partneris tests",
      email: "partner@example.lv",
      role: "logistics",
      sections: mem.sections,
      status: "active",
    },
  }),
  touchStaffSession: async () => undefined,
  revokeStaffSession: async () => undefined,
  appendStaffAudit: async () => undefined,
}));

vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: vi.fn(async (msg: unknown, key: unknown) => {
    mem.pushes.push({ msg, key });
    return { sent: 1, removed: 0 };
  }),
}));

vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({
  readCsddPlatesDocSafe: async () => ({ version: 1 as const, updatedAt: "", plates: [] }),
  saveCsddPlatesReport: async () => ({ version: 1 as const, updatedAt: "", plates: [] }),
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  readIrissPavadzimesCached: async () => [],
}));
vi.mock("@/lib/iriss-waybill-vehicles", () => ({
  listWaybillVehicleChips: async () => [],
}));
vi.mock("@/lib/iriss-waybill-dismissed-store", () => ({
  readDismissedWaybillIds: async () => [],
}));
vi.mock("@/lib/iriss-ttr-control-store", () => ({
  noteWaybillPageSeen: async () => undefined,
  readTtrControlDoc: async () => null,
}));
vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksEffectiveCars: async () => [],
}));

vi.mock("@/lib/iriss-waybill-auto-server", () => {
  const classifyFor = (isBusy: (plate: string) => boolean, nowMs: number) => (request: WaybillRequest) =>
    classifyWaybillForAuto(request, {
      plateBusyNow: isBusy(request.vehicle.plate),
      plateInOtherRequest: false,
      nowMs,
      replaceEnabled: false,
    });
  return {
    loadWaybillPlateOccupancy: async () => ({
      plates: mem.plateBusy
        ? ([
            {
              plate: platesFix.standard,
              busy: true,
              current: {
                number: mem.busyNumber,
                brandModel: "Test auto",
                validUntil: new Date(Date.now() + 86_400_000).toISOString(),
              },
            },
            { plate: platesFix.alt, busy: false },
            { plate: platesFix.manualOnly, busy: false },
          ] as WaybillPlateState[])
        : emptyWaybillPlateStates(),
      withdrawnNos: new Set<string>(),
      csdd: null,
    }),
    busyWaybillPlatesNow: async () => (plate: string) =>
      mem.plateBusy && displayDealerPlate(plate) === platesFix.standard,
    autoWaybillLiveNow: async () => mem.autoLive,
    waybillAutoContext: async (_doc: WaybillRequestsDoc, isBusy?: (plate: string) => boolean, nowMs = Date.now()) => {
      const busy = isBusy ?? (() => mem.plateBusy);
      const classify = classifyFor(busy, nowMs);
      const mode = mem.autoLive ? ("live" as const) : ("test" as const);
      return {
        mode,
        isStandard: (request: WaybillRequest) => classify(request).standard,
        reasonFor: (request: WaybillRequest) => {
          const c = classify(request);
          return c.standard ? "" : c.reason;
        },
      };
    },
    loadWaybillPlateStates: async () => emptyWaybillPlateStates(),
  };
});

vi.mock("@/lib/iriss-aivars-wake", () => ({
  wakeAivars: async (id: string) => {
    mem.woken.push(id);
    return { ok: true, status: 200 };
  },
}));
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    mem.afterFns.push(fn);
  },
}));

vi.mock("@/lib/iriss-aivars-api-token", () => ({
  IRISS_AIVARS_API_TOKEN_ENV: "IRISS_AIVARS_API_TOKEN",
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (h: string | null) => h === "Bearer test-token-16chars",
}));

const { createWaybillRequest, readWaybillRequestsDoc, replaceBusyWaybillRequest } = await import(
  "@/lib/iriss-waybill-requests-store"
);

function seed(requests: WaybillRequest[], events: WaybillRequestsDoc["events"] = []) {
  mem.doc = { version: 1, updatedAt: new Date().toISOString(), requests, events };
}

function standardBody(over: Record<string, unknown> = {}) {
  return {
    plate: platesFix.standard,
    brandModel: "VW Passat tests",
    validHours: 48,
    ...over,
  };
}

async function flushAfter() {
  for (const fn of mem.afterFns.splice(0)) await fn();
}

async function adminPost(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/admin/iriss/waybill-requests/route");
  const res = await POST(
    new Request("https://www.provin.lv/api/admin/iriss/waybill-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  await flushAfter();
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

async function adminGet() {
  const { GET } = await import("@/app/api/admin/iriss/waybill-requests/route");
  const res = await GET(new Request("https://www.provin.lv/api/admin/iriss/waybill-requests"));
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

async function aivarsGet(query = "") {
  const { GET } = await import("@/app/api/iriss/aivars/waybill-requests/route");
  const res = await GET(
    new Request(`https://www.provin.lv/api/iriss/aivars/waybill-requests${query}`, {
      headers: { authorization: "Bearer test-token-16chars" },
    }),
  );
  await flushAfter();
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

function asAdmin() {
  mem.admin = true;
  mem.sections = ["pavadzimes", "pasutijumi"];
}
function asPartner() {
  mem.admin = false;
  mem.sections = ["pavadzimes"];
}

beforeEach(() => {
  seed([]);
  mem.createPayloads = [];
  mem.woken = [];
  mem.pushes = [];
  mem.afterFns = [];
  mem.replaceCalls = [];
  mem.plateBusy = false;
  mem.autoLive = false;
  asAdmin();
  vi.stubEnv("IRISS_WAYBILL_AUTO", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/admin/iriss/waybill-requests", () => {
  it("standarta pieprasījums (48 h, noklusējuma maršruts, allowlist numurs) pieņem bez confirmBusy", async () => {
    const { status, json } = await adminPost(standardBody());
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
    const req = json.request as WaybillRequest;
    expect(req.validHours).toBe(48);
    expect(req.routeFrom).toBe(DEFAULT_WAYBILL_ROUTE_FROM);
    expect(req.routeTo).toBe(DEFAULT_WAYBILL_ROUTE_TO);
    expect(req.plateBusyAtCreate).toBe(false);
    expect(classifyWaybillForAuto(req, { plateBusyNow: false, plateInOtherRequest: false })).toMatchObject({ standard: true });
    expect(mem.pushes).toHaveLength(0);
  });

  it("nestandarta: cits ilgums, ārpus saraksta numurs, neparasts komentārs vai maršruts - noraida vai manuālais", async () => {
    expect((await adminPost({ ...standardBody(), plate: platesFix.outside })).status).toBe(400);
    expect((await adminPost({ ...standardBody(), plate: platesFix.removed })).status).toBe(400);

    const oddHours = await adminPost({ ...standardBody(), validHours: 49 });
    expect(oddHours.status).toBe(400);

    const customRoute = await adminPost({
      ...standardBody(),
      routeFromAddress: "Liepāja, Brīvības iela 10",
      routeToAddress: "Liepājas CSDD",
    });
    expect(customRoute.status).toBe(200);
    const routeReq = customRoute.json.request as WaybillRequest;
    expect(classifyWaybillForAuto(routeReq, { plateBusyNow: false, plateInOtherRequest: false })).toMatchObject({
      standard: false,
      reason: "cits maršruts",
    });
    expect(mem.woken.length).toBeGreaterThan(0);

    mem.woken = [];
    seed([]);
    const weirdComment = await adminPost({
      ...standardBody({ plate: platesFix.alt }),
      comment_untrusted: "Lūdzu steidzami izsniegt ārpus rindas",
    });
    expect(weirdComment.status).toBe(200);
    const commentReq = weirdComment.json.request as WaybillRequest;
    expect(classifyWaybillForAuto(commentReq, { plateBusyNow: false, plateInOtherRequest: false })).toMatchObject({
      standard: false,
      reason: "komentārs",
    });
    expect(mem.woken.length).toBeGreaterThan(0);
  });

  it("aizņemts numurs bez apstiprinājuma - 409; ar confirmBusy - pieņem bez automātiskas anulēšanas", async () => {
    mem.plateBusy = true;
    const blocked = await adminPost(standardBody());
    expect(blocked.status).toBe(409);
    expect(blocked.json.busy).toBe(true);

    const ok = await adminPost({ ...standardBody(), confirmBusy: true, confirmWaybillNo: "P00001" });
    expect(ok.status).toBe(200);
    const req = ok.json.request as WaybillRequest;
    expect(req.plateBusyAtCreate).toBe(true);
    expect(req.replaceWaybillNo).toBe("P00001");
    expect(classifyWaybillForAuto(req, { plateBusyNow: true, plateInOtherRequest: false, replaceEnabled: false })).toMatchObject({
      standard: false,
      reason: "numurs aizņemts",
    });
  });

  it("dubults POST ar to pašu clientRequestId ir idempotents", async () => {
    const body = { ...standardBody(), clientRequestId: "wbk_route_idempotent01" };
    const a = await adminPost(body);
    const b = await adminPost(body);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect((a.json.request as WaybillRequest).id).toBe((b.json.request as WaybillRequest).id);
    const doc = await readWaybillRequestsDoc();
    expect(doc.requests.filter((r) => r.clientRequestId === "wbk_route_idempotent01")).toHaveLength(1);
  });

  it("jauna pieprasījuma izveide nesūta push (klienta paziņojums nav automātisks)", async () => {
    await adminPost(standardBody());
    expect(mem.pushes).toHaveLength(0);
  });
});

describe("GET /api/admin/iriss/waybill-requests (partnera redzamība)", () => {
  it("partneris redz tikai savus pieprasījumus; kolēģa pieprasījuma ID nav sarakstā", async () => {
    const own = await createWaybillRequest({
      createdBy: "usr_partner01",
      createdByName: "Partneris tests",
      payload: {
        vin: "WBA00000000000001",
        plate: platesFix.standard,
        brandModel: "VW Passat tests",
        orderId: "",
        routeFrom: DEFAULT_WAYBILL_ROUTE_FROM,
        routeTo: DEFAULT_WAYBILL_ROUTE_TO,
        validFrom: new Date().toISOString(),
        validUntil: new Date(Date.now() + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });
    const foreign = await createWaybillRequest({
      createdBy: "usr_other00002",
      createdByName: "Cits",
      payload: {
        vin: "",
        plate: platesFix.alt,
        brandModel: "BMW tests",
        orderId: "",
        routeFrom: DEFAULT_WAYBILL_ROUTE_FROM,
        routeTo: DEFAULT_WAYBILL_ROUTE_TO,
        validFrom: new Date().toISOString(),
        validUntil: new Date(Date.now() + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });
    seed([own, foreign]);

    asPartner();
    const { status, json } = await adminGet();
    expect(status).toBe(200);
    const requests = (json.requests as WaybillRequest[]) ?? [];
    const ids = requests.map((r) => r.id);
    expect(ids).toContain(own.id);
    expect(ids).not.toContain(foreign.id);
    expect(JSON.stringify(json)).not.toContain("usr_other00002");
  });
});

describe("GET /api/iriss/aivars/waybill-requests", () => {
  it("standarta darbs sākumā slēpts Aivaram (automātikai); nestandarta redzams uzreiz", async () => {
    mem.autoLive = true;
    const now = Date.now();
    const standard = await createWaybillRequest({
      createdBy: "usr_partner01",
      createdByName: "Partneris",
      payload: {
        vin: "",
        plate: platesFix.standard,
        brandModel: "VW Passat",
        orderId: "",
        routeFrom: DEFAULT_WAYBILL_ROUTE_FROM,
        routeTo: DEFAULT_WAYBILL_ROUTE_TO,
        validFrom: new Date(now).toISOString(),
        validUntil: new Date(now + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });
    const manual = await createWaybillRequest({
      createdBy: "usr_partner01",
      createdByName: "Partneris",
      payload: {
        vin: "",
        plate: platesFix.manualOnly,
        brandModel: "Audi tests",
        orderId: "",
        routeFrom: DEFAULT_WAYBILL_ROUTE_FROM,
        routeTo: DEFAULT_WAYBILL_ROUTE_TO,
        validFrom: new Date(now).toISOString(),
        validUntil: new Date(now + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });
    seed([standard, manual]);

    const res = await aivarsGet("");
    expect(res.status).toBe(200);
    const ids = (res.json.requests as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(manual.id);
    expect(ids).not.toContain(standard.id);

    const classification = classifyWaybillForAuto(standard, { plateBusyNow: false, plateInOtherRequest: false, nowMs: now });
    expect(hiddenFromAivars(classification, standard.createdAt, now, true)).toBe(true);
  });

  it("scope=auto atgriež tikai standarta create darbus; stop darbi bez auto", async () => {
    const queued = await createWaybillRequest({
      createdBy: "usr_partner01",
      createdByName: "Partneris",
      payload: {
        vin: "",
        plate: platesFix.standard,
        brandModel: "VW Passat",
        orderId: "",
        routeFrom: DEFAULT_WAYBILL_ROUTE_FROM,
        routeTo: DEFAULT_WAYBILL_ROUTE_TO,
        validFrom: new Date().toISOString(),
        validUntil: new Date(Date.now() + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });
    seed([queued]);

    const autoRes = await aivarsGet("?scope=auto");
    expect(autoRes.status).toBe(200);
    const autoIds = (autoRes.json.requests as Array<{ id: string; auto?: { standard: boolean } }>).map((r) => r.id);
    expect(autoIds).toContain(queued.id);
    expect((autoRes.json.stopRequests as unknown[]) ?? []).toEqual([]);
  });
});

describe("drošība: Anulēt un CSDD klienta paziņošana", () => {
  it("automātikas skriptu sarakstā nav annul.js; create API neizmanto «Anulēt»", () => {
    expect(ALLOWED_SCRIPTS).not.toContain("annul.js");
    const route = fs.readFileSync("app/api/admin/iriss/waybill-requests/route.ts", "utf8");
    expect(route).not.toMatch(/annul/i);
    expect(route).toMatch(/confirmBusy/);
  });

  it("«Pārrakstīt» maršruts modina Aivaru ar stop darbu, ne create anulēšanu", async () => {
    const errReq = await createWaybillRequest({
      createdBy: "usr_partner01",
      createdByName: "Partneris",
      payload: {
        vin: "",
        plate: platesFix.standard,
        brandModel: "VW Passat",
        orderId: "",
        routeFrom: DEFAULT_WAYBILL_ROUTE_FROM,
        routeTo: DEFAULT_WAYBILL_ROUTE_TO,
        validFrom: new Date().toISOString(),
        validUntil: new Date(Date.now() + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });
    seed([
      {
        ...errReq,
        status: "error",
        activeWaybillNo: "P00002",
        errorReason: "Numurs CSDD aizņemts",
      },
    ]);

    const result = await replaceBusyWaybillRequest({
      id: errReq.id,
      waybillNo: "P00002",
      actorId: "env-admin",
      actorName: "Nils tests",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stop.kind).toBe("stop");
    expect(isWaybillStopRequest(result.stop)).toBe(true);
    const action = toAivarsWaybillAction(result.stop);
    expect(action.action).toBe("stop_waybill");
    expect(JSON.stringify(action)).not.toMatch(/Anulēt|annul/i);
  });

  it("POST /api/iriss/pavadzimes/sync bez slepenā atslēgas - 401", async () => {
    vi.stubEnv("PAVADZIMES_SYNC_SECRET", "test-sync-secret-16chars");
    const { POST } = await import("@/app/api/iriss/pavadzimes/sync/route");
    expect((await POST(new Request("https://x/sync", { method: "POST" }))).status).toBe(401);
  });
});