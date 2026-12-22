/**
 * IRISS sadaļu piekļuves matrica maršrutu līmenī (pārcelts un pārtaisīts no PR #1610).
 *
 * Trešais slānis: middleware kartei ir `lib/admin-access-matrix.test.ts`, statiskajiem aizsargiem
 * `lib/iriss-lomu-simulacija.test.ts`. Šeit izsauc pašus maršrutus ar ĪSTAJIEM vārtiem (`staff-auth`,
 * Loģistikas un Autoparka v2 vārti); viltota ir tikai sesija un datu krātuves. Tāpēc tests krīt, ja maršruts
 * paļaujas tikai uz middleware vai ja vārtos nomaina noteikumu.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { IrissSection } from "@/lib/staff-roles";

type Session = null | "admin" | { sections: IrissSection[] };
const state = vi.hoisted(() => ({ session: null as unknown, writes: [] as string[] }));
const session = () => state.session as Session;

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "test" }), set: () => undefined }),
  headers: async () => new Headers(),
}));

/* --- sesija (vienīgā viltotā autorizācijas daļa) --- */
vi.mock("@/lib/admin-auth", async (original) => ({
  ...(await original<typeof import("@/lib/admin-auth")>()),
  getAdminSession: async () => session() === "admin",
}));
vi.mock("@/lib/staff-session-token", async (original) => ({
  ...(await original<typeof import("@/lib/staff-session-token")>()),
  verifyStaffSessionToken: async () => {
    const s = session();
    return s && s !== "admin" ? { sid: "ses_matrix", uid: "usr_matrix" } : null;
  },
}));
vi.mock("@/lib/staff-store", async (original) => ({
  ...(await original<typeof import("@/lib/staff-store")>()),
  resolveLiveStaffSession: async () => {
    const s = session();
    if (!s || s === "admin") return null;
    return { user: { id: "usr_matrix", name: "Matrica", email: "matrica@example.lv", role: "logistics", sections: s.sections, status: "active" } };
  },
  touchStaffSession: async () => undefined,
  appendStaffAudit: async () => undefined,
}));

/* --- datu krātuves: tukšas; rakstīšana tikai pieraksta, ka tā notika --- */
const wrote = (name: string, value: unknown = null) => async () => {
  state.writes.push(name);
  return value;
};
vi.mock("@/lib/iriss-ttr-control-store", async () => {
  const { emptyTtrControlDoc } = await vi.importActual<Record<string, () => unknown>>("@/lib/iriss-ttr-control");
  return {
    readTtrControlDoc: async () => emptyTtrControlDoc!(),
    requestTtrVpnStopStored: wrote("vpn-stop", {}),
    noteWaybillPageSeen: async () => undefined,
    saveTtrServerReport: wrote("ttr-report", {}),
    deliverCsddAccountAlert: wrote("csdd-alert", {}),
  };
});
vi.mock("@/lib/iriss-piedavajumi-store", () => ({
  isIrissPdStoreEnabled: () => false,
  listIrissPdRows: async () => [],
  refreshIrissPdExpiries: async () => 0,
}));
vi.mock("@/lib/iriss-pavadzimes-list", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-pavadzimes-list")>()),
  loadIrissPavadzimesActiveCardData: async () => ({ rows: [], pendingParse: 0, dropboxConfigured: false }),
  loadIrissPavadzimesPageData: async () => ({ rows: [], pendingParse: 0, dropboxConfigured: false }),
}));
vi.mock("@/lib/iriss-pavadzimes-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-pavadzimes-store")>()),
  readIrissPavadzimesCached: async () => [],
  readIrissPavadzimePdf: async () => null,
  uploadIrissPavadzime: wrote("pavadzime-upload"),
  addManualWaybill: wrote("manual-waybill"),
}));
vi.mock("@/lib/iriss-scan-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-scan-store")>()),
  isIrissScanStoreEnabled: () => false,
  listIrissScan: async () => [],
}));
vi.mock("@/lib/iriss-logistics-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-logistics-store")>()),
  getIrissLogisticsStorageState: () => ({ enabled: false, reason: "test" }),
}));
vi.mock("@/lib/iriss-pasutijumi-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-pasutijumi-store")>()),
  isIrissPasutijumiStoreEnabled: () => false,
  readIrissListingMarks: async () => ({}),
}));
vi.mock("@/lib/vin-scan/history-store", async (original) => ({
  ...(await original<typeof import("@/lib/vin-scan/history-store")>()),
  readVinScanHistory: async () => [],
  isVinScanHistoryStoreEnabled: () => false,
}));
vi.mock("@/lib/iriss-autoparks-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-autoparks-store")>()),
  readAutoparksState: async () => ({ cars: [] }),
}));
vi.mock("@/lib/iriss-autoparks-v2-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-autoparks-v2-store")>()),
  readAutoparksV2State: async () => ({ cars: {}, history: [] }),
  readAutoparksV2Car: async () => null,
  listAutoparksV2History: async () => [],
  readAutoparksEffectiveCars: async () => [],
}));
vi.mock("@/lib/iriss-autoparks-v2-serviss-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-autoparks-v2-serviss-store")>()),
  getAutoparksV2Serviss: async () => ({ notes: "" }),
}));
vi.mock("@/lib/iriss-waybill-requests-store", async (original) => {
  const { emptyWaybillRequestsDoc } = await vi.importActual<typeof import("@/lib/iriss-waybill-requests")>("@/lib/iriss-waybill-requests");
  return {
    ...(await original<typeof import("@/lib/iriss-waybill-requests-store")>()),
    readWaybillRequestsDoc: async () => emptyWaybillRequestsDoc(),
    createWaybillRequest: wrote("waybill-create"),
    cancelWaybillRequest: wrote("waybill-cancel"),
    retryWaybillRequest: wrote("waybill-retry"),
    replaceBusyWaybillRequest: wrote("waybill-replace"),
  };
});
vi.mock("@/lib/iriss-waybill-dismissed-store", () => ({
  readDismissedWaybillIds: async () => [],
  dismissWaybillRequestForActor: wrote("waybill-dismiss"),
}));
vi.mock("@/lib/iriss-waybill-auto-server", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-waybill-auto-server")>()),
  loadWaybillPlateOccupancy: async () => ({ plates: [], withdrawnNos: new Set(), csdd: null }),
  waybillAutoContext: async () => ({ mode: "off", pending: [] }),
}));
vi.mock("@/lib/iriss-waybill-vehicles", () => ({ listWaybillVehicleChips: async () => [] }));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-waybill-csdd-plates-store")>()),
  readCsddPlatesDocSafe: async () => null,
}));
vi.mock("@/lib/iriss-waybill-alerts-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-waybill-alerts-store")>()),
  readWaybillPapers: async () => ({}),
  savePlatePapers: wrote("plate-papers", {}),
}));
vi.mock("@/lib/iriss-csdd-job-store", () => ({
  readCsddJob: async () => null,
  requestCsddJob: wrote("csdd-job", { ok: false, status: 409, error: "test" }),
  claimCsddJobStored: wrote("csdd-claim"),
  finishCsddJobStored: wrote("csdd-finish"),
}));
vi.mock("@/lib/iriss-waybill-duty-store", () => ({
  dutyPageItems: async () => [],
  ackDutyProblem: wrote("duty-ack", false),
  dutySnapshot: async () => ({ ok: true }),
  dutySearch: async () => ({ ok: true }),
  dutyRequestDetail: async () => null,
  dutyAct: wrote("duty-act", { ok: false }),
  dutyPdf: wrote("duty-pdf", { ok: false }),
  parseDutyReports: () => null,
  runDutyNotify: wrote("duty-notify", {}),
  sendDutyDigest: wrote("duty-digest", {}),
}));
vi.mock("@/lib/iriss-aivars-wake", () => ({ wakeAivars: async () => undefined }));
vi.mock("@/lib/admin-change-history-store", async (original) => ({
  ...(await original<typeof import("@/lib/admin-change-history-store")>()),
  listAdminChangeHistory: async () => [],
}));

/* --- maršrutu atrašana --- */
const APP_DIR = path.resolve(__dirname, "../app");
type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
type Probe = { route: string; method: string; key: string; call: (init?: { query?: string; body?: unknown; auth?: string }) => Promise<Response> };

/** Katra metode katrā `route.ts` zem dotajām mapēm - jauns maršruts matricā nonāk pats. */
function probesUnder(dirs: readonly string[]): Probe[] {
  const files = dirs.flatMap((dir) =>
    fs
      .readdirSync(path.join(APP_DIR, dir), { recursive: true, encoding: "utf8" })
      .filter((f) => path.basename(f) === "route.ts")
      .map((f) => path.join(dir, f)),
  );
  return files.sort().flatMap((file) => {
    const route = `/${path.dirname(file).split(path.sep).join("/")}`;
    const src = fs.readFileSync(path.join(APP_DIR, file), "utf8");
    const methods = [...new Set([...src.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1]!))];
    return methods.map((method) => ({
      route,
      method,
      key: `${method} ${route}`,
      call: async (init = {}) => {
        const mod = (await import(/* @vite-ignore */ path.join(APP_DIR, file))) as Record<string, Handler>;
        const req = new Request(`https://www.provin.lv${route.replace("[id]", "x1")}${init.query ?? ""}`, {
          method,
          headers: { ...(init.auth ? { authorization: init.auth } : {}), "content-type": "application/json" },
          ...(method === "GET" ? {} : { body: JSON.stringify(init.body ?? {}) }),
        });
        return mod[method]!(req, { params: Promise.resolve({ id: "x1" }) });
      },
    }));
  });
}

const TOKEN = "test-aivars-token-0123456789";

beforeEach(() => {
  state.session = null;
  state.writes.length = 0;
  vi.stubEnv("VERCEL", "1"); // krātuves, kas nav viltotas, neraksta repo .data
  vi.stubEnv("IRISS_AUTOPARKS_V2_STAFF", "1");
  vi.stubEnv("IRISS_AIVARS_API_TOKEN", TOKEN);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const as = (...sections: IrissSection[]): Session => ({ sections });

const ROLES: { label: string; session: Session }[] = [
  { label: "admins", session: "admin" },
  { label: "partneris (tikai Pavadzīmes)", session: as("pavadzimes") },
  { label: "Loģistika + Pavadzīmes", session: as("logistika", "pavadzimes") },
  { label: "Pasūtījumi", session: as("pasutijumi") },
  { label: "Loģistika", session: as("logistika") },
  { label: "Grāmatvede", session: as("gramatvede") },
  { label: "Serviss", session: as("serviss") },
  { label: "Radars", session: as("radars") },
  { label: "Sludinājumi", session: as("sludinajumi") },
  { label: "VIN", session: as("vin") },
  { label: "ap_pamatdati", session: as("ap_pamatdati") },
  { label: "ap_serviss", session: as("ap_serviss") },
];
type RoleLabel = (typeof ROLES)[number]["label"];

/**
 * Sadaļu paraugs: kurš drīkst (admins vienmēr). Saraksts ir apzināti uzrakstīts ar roku, nevis aprēķināts no
 * koda noteikumiem - citādi kļūda noteikumā paslēptos arī testā.
 */
const SECTION_ROUTES: { key: string; query?: string; allow: RoleLabel[] }[] = [
  { key: "GET /api/admin/iriss/vpn", allow: [] },
  { key: "GET /api/admin/iriss-logistics", allow: ["Loģistika + Pavadzīmes", "Loģistika", "Grāmatvede", "Serviss"] },
  { key: "GET /api/admin/iriss-logistics/autoparks/sasaiste", allow: [] },
  { key: "GET /api/admin/iriss-piedavajumi", allow: ["Pasūtījumi"] },
  { key: "GET /api/admin/iriss-scan", allow: ["Radars"] },
  { key: "GET /api/admin/iriss-listings/marks", allow: ["Sludinājumi"] },
  { key: "GET /api/admin/vin-scan/history", allow: ["VIN"] },
  { key: "GET /api/admin/iriss-autoparks-v2/pamatdati", allow: ["ap_pamatdati"] },
  { key: "GET /api/admin/iriss-autoparks-v2/serviss/[id]", allow: ["ap_serviss"] },
  { key: "GET /api/admin/iriss-autoparks-v2/vesture/[id]", allow: [] },
  { key: "GET /api/admin/iriss-autoparks-v2/trukst", allow: [] },
  { key: "GET /api/admin/change-history", allow: [] },
  { key: "GET /api/admin/change-history", query: "?kind=iriss-waybill", allow: ["Loģistika + Pavadzīmes"] },
  { key: "GET /api/admin/change-history", query: "?kind=iriss-order", allow: ["Pasūtījumi"] },
];

const SECTION_PROBES = new Map(
  probesUnder([
    "api/admin/iriss/vpn",
    "api/admin/iriss-logistics",
    "api/admin/iriss-piedavajumi",
    "api/admin/iriss-scan",
    "api/admin/iriss-listings/marks",
    "api/admin/vin-scan/history",
    "api/admin/iriss-autoparks-v2",
    "api/admin/change-history",
  ]).map((p) => [p.key, p]),
);

describe("IRISS sadaļas: loma x maršruts", () => {
  describe.each(SECTION_ROUTES.map((r) => ({ ...r, name: r.key + (r.query ?? "") })))("$name", ({ key, query, allow }) => {
    const probe = SECTION_PROBES.get(key)!;
    it("bez sesijas - 401", async () => {
      expect((await probe.call({ query })).status).toBe(401);
    });
    it.each(ROLES)("$label", async ({ label, session: s }) => {
      state.session = s;
      const { status } = await probe.call({ query });
      if (label === "admins" || allow.includes(label)) expect([401, 403]).not.toContain(status);
      else expect(status).toBe(403);
    });
  });
});

/** Pavadzīmes: ko partneris (darbinieks tikai ar šo sadaļu) NEDRĪKST; viss pārējais sadaļā viņam ir atļauts. */
const PARTNER_DENIED = [
  "GET /api/admin/iriss-pavadzimes",
  "POST /api/admin/iriss-pavadzimes/upload",
  "GET /api/admin/iriss/waybill-papers",
  "POST /api/admin/iriss/waybill-papers",
  "GET /api/admin/iriss/waybill-csdd",
  "POST /api/admin/iriss/waybill-csdd",
  "POST /api/admin/iriss/waybill-manual",
];

/** Dzēst drīkst tikai admins - arī darbinieks ar vairākām sadaļām ne. */
const WAYBILL_ADMIN_ONLY = ["DELETE /api/admin/iriss-pavadzimes/[id]"];

const WAYBILL_PROBES = probesUnder([
  "api/admin/iriss-pavadzimes",
  ...fs
    .readdirSync(path.join(APP_DIR, "api/admin/iriss"))
    .filter((d) => d.startsWith("waybill-"))
    .map((d) => `api/admin/iriss/${d}`),
]);

describe("Pavadzīmes: visi maršruti (arī nākotnes)", () => {
  it("matricā ir pavadzīmju lapas un dežūras maršruti", () => {
    const keys = WAYBILL_PROBES.map((p) => p.key);
    expect(keys).toEqual(expect.arrayContaining([...PARTNER_DENIED, "GET /api/admin/iriss/waybill-requests/duty", "POST /api/admin/iriss/waybill-requests/duty"]));
  });

  describe.each(WAYBILL_PROBES)("$key", (probe) => {
    it("bez sesijas - 401; citu sadaļu darbinieki - 403; neko neraksta", async () => {
      expect((await probe.call()).status).toBe(401);
      for (const { label, session: s } of ROLES) {
        if (label === "admins" || label.includes("Pavadzīmes")) continue;
        state.session = s;
        expect((await probe.call()).status, label).toBe(403);
      }
      expect(state.writes).toEqual([]);
    });

    const adminOnly = WAYBILL_ADMIN_ONLY.includes(probe.key);
    it(adminOnly ? "admins - ielaiž, darbinieks - 403" : "admins un darbinieks ar vēl kādu sadaļu - ielaiž", async () => {
      state.session = "admin";
      expect([401, 403]).not.toContain((await probe.call()).status);
      state.session = as("logistika", "pavadzimes");
      const { status } = await probe.call();
      if (adminOnly) expect(status).toBe(403);
      else expect([401, 403]).not.toContain(status);
    });

    const partnerDenied = adminOnly || PARTNER_DENIED.includes(probe.key);
    it(partnerDenied ? "partneris - 403, neko neraksta" : "partneris - ielaiž", async () => {
      state.session = as("pavadzimes");
      const { status } = await probe.call();
      if (partnerDenied) {
        expect(status).toBe(403);
        expect(state.writes).toEqual([]);
      } else {
        expect([401, 403]).not.toContain(status);
      }
    });
  });

  it("aktīvās kartītes partneris redz, pilno arhīvu - ne", async () => {
    state.session = as("pavadzimes");
    const list = WAYBILL_PROBES.find((p) => p.key === "GET /api/admin/iriss-pavadzimes")!;
    expect((await list.call({ query: "?active=1" })).status).toBe(200);
    expect((await list.call()).status).toBe(403);
  });

  it("apturēta CSDD konta «Mēģināt vienu reizi» - tikai admins", async () => {
    const csdd = WAYBILL_PROBES.find((p) => p.key === "POST /api/admin/iriss/waybill-csdd")!;
    state.session = as("logistika", "pavadzimes");
    expect((await csdd.call({ body: { action: "try_login", account: "IRISS" } })).status).toBe(403);
    expect(state.writes).toEqual([]);
    expect((await csdd.call({ body: { action: "check" } })).status).not.toBe(403);
    state.session = "admin";
    state.writes.length = 0;
    expect((await csdd.call({ body: { action: "try_login", account: "IRISS" } })).status).not.toBe(403);
    expect(state.writes).toEqual(["csdd-job"]);
  });
});

describe("Aivars / Hetzner (Bearer): sesija šeit neko nedod", () => {
  const PROBES = probesUnder(["api/iriss/aivars"]);

  it("matricā ir CSDD darbs un dežūra", () => {
    expect(PROBES.map((p) => p.key)).toEqual(
      expect.arrayContaining(["POST /api/iriss/aivars/csdd-job", "GET /api/iriss/aivars/waybill-duty", "POST /api/iriss/aivars/waybill-duty"]),
    );
  });

  it.each(PROBES)("$key", async (probe) => {
    for (const s of [null, as("pavadzimes"), "admin"] as Session[]) {
      state.session = s;
      expect((await probe.call()).status, "bez tokena").toBe(401);
      expect((await probe.call({ auth: `Bearer ${TOKEN}x` })).status, "nepareizs tokens").toBe(401);
    }
    vi.stubEnv("IRISS_AIVARS_API_TOKEN", "");
    expect((await probe.call({ auth: "Bearer " })).status, "tokens nav konfigurēts").toBe(503);
    expect(state.writes).toEqual([]);
  });

  it.each(["GET /api/iriss/aivars/waybill-requests", "GET /api/iriss/aivars/ttr", "GET /api/iriss/aivars/waybill-duty", "POST /api/iriss/aivars/csdd-job"])(
    "ar pareizo tokenu ielaiž: %s",
    async (key) => {
      const res = await PROBES.find((p) => p.key === key)!.call({ auth: `Bearer ${TOKEN}` });
      expect([401, 403, 503]).not.toContain(res.status);
    },
  );
});
