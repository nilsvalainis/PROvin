/**
 * 22.12 «jāizvēlas modelis»: API ceļš no formas līdz izvēlei. Īstās krātuves (atmiņā), klasifikācija un maršruti;
 * aizstāti tikai lietotāja tiesības, numuru stāvoklis un paziņojumi.
 */
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CsddLearned } from "@/lib/iriss-csdd-catalog";
import type { WaybillRequest, WaybillRequestsDoc } from "@/lib/iriss-waybill-requests";

const h = vi.hoisted(() => ({ docs: {} as Record<string, unknown>, busyNo: "", after: [] as Promise<unknown>[], registry: "" }));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => Promise<unknown>) => void h.after.push(Promise.resolve(fn())),
}));
vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (o: { blobPrefix: string; isSafeKey: (k: string) => boolean; parse: (raw: unknown) => unknown; empty: () => unknown }) => ({
    read: async (key: string) => o.parse(h.docs[o.blobPrefix + key] ?? o.empty()),
    update: async (key: string, fn: (doc: unknown) => Promise<{ value: unknown; next?: unknown }>) => {
      const d = await fn(o.parse(h.docs[o.blobPrefix + key] ?? o.empty()));
      if (d.next !== undefined) h.docs[o.blobPrefix + key] = JSON.parse(JSON.stringify(d.next));
      return d.value;
    },
  }),
}));
vi.mock("@/lib/staff-store", () => ({ appendStaffAudit: async () => {} }));
vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async () => ({ ok: true, actor: { kind: "admin", name: "Nils" } }),
  isWaybillOnlyActor: () => false,
  waybillOnlyForbidden: () => NextResponse.json({}, { status: 403 }),
  waybillPdfViewer: () => ({ actorId: "env-admin", waybillOnly: false, admin: true }),
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => ({ sent: 0, removed: 0 }) }));
vi.mock("@/lib/iriss-aivars-wake", () => ({ wakeAivars: async () => undefined }));
vi.mock("@/lib/iriss-aivars-api-token", () => ({
  IRISS_AIVARS_API_TOKEN_ENV: "X",
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (v: string | null) => v === "Bearer t",
}));
vi.mock("@/lib/iriss-waybill-auto-server", () => ({
  waybillAutoContext: async () => ({ mode: "live", isStandard: () => true }),
  loadWaybillPlateOccupancy: async () => ({
    plates: [{ plate: "B193-7", busy: Boolean(h.busyNo), current: h.busyNo ? { number: h.busyNo } : null }],
    withdrawnNos: new Set(),
    csdd: null,
  }),
}));
vi.mock("@/lib/iriss-waybill-live-plates", async (orig) => ({
  ...(await orig<typeof import("@/lib/iriss-waybill-live-plates")>()),
  withWaybillRequestStates: (plates: unknown) => plates,
}));
vi.mock("@/lib/iriss-waybill-vehicles", () => ({ listWaybillVehicleChips: async () => [] }));
vi.mock("@/lib/iriss-waybill-dropbox", () => ({ ensureWaybillRequestInDropbox: async () => null }));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ uploadIrissPavadzime: async () => ({ id: "x" }) }));
vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksEffectiveCars: async () => (h.registry ? [{ vin: "WBY00000000000001", registry: { makeModel: h.registry } }] : []),
}));

const { POST: create } = await import("@/app/api/admin/iriss/waybill-requests/route");
const { POST: act } = await import("@/app/api/admin/iriss/waybill-requests/[id]/route");
const { GET: catalogGet } = await import("@/app/api/admin/iriss/waybill-catalog/route");
const { POST: catalogPost } = await import("@/app/api/iriss/aivars/csdd-catalog/route");
const { POST: resultPost } = await import("@/app/api/iriss/aivars/waybill-requests/[id]/result/route");

const CATALOG = {
  readAt: "2026-12-22T12:00:00.000Z",
  makes: [{ id: "2", name: "BMW" }, { id: "3", name: "ZIL" }],
  models: { "2": [{ id: "20", name: "IX" }, { id: "21", name: "IX XDRIVE40" }] },
  offices: [{ id: "24", name: "TUKUMS, Vilkājas iela 9A" }],
  addresses: [{ id: "600", parentId: "", name: "RĪGA", sel: true }, { id: "601", parentId: "600", name: "BRĪVĪBAS GATVE", sel: true }],
};
const ix40 = { makeId: "2", make: "BMW", modelId: "21", model: "IX XDRIVE40" };
const post = (body: object, token = false) =>
  new Request("https://x.test/api", { method: "POST", body: JSON.stringify(body), headers: token ? { authorization: "Bearer t" } : {} });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const queue = () => (h.docs["iriss-waybill-requests/queue"] as WaybillRequestsDoc | undefined)?.requests ?? [];
const learned = () => h.docs["iriss-csdd-catalog/learned"] as CsddLearned | undefined;
const settle = async () => void (await Promise.all(h.after.splice(0)));
const body = { plate: "B193-7", brandModel: "BMW ix40", vin: "WBY00000000000001", validHours: 48 };
const get = async (q: string) => (await catalogGet(new Request(`https://x.test/api${q}`))).json();

beforeEach(async () => {
  h.docs = {};
  h.busyNo = "";
  h.registry = "";
  h.after = [];
  expect((await catalogPost(post(CATALOG, true))).status).toBe(200);
});

describe("pirms pieprasījuma", () => {
  it("nedrošs modelis uz aizņemta numura: 422 ar kandidātiem, rindā nekā, vecā neskarta; pēc izvēles - parastais confirmBusy ceļš", async () => {
    h.busyNo = "P02812";
    const ask = await create(post({ ...body, confirmBusy: true, confirmWaybillNo: "P02812" }));
    expect(ask.status).toBe(422);
    expect(await ask.json()).toMatchObject({ needsModel: true, make: { id: "2", name: "BMW" }, candidates: [ix40, { modelId: "20" }] });
    expect(queue()).toEqual([]);

    const chosen = { ...body, csddModel: { makeId: "2", modelId: "21" } };
    const busy = await create(post(chosen));
    expect(busy.status).toBe(409);
    expect(await busy.json()).toMatchObject({ busy: true, current: { number: "P02812" } });
    expect((await create(post({ ...chosen, confirmBusy: true, confirmWaybillNo: "P02899" }))).status).toBe(409);
    expect(queue()).toEqual([]);

    expect((await create(post({ ...chosen, confirmBusy: true, confirmWaybillNo: "P02812" }))).status).toBe(200);
    expect(queue()).toMatchObject([{ status: "queued", replaceWaybillNo: "P02812", csddModel: ix40, vehicle: { brandModel: "BMW ix40" } }]);
  });

  it("reģistra pieraksts šim VIN atrisina bez jautājuma", async () => {
    h.registry = "BMW IX XDRIVE40";
    expect((await create(post(body))).status).toBe(200);
    expect(queue()[0].csddModel).toEqual(ix40);
  });

  it("adrese un tukša nodaļa nonāk pieprasījumā; nederīga -> 400", async () => {
    const chosen = { ...body, csddModel: { makeId: "2", modelId: "21" }, csddOfficeId: "" };
    expect((await create(post({ ...chosen, address: { kavId: "601", houseNo: "1; x" } }))).status).toBe(400);
    expect((await create(post({ ...chosen, address: { kavId: "601", houseNo: "275" } }))).status).toBe(200);
    expect(queue()[0]).toMatchObject({ routeFrom: "RĪGA, BRĪVĪBAS GATVE 275", routeTo: "", office: { id: "", name: "" }, address: { kavId: "601" } });
  });
});

describe("worker formā atrod, ka modelis nav drošs (katalogā markas vēl nav)", () => {
  const zil = { makeId: "3", make: "ZIL", modelId: "31", model: "130 B" };
  const question = { kind: "model", make: { id: "3", name: "ZIL" }, candidates: [zil] };
  const failed = async () => {
    h.busyNo = "P02812";
    expect((await create(post({ ...body, brandModel: "Zil 130", confirmBusy: true, confirmWaybillNo: "P02812" }))).status).toBe(200);
    const id = queue()[0].id;
    expect(queue()[0].csddModel).toBeUndefined();
    await resultPost(post({ ok: false, by: "auto", outcome: "not_created", errorReason: "Pavadzīme NAV izveidota: modelis neviennozīmīgs. Vecā P02812 paliek spēkā.", choice: question }, true), ctx(id));
    return id;
  };

  it("jautājums pieprasījumā -> izvēle -> tas pats darbs rindā ar to pašu apstiprināto aizstāšanu; izvēli iemācās", async () => {
    const id = await failed();
    expect(queue()[0]).toMatchObject({ status: "error", modelQuestion: { make: { id: "3" }, candidates: [zil] }, handoffCheckCsdd: false });
    expect((await act(post({ action: "choose_model", csddModel: { makeId: "3", modelId: "99" } }), ctx(id))).status).toBe(400);
    const ok = await act(post({ action: "choose_model", csddModel: { makeId: "3", modelId: "31" } }), ctx(id));
    expect(ok.status).toBe(200);
    const r = queue()[0] as WaybillRequest;
    expect(r).toMatchObject({ id, status: "queued", csddModel: zil, replaceWaybillNo: "P02812", plateBusyAtCreate: true, attempts: 2, errorReason: "" });
    expect(r.modelQuestion).toBeUndefined();
    await settle();
    expect(learned()?.texts.ZIL130).toEqual([zil]);
    // Otrreiz to pašu vairs nevar: pieprasījums vairs nejautā.
    expect((await act(post({ action: "choose_model", csddModel: { makeId: "2", modelId: "21" } }), ctx(id))).status).toBe(409);
  });

  it("nezināms rezultāts nekad nekļūst par izvēli", async () => {
    await create(post({ ...body, brandModel: "Zil 130" }));
    const id = queue()[0].id;
    await resultPost(post({ ok: false, by: "auto", outcome: "unknown", errorReason: "NAV ZINĀMS", choice: question }, true), ctx(id));
    expect(queue()[0].modelQuestion).toBeUndefined();
    expect((await act(post({ action: "choose_model", csddModel: { makeId: "2", modelId: "21" } }), ctx(id))).status).toBe(409);
  });

  it("izdota pavadzīme iemāca tekstu un VIN: nākamais «BMW ix40» ir drošs", async () => {
    await create(post({ ...body, csddModel: { makeId: "2", modelId: "21" } }));
    await resultPost(post({ ok: true, by: "auto", waybillNo: "P02976", csddModel: ix40 }, true), ctx(queue()[0].id));
    await settle();
    expect(learned()?.vins).toEqual({ WBY00000000000001: ix40 });
    expect(await get("?model=BMW%20ix40")).toMatchObject({ status: "sure", choice: ix40 });
  });
});

describe("iela, kas CSDD kokā nav viennozīmīga", () => {
  it("jautājums -> izvēle tikai no kandidātiem -> tas pats darbs ar koka mezglu, vecā aizstāšana paliek", async () => {
    h.busyNo = "P02812";
    await catalogPost(post({ ...CATALOG, addresses: [{ id: "700", parentId: "", name: "LIEPĀJA", sel: true }] }, true));
    const res = await create(post({ ...body, csddModel: { makeId: "2", modelId: "21" }, address: { kavId: "700", street: "Kungu", houseNo: "1" }, csddOfficeId: "", confirmBusy: true, confirmWaybillNo: "P02812" }));
    expect(res.status).toBe(200);
    const id = queue()[0].id;
    const choice = { kind: "address", candidates: [{ id: "9006", name: "KUNGU IELA" }, { id: "9007", name: "KUNGU LAUKUMS" }] };
    await resultPost(post({ ok: false, by: "auto", outcome: "not_created", errorReason: "iela nav viennozīmīga", choice }, true), ctx(id));
    expect(queue()[0]).toMatchObject({ status: "error", addressQuestion: { candidates: choice.candidates } });
    expect((await act(post({ action: "choose_address", kavId: "1" }), ctx(id))).status).toBe(409);
    expect((await act(post({ action: "choose_address", kavId: "9006" }), ctx(id))).status).toBe(200);
    const r = queue()[0];
    expect(r).toMatchObject({ status: "queued", routeFrom: "LIEPĀJA, KUNGU IELA 1", address: { kavId: "9006", path: ["LIEPĀJA", "KUNGU IELA"], houseNo: "1" }, replaceWaybillNo: "P02812" });
    expect(r.address).not.toHaveProperty("street");
    expect(r.addressQuestion).toBeUndefined();
  });
});

describe("katalogs formai", () => {
  it("markas, modeļi, adreses, modeļa atrašana", async () => {
    expect(await get("")).toMatchObject({ ready: true, makes: [{ name: "BMW", read: true }], offices: [{ id: "24" }], defaults: { csddOfficeId: "24", validHours: 48 } });
    expect(await get("?makes=zi")).toMatchObject({ makes: [{ name: "ZIL", read: false }] });
    expect(await get("?makeId=2&q=x40")).toMatchObject({ read: true, models: [] });
    expect(await get("?makeId=2&q=xdrive")).toMatchObject({ models: [{ id: "21" }] });
    expect(await get("?address=brivibas")).toMatchObject({ addresses: [{ kavId: "601", text: "RĪGA, BRĪVĪBAS GATVE" }] });
    expect(await get("?parentId=")).toMatchObject({ addresses: [{ kavId: "600", hasChildren: true }] });
    expect(await get("?model=Zil%20130")).toMatchObject({ status: "unknown" });
  });

  it("5493 markas (kā CSDD 22.12): pēdējās neizkrīt; virs griestiem - kļūda, vecais katalogs paliek", async () => {
    const makes = Array.from({ length: 5490 }, (_, i) => ({ id: String(i + 100), name: `${String(i).padStart(4, "0")} DRAZA` }));
    const big = { ...CATALOG, makes: [...makes, ...["VOLVO", "VW", "YAMAHA"].map((name, i) => ({ id: String(9000 + i), name }))], models: { "9000": [{ id: "1", name: "V60" }] } };
    expect(await (await catalogPost(post(big, true))).json()).toMatchObject({ makes: 5493 });
    expect(await get("?model=Volvo%20V60%202.0%20D4%20Summum")).toMatchObject({ status: "sure", choice: { make: "VOLVO", model: "V60" } });
    expect((await get("")).makes).toEqual([{ id: "9000", name: "VOLVO", read: true }]);
    const over = { ...big, makes: Array.from({ length: 10_001 }, (_, i) => ({ id: String(i + 1), name: `M${i}` })) };
    for (const [bad, error] of [[over, "too_many_makes"], [{ ...big, models: { "9000": over.makes } }, "too_many_models"]] as const) {
      const res = await catalogPost(post(bad, true));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error });
    }
    expect(await get("?model=Volvo%20V60")).toMatchObject({ status: "sure" });
  });

  it("nolasījumu drīkst sūtīt tikai ar tokenu; daļējs nolasījums iepriekšējo papildina", async () => {
    expect((await catalogPost(post(CATALOG))).status).toBe(401);
    expect((await catalogPost(post({ ...CATALOG, makes: [] }, true))).status).toBe(400);
    const more = { ...CATALOG, models: { "3": [{ id: "31", name: "130 B" }] }, addresses: [] };
    expect(await (await catalogPost(post(more, true))).json()).toMatchObject({ makesWithModels: 2, addresses: 2 });
  });
});
