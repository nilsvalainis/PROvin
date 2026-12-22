/**
 * IRISS sadaļu piekļuves matrica route līmenī (Vitest, visi datu avoti mock).
 * Middleware: `lib/admin-access-matrix.test.ts`. Statiskie aizsargi: `lib/iriss-lomu-simulacija.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("next/server", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/server")>();
  return { ...mod, after: () => undefined };
});
import { emptyCarV2 } from "@/lib/iriss-autoparks-v2";
import { normalizeAutoparksCar } from "@/lib/iriss-autoparks";
import {
  autoparksV2CanCategory,
  autoparksV2PermsFor,
  type AutoparksV2Category,
} from "@/lib/iriss-autoparks-v2-perms";
import { autoparksV2StaffEnabled } from "@/lib/iriss-autoparks-v2-flag";
import { isWaybillOnlyStaff, staffHasSection, type IrissSection } from "@/lib/staff-roles";
import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { emptyWaybillRequestsDoc } from "@/lib/iriss-waybill-requests";
import { IRISS_LOGISTICS_ACCESS_SCOPE } from "@/lib/iriss-logistics-types";

const state = vi.hoisted(() => ({
  actor: null as AdminOrStaffActor | null,
}));

vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () => state.actor,
  requireIrissSectionApi: async (section: IrissSection) => {
    const actor = state.actor;
    if (actor?.kind === "admin") return { ok: true as const, actor };
    if (actor?.kind === "staff" && staffHasSection(actor.user, section)) return { ok: true as const, actor };
    if (!actor) return { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    return { ok: false as const, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  },
  requireAdminOnlyApi: async () => {
    const actor = state.actor;
    if (actor?.kind === "admin") return { ok: true as const, actor };
    if (!actor) return { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    return { ok: false as const, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  },
  requireLogisticsApi: async () => {
    const actor = state.actor;
    const ok =
      actor &&
      (actor.kind === "admin" ||
        (actor.kind === "staff" && actor.user.sections.some((s) => s === "logistika" || s === "gramatvede" || s === "serviss")));
    if (ok) return { ok: true as const, actor };
    if (!actor) return { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    return { ok: false as const, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  },
  isWaybillOnlyActor: (actor: AdminOrStaffActor) => actor.kind === "staff" && isWaybillOnlyStaff(actor.user.sections),
  waybillOnlyForbidden: () => NextResponse.json({ error: "forbidden" }, { status: 403 }),
  waybillPdfViewer: (actor: AdminOrStaffActor) => ({
    actorId: actor.kind === "admin" ? "env-admin" : actor.user.id,
    waybillOnly: actor.kind === "staff" && isWaybillOnlyStaff(actor.user.sections),
  }),
}));

vi.mock("@/lib/iriss-logistics-access", () => ({
  requireIrissLogisticsApi: async () => {
    const { requireLogisticsApi } = await import("@/lib/staff-auth");
    const gate = await requireLogisticsApi();
    if (!gate.ok) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: gate.response.status === 403 ? "forbidden" : "unauthorized", scope: IRISS_LOGISTICS_ACCESS_SCOPE },
          { status: gate.response.status, headers: { "x-provin-access-scope": IRISS_LOGISTICS_ACCESS_SCOPE } },
        ),
      };
    }
    return { ok: true as const, actor: gate.actor };
  },
  irissLogisticsScopeHeader: () => ({ "x-provin-access-scope": IRISS_LOGISTICS_ACCESS_SCOPE }),
  logisticsCabinetAccessQuery: () => ({ userId: "u", roles: [], carId: "" }),
  logisticsCabinetActorId: () => "u",
  logisticsCabinetWriteForbidden: () => null,
}));

vi.mock("@/lib/iriss-autoparks-v2-access", () => {
  const NO_STORE = { "Cache-Control": "private, no-store" };
  return {
    autoparksV2Json: (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE }),
    requireAutoparksV2Api: async (category: AutoparksV2Category | "vesture") => {
      const actor = state.actor;
      if (!actor) return { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE }) };
      const perms = autoparksV2PermsFor(
        actor.kind === "admin" ? { kind: "admin" } : { kind: "staff", sections: actor.user.sections },
        autoparksV2StaffEnabled(),
      );
      const allowed = category === "vesture" ? perms.vesture : autoparksV2CanCategory(perms, category);
      if (!allowed) return { ok: false as const, response: NextResponse.json({ error: "forbidden" }, { status: 403, headers: NO_STORE }) };
      return {
        ok: true as const,
        actor,
        perms,
        actorId: actor.kind === "admin" ? "env-admin" : actor.user.id,
        actorName: actor.kind === "admin" ? actor.name : actor.user.name,
      };
    },
  };
});

vi.mock("@/lib/iriss-ttr-control", () => ({ ttrVpnStatus: () => ({ up: false }) }));
vi.mock("@/lib/iriss-ttr-control-store", () => ({
  readTtrControlDoc: async () => ({ vpn: { desired: "up" } }),
  requestTtrVpnStopStored: async () => ({ vpn: { desired: "down" } }),
  noteWaybillPageSeen: async () => undefined,
}));
vi.mock("@/lib/iriss-piedavajumi-store", () => ({
  isIrissPdStoreEnabled: () => false,
  listIrissPdRows: async () => [],
  refreshIrissPdExpiries: async () => 0,
}));
vi.mock("@/lib/iriss-pavadzimes-list", () => ({
  loadIrissPavadzimesActiveCardData: async () => ({ rows: [], pendingParse: 0, dropboxConfigured: false }),
  loadIrissPavadzimesPageData: async () => ({ rows: [], pendingParse: 0, dropboxConfigured: false }),
  canSeeWaybillOrders: () => false,
}));
vi.mock("@/lib/iriss-scan-store", () => ({
  isIrissScanStoreEnabled: () => false,
  listIrissScan: async () => [],
}));
vi.mock("@/lib/iriss-logistics-store", () => ({
  getIrissLogisticsStorageState: () => ({ enabled: false, reason: "test_mock" }),
  listLogisticsOrders: async () => [],
  listLogisticsPoints: async () => [],
  listPreviousLogisticsPoints: async () => [],
}));
vi.mock("@/lib/iriss-logistics-cabinet-store", () => ({ listCabinetAccessRules: async () => [] }));
vi.mock("@/lib/iriss-pasutijumi-store", () => ({
  isIrissPasutijumiStoreEnabled: () => false,
  readIrissListingMarks: async () => ({}),
}));
vi.mock("@/lib/vin-scan/history-store", () => ({
  readVinScanHistory: async () => [],
  isVinScanHistoryStoreEnabled: () => false,
  vinScanHistoryUserKey: () => "usr_test",
}));
vi.mock("@/lib/iriss-autoparks-store", () => ({
  readAutoparksState: async () => ({ cars: [] }),
  ensureAutoparksCarFromOrder: async () => null,
  linkAutoparksCarToOrder: async () => null,
}));
vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksV2State: async () => ({ cars: {}, history: [] }),
  readAutoparksV2Car: async (id: string) =>
    id === "ap-1"
      ? { car: normalizeAutoparksCar({ id: "ap-1", make: "Volvo", model: "V60", year: "2018", status: "for_sale" })!, v2: emptyCarV2() }
      : null,
  listAutoparksV2History: async () => [],
  readAutoparksEffectiveCars: async () => [],
}));
vi.mock("@/lib/iriss-autoparks-transit", () => ({
  carIdsWithActiveLogistics: () => undefined,
  findActiveOrderForVin: () => null,
  planAutoparksLinks: () => ({ links: [], creates: [] }),
}));
vi.mock("@/lib/iriss-autoparks-v2-serviss-store", () => ({
  getAutoparksV2Serviss: async () => ({ notes: "" }),
}));
vi.mock("@/lib/iriss-autoparks-access", () => ({
  autoparksActor: () => ({ id: "env-admin", name: "Admin" }),
}));
vi.mock("@/lib/iriss-waybill-requests-store", () => ({
  readWaybillRequestsDoc: async () => emptyWaybillRequestsDoc(),
  createWaybillRequest: async () => ({ ok: false, reason: "mock" }),
}));
vi.mock("@/lib/iriss-waybill-dismissed-store", () => ({ readDismissedWaybillIds: async () => [] }));
vi.mock("@/lib/iriss-waybill-auto-server", () => ({
  loadWaybillPlateOccupancy: async () => ({ plates: [], withdrawnNos: new Set(), csdd: null }),
  waybillAutoContext: async () => ({ mode: "off", pending: [] }),
}));
vi.mock("@/lib/iriss-waybill-vehicles", () => ({ listWaybillVehicleChips: async () => [] }));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({ readCsddPlatesDocSafe: async () => null }));
vi.mock("@/lib/iriss-aivars-wake", () => ({ wakeAivars: async () => undefined }));
vi.mock("@/lib/admin-change-history-store", () => ({ listAdminChangeHistory: async () => [] }));
vi.mock("@/lib/iriss-aivars-api-token", () => ({
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (auth: string | null) => auth === "Bearer test-aivars-token",
  IRISS_AIVARS_API_TOKEN_ENV: "IRISS_AIVARS_API_TOKEN",
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ readIrissPavadzimesCached: async () => [] }));
vi.mock("@/lib/iriss-waybill-worker-poll", () => ({ waybillWorkerPollMs: () => 5000 }));

import { GET as vpnGET } from "@/app/api/admin/iriss/vpn/route";
import { GET as waybillRequestsGET } from "@/app/api/admin/iriss/waybill-requests/route";
import { GET as piedavajumiGET } from "@/app/api/admin/iriss-piedavajumi/route";
import { GET as pavadzimesGET } from "@/app/api/admin/iriss-pavadzimes/route";
import { GET as scanGET } from "@/app/api/admin/iriss-scan/route";
import { GET as logisticsGET } from "@/app/api/admin/iriss-logistics/route";
import { GET as marksGET } from "@/app/api/admin/iriss-listings/marks/route";
import { GET as vinHistoryGET } from "@/app/api/admin/vin-scan/history/route";
import { GET as sasaisteGET } from "@/app/api/admin/iriss-logistics/autoparks/sasaiste/route";
import { GET as apPamatdatiGET } from "@/app/api/admin/iriss-autoparks-v2/pamatdati/route";
import { GET as apServissGET } from "@/app/api/admin/iriss-autoparks-v2/serviss/[id]/route";
import { GET as apVestureGET } from "@/app/api/admin/iriss-autoparks-v2/vesture/[id]/route";
import { GET as changeHistoryGET } from "@/app/api/admin/change-history/route";
import { GET as aivarsQueueGET } from "@/app/api/iriss/aivars/waybill-requests/route";

const LOGISTICS_SECTIONS: IrissSection[] = ["logistika", "gramatvede", "serviss"];

function staffActor(sections: IrissSection[], id = "usr_matrix01"): AdminOrStaffActor {
  return {
    kind: "staff",
    sessionId: "ses_matrix01",
    user: {
      id,
      name: "Matrica",
      email: "matrica@example.lv",
      role: "logistics",
      sections,
      status: "active",
    },
  } as AdminOrStaffActor;
}

type ProbeAccess =
  | { kind: "adminOnly" }
  | { kind: "logistics" }
  | { kind: "section"; section: IrissSection; waybillOnlyDeny?: boolean }
  | { kind: "ap_v2"; section: IrissSection; category: AutoparksV2Category | "vesture" };

type MatrixRole = { label: string; actor: AdminOrStaffActor | null };

const MATRIX_ROLES: MatrixRole[] = [
  { label: "bez sesijas", actor: null },
  { label: "administrators", actor: { kind: "admin", name: "Administrators" } },
  { label: "tikai Pavadzīmes (partneris)", actor: staffActor(["pavadzimes"], "usr_partner") },
  { label: "tikai Pasūtījumi", actor: staffActor(["pasutijumi"]) },
  { label: "tikai Loģistika", actor: staffActor(["logistika"]) },
  { label: "tikai Grāmatvede", actor: staffActor(["gramatvede"]) },
  { label: "tikai Serviss", actor: staffActor(["serviss"]) },
  { label: "tikai Radars", actor: staffActor(["radars"]) },
  { label: "tikai Sludinājumi", actor: staffActor(["sludinajumi"]) },
  { label: "tikai VIN", actor: staffActor(["vin"]) },
  { label: "tikai ap_pamatdati", actor: staffActor(["ap_pamatdati"]) },
  { label: "tikai ap_serviss", actor: staffActor(["ap_serviss"]) },
  { label: "Loģistika + Pavadzīmes", actor: staffActor(["logistika", "pavadzimes"]) },
];

function authShouldPass(actor: AdminOrStaffActor | null, access: ProbeAccess): boolean {
  if (!actor) return false;
  if (actor.kind === "admin") return true;
  const sections = actor.user.sections;
  if (isWaybillOnlyStaff(sections) && access.kind === "section" && access.waybillOnlyDeny) return false;
  if (access.kind === "adminOnly") return false;
  if (access.kind === "logistics") return sections.some((s) => LOGISTICS_SECTIONS.includes(s));
  if (access.kind === "section") return sections.includes(access.section);
  if (access.kind === "ap_v2") {
    if (access.category === "vesture") return false;
    if (!autoparksV2StaffEnabled()) return false;
    const perms = autoparksV2PermsFor({ kind: "staff", sections }, true);
    return autoparksV2CanCategory(perms, access.category as AutoparksV2Category);
  }
  return false;
}

const apServissCtx = { params: Promise.resolve({ id: "ap-1" }) };
const apVestureCtx = { params: Promise.resolve({ id: "ap-1" }) };

const PROBES: Array<{ id: string; access: ProbeAccess; call: () => Promise<Response> }> = [
  { id: "admin VPN", access: { kind: "adminOnly" }, call: () => vpnGET() },
  { id: "Loģistikas saraksts", access: { kind: "logistics" }, call: () => logisticsGET(new Request("https://www.provin.lv/api/admin/iriss-logistics")) },
  { id: "Pasūtījumi / piedāvājumi", access: { kind: "section", section: "pasutijumi" }, call: () => piedavajumiGET() },
  { id: "Pavadzīmes aktīvās", access: { kind: "section", section: "pavadzimes" }, call: () => pavadzimesGET(new Request("https://www.provin.lv/api/admin/iriss-pavadzimes?active=1")) },
  {
    id: "Pavadzīmes pilnais saraksts (partnerim aizliegts)",
    access: { kind: "section", section: "pavadzimes", waybillOnlyDeny: true },
    call: () => pavadzimesGET(new Request("https://www.provin.lv/api/admin/iriss-pavadzimes")),
  },
  { id: "Pavadzīmju pieprasījumi", access: { kind: "section", section: "pavadzimes" }, call: () => waybillRequestsGET(new Request("https://www.provin.lv/api/admin/iriss/waybill-requests")) },
  { id: "Radars / scan", access: { kind: "section", section: "radars" }, call: () => scanGET() },
  { id: "Sludinājumu marks", access: { kind: "section", section: "sludinajumi" }, call: () => marksGET() },
  { id: "VIN scan vēsture", access: { kind: "section", section: "vin" }, call: () => vinHistoryGET() },
  { id: "Autoparks sasaiste (tikai admins)", access: { kind: "adminOnly" }, call: () => sasaisteGET() },
  { id: "Autoparks v2 pamatdati", access: { kind: "ap_v2", section: "ap_pamatdati", category: "pamatdati" }, call: () => apPamatdatiGET() },
  { id: "Autoparks v2 serviss", access: { kind: "ap_v2", section: "ap_serviss", category: "serviss" }, call: () => apServissGET(new Request("https://www.provin.lv"), apServissCtx) },
  { id: "Autoparks v2 vēsture", access: { kind: "ap_v2", section: "ap_pamatdati", category: "vesture" }, call: () => apVestureGET(new Request("https://www.provin.lv"), apVestureCtx) },
  {
    id: "Izmaiņu vēsture bez kind (tikai admins caurlaidē)",
    access: { kind: "adminOnly" },
    call: () => changeHistoryGET(new Request("https://www.provin.lv/api/admin/change-history")),
  },
];

beforeEach(() => {
  state.actor = null;
  vi.stubEnv("IRISS_AUTOPARKS_V2_STAFF", "1");
});

describe("IRISS route piekļuve: loma × maršruts", () => {
  describe.each(PROBES)("$id", (probe) => {
    it.each(MATRIX_ROLES)("$label", async ({ actor }) => {
      state.actor = actor;
      const res = await probe.call();
      const expectPass = authShouldPass(actor, probe.access);
      if (expectPass) {
        expect(res.status, `gaidīja caurlaidi, bet ${res.status}`).not.toBe(401);
        expect(res.status).not.toBe(403);
      } else {
        expect([401, 403], `gaidīja 401/403, bet ${res.status}`).toContain(res.status);
      }
    });
  });
});

describe("Pavadzīmju partneris: šaurais režīms", () => {
  beforeEach(() => {
    state.actor = staffActor(["pavadzimes"], "usr_partner");
  });

  it("nevar atvērt citu sadaļu API", async () => {
    const blocked = [
      () => piedavajumiGET(),
      () => logisticsGET(new Request("https://www.provin.lv/api/admin/iriss-logistics")),
      () => scanGET(),
      () => marksGET(),
      () => vinHistoryGET(),
      () => apPamatdatiGET(),
      () => vpnGET(),
    ];
    for (const fn of blocked) {
      expect([401, 403]).toContain((await fn()).status);
    }
  });

  it("drīkst pavadzīmju pieprasījumu rindu", async () => {
    const res = await waybillRequestsGET(new Request("https://www.provin.lv/api/admin/iriss/waybill-requests"));
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });

  it("nevar atvērt izmaiņu vēsturi", async () => {
    expect((await changeHistoryGET(new Request("https://www.provin.lv/api/admin/change-history"))).status).toBe(403);
  });
});

describe("Aivars aģents (nav staff piekļuves)", () => {
  it("bez API tokena - 401", async () => {
    expect((await aivarsQueueGET(new Request("https://www.provin.lv/api/iriss/aivars/waybill-requests"))).status).toBe(401);
  });

  it("staff Pavadzīmju sesija bez Aivars tokena - joprojām 401", async () => {
    state.actor = staffActor(["pavadzimes"], "usr_partner");
    expect((await aivarsQueueGET(new Request("https://www.provin.lv/api/iriss/aivars/waybill-requests"))).status).toBe(401);
  });

  it("ar Aivars tokenu - nav 401/403 (rindas atbilde)", async () => {
    const res = await aivarsQueueGET(
      new Request("https://www.provin.lv/api/iriss/aivars/waybill-requests", {
        headers: { authorization: "Bearer test-aivars-token" },
      }),
    );
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });
});