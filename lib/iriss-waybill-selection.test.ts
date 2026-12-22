import { describe, expect, it } from "vitest";
import { autoWaybillReplaceEnabled, classifyWaybillForAuto } from "@/lib/iriss-waybill-auto";
import {
  catalogAddress,
  emptyCsddCatalog,
  emptyCsddLearned,
  learnCsddModel,
  parseCsddCatalog,
  parseCsddLearned,
  searchCsddAddresses,
} from "@/lib/iriss-csdd-catalog";
import { parseCreateWaybillInput, toAivarsCreateWaybillAction, waybillCsddSelection } from "@/lib/iriss-waybill-create";
import { parseWaybillRequest } from "@/lib/iriss-waybill-requests";
import { applyWaybillSelection, withChosenBrandModel } from "@/lib/iriss-waybill-selection";
import { localStandardCheck, scriptInput } from "@/scripts/iriss-ttr/waybill-worker-core.mjs";
import { parseJobInput } from "@/scripts/iriss-ttr/waybill-scripts-core.mjs";

const catalog = parseCsddCatalog({
  version: 1,
  readAt: "2026-12-22T12:00:00.000Z",
  makes: [{ id: "1", name: "VOLVO" }, { id: "2", name: "BMW" }, { id: "3", name: "ZIL" }],
  models: {
    "1": [{ id: "10", name: "V60" }, { id: "11", name: "XC90" }],
    "2": [{ id: "20", name: "IX" }, { id: "21", name: "IX XDRIVE40" }, { id: "22", name: "IX XDRIVE50" }],
  },
  offices: [{ id: "24", name: "TUKUMS, Vilkājas iela 9A" }, { id: "1", name: "RĪGA, Sergeja Eizenšteina iela 6" }],
  representatives: [{ id: "77", name: "CITS CILVĒKS" }],
  addresses: [
    { id: "324393", parentId: "", name: "TUKUMA NOVADS", sel: true },
    { id: "500", parentId: "324393", name: "TUKUMS", sel: true },
    { id: "501", parentId: "500", name: "RĪGAS IELA", sel: true },
    { id: "600", parentId: "", name: "RĪGA", sel: false },
    { id: "601", parentId: "600", name: "BRĪVĪBAS GATVE", sel: true },
    { id: "700", parentId: "", name: "LIEPĀJA", sel: true },
    { id: "701", parentId: "324393", name: "SMĀRDES PAGASTS", sel: true },
  ],
});
const learned = emptyCsddLearned();
const NOW = new Date("2026-12-22T12:00:00.000Z");
const base = { plate: "B193-7", brandModel: "Volvo V60 2.0 D4 Summum", validHours: 48 };
const select = (body: object, ctx: object = {}) => {
  const parsed = parseCreateWaybillInput(withChosenBrandModel({ ...base, ...body }, catalog), NOW);
  if (!parsed.ok) throw new Error(parsed.error);
  return applyWaybillSelection(parsed.value, { ...base, ...body }, { catalog, learned, ...ctx });
};
const free = { plateBusyNow: false, nowMs: NOW.getTime(), replaceEnabled: true };
const riga = { address: { kavId: "601", houseNo: "275" }, csddOfficeId: "1" };

/** Ko pieprasījums kļūst par worker darbu un CSDD skripta ievadi. */
function toJob(body: object) {
  const s = select(body);
  if (!s.ok) throw new Error(s.error);
  const { plate, brandModel, vin, orderId } = s.value;
  const request = parseWaybillRequest(
    JSON.parse(JSON.stringify({ id: "wbr_abc", createdAt: NOW.toISOString(), status: "queued", ...s.value, vehicle: { plate, brandModel, vin, orderId } })),
  )!;
  const auto = classifyWaybillForAuto(request, free);
  return { request, auto, job: { ...toAivarsCreateWaybillAction(request), auto } };
}

describe("pieprasījuma izvēles no CSDD kataloga", () => {
  it("drošs modelis tiek pievienots ar CSDD id; teksts paliek, kā rakstīts", () => {
    expect(select({})).toMatchObject({ ok: true, value: { brandModel: "Volvo V60 2.0 D4 Summum", csddModel: { makeId: "1", modelId: "10", model: "V60" } } });
  });

  it("nedrošs modelis -> 422 ar kandidātiem un pieprasījums netiek veidots; nav atrasts -> zināmā marka izvēlei", () => {
    expect(select({ brandModel: "BMW ix40" })).toMatchObject({
      ok: false,
      status: 422,
      needsModel: true,
      make: { id: "2", name: "BMW" },
      candidates: [{ modelId: "21", model: "IX XDRIVE40" }, { modelId: "20" }],
      error: expect.stringContaining("Nekas nav izveidots un nekas nav pārtraukts"),
    });
    expect(select({ brandModel: "Volvo EX30" })).toMatchObject({ ok: false, status: 422, make: { name: "VOLVO" }, candidates: [] });
    expect(select({ brandModel: "BMW ix40" }, { registryText: "BMW IX XDRIVE40" })).toMatchObject({ ok: true, value: { csddModel: { modelId: "21" } } });
  });

  it("izvēle pēc id: nosaukumu ņem no kataloga; nezināms id -> 400; drīkst bez teksta", () => {
    expect(select({ brandModel: "BMW ix40", csddModel: { makeId: "2", modelId: "21", model: "MELI" } })).toMatchObject({ ok: true, value: { csddModel: { model: "IX XDRIVE40" } } });
    expect(select({ csddModel: { makeId: "1", modelId: "21" } })).toMatchObject({ ok: false, status: 400 });
    expect(select({ brandModel: "", csddModel: { makeId: "1", modelId: "11" } })).toMatchObject({ ok: true, value: { brandModel: "VOLVO XC90" } });
  });

  it("katalogs vai marka vēl nav nolasīta -> kā līdz šim, modeli atrod worker", () => {
    // Markas katalogā nav vispār: nebloķē, izlemj worker (22.12 VOLVO bija izkritis no nogriezta saraksta).
    expect(select({ brandModel: "Tesla Model 3" })).toEqual({ ok: true, value: expect.not.objectContaining({ csddModel: expect.anything() }) });
    expect(select({ brandModel: "Zil 130" })).toEqual({ ok: true, value: expect.not.objectContaining({ csddModel: expect.anything() }) });
    expect(select({ brandModel: "BMW ix40" }, { catalog: emptyCsddCatalog() }).ok).toBe(true);
  });

  it("adrese tikai no kataloga ar skaidru nodaļas izvēli (arī tukšu)", () => {
    expect(select(riga)).toMatchObject({
      ok: true,
      value: { routeFrom: "RĪGA, BRĪVĪBAS GATVE 275", routeTo: "RĪGA, Sergeja Eizenšteina iela 6", address: { kavId: "601", path: ["RĪGA", "BRĪVĪBAS GATVE"], houseNo: "275", houseName: "" } },
    });
    expect(select({ ...riga, csddOfficeId: "" })).toMatchObject({ ok: true, value: { routeTo: "", office: { id: "", name: "" } } });
    for (const bad of [
      { address: { kavId: "999", houseNo: "1" }, csddOfficeId: "" },
      { address: { kavId: "600" }, csddOfficeId: "" }, // CSDD šo mezglu neļauj izvēlēties
      { address: { kavId: "601", houseNo: "75; x" }, csddOfficeId: "" },
      { address: riga.address },
      { csddOfficeId: "77" },
    ]) {
      expect(select(bad), JSON.stringify(bad)).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("pilsēta bez nolasītām ielām: iela ar roku līdz worker; nolasītā pilsētā iela tikai no saraksta", () => {
    const liepaja = { address: { kavId: "700", street: "Ostas iela", houseNo: "1" }, csddOfficeId: "" };
    expect(select(liepaja)).toMatchObject({ ok: true, value: { routeFrom: "LIEPĀJA, Ostas iela 1", address: { kavId: "700", path: ["LIEPĀJA"], street: "Ostas iela", houseNo: "1" } } });
    const { auto, job } = toJob(liepaja);
    expect(auto.standard).toBe(true);
    expect(localStandardCheck(job, NOW.getTime()).ok).toBe(true);
    expect(parseJobInput(JSON.stringify(scriptInput(job))).address).toMatchObject({ street: "Ostas iela" });
    expect(select({ address: { kavId: "701", houseName: "Hermaņi" }, csddOfficeId: "" }).ok).toBe(true);
    for (const address of [{ kavId: "700", houseNo: "1" }, { kavId: "600", street: "Ostas iela", houseNo: "1" }, { kavId: "324393", street: "X iela", houseNo: "1" }, { kavId: "700", street: "<b>", houseNo: "1" }]) {
      expect(select({ address, csddOfficeId: "" }), JSON.stringify(address)).toMatchObject({ ok: false, status: 400 });
    }
    expect(searchCsddAddresses(catalog, { q: "liepāja, ostas iela 1" })).toEqual([{ kavId: "700", text: "LIEPĀJA", sel: true, hasChildren: false, typeStreet: true, street: "ostas iela", houseNo: "1" }]);
    expect(searchCsddAddresses(catalog, { q: "liepaja" })[0]).toMatchObject({ typeStreet: true });
  });

  it("akta pavadzīmei modeli un adresi neprasa un neņem", () => {
    const s = select({ tradeAct: true, vin: "WVGZZZA1ZKV000001", brandModel: "BMW ix40", ...riga });
    expect(s.ok && waybillCsddSelection(s.value)).toEqual({});
  });
});

describe("izvēle līdz CSDD skriptam", () => {
  it("noklusējums bez izvēlēm: tas pats, kas līdz šim", () => {
    const { auto, job } = toJob({ brandModel: "Zil 130" });
    expect(auto).toMatchObject({ standard: true, flow: "new" });
    expect(job).toMatchObject({ routeFrom: "Tukums, Rīgas iela", routeTo: "Tukuma CSDD" });
    expect(Object.keys(job)).not.toEqual(expect.arrayContaining(["address"]));
    expect(localStandardCheck(job, NOW.getTime()).ok).toBe(true);
  });

  it("izvēlēta adrese, tukša nodaļa un modelis ir automātikai un nonāk skriptā nemainīti", () => {
    const { auto, job, request } = toJob({ ...riga, csddOfficeId: "", csddModel: { makeId: "2", modelId: "21" }, brandModel: "BMW ix40" });
    expect(auto).toMatchObject({ standard: true, flow: "new" });
    expect(localStandardCheck(job, NOW.getTime())).toEqual({ ok: true, company: "iriss", flow: "new" });
    const input = parseJobInput(JSON.stringify(scriptInput(job)));
    expect(input).toMatchObject({ address: request.address, office: { id: "", name: "" }, routeTo: "", csddModel: { model: "IX XDRIVE40" } });
  });

  it("izvēlēts pārstāvis: arī akta pavadzīmei; B192-7 un nezināms id - nē; vārdam jāsakrīt", () => {
    for (const act of [{}, { tradeAct: true, vin: "WVGZZZA1ZKV000001" }]) {
      const { auto, job } = toJob({ csddRepresentativeId: "77", ...act });
      expect(auto.standard).toBe(true);
      expect(job).toMatchObject({ representative: "CITS CILVĒKS", csddRepresentative: { id: "77" } });
      expect(localStandardCheck(job, NOW.getTime()).ok).toBe(true);
      expect(localStandardCheck({ ...job, representative: "Nils Valainis" }, NOW.getTime())).toEqual({ ok: false, reason: "cits pārstāvis" });
      expect(parseJobInput(JSON.stringify(scriptInput(job))).csddRepresentative).toEqual({ id: "77", name: "CITS CILVĒKS" });
    }
    expect(select({ csddRepresentativeId: "78" })).toMatchObject({ ok: false, status: 400 });
    expect(select({ plate: "B192-7", csddRepresentativeId: "77" })).toMatchObject({ ok: false, status: 400 });
  });

  it("tikai cita nodaļa ar noklusējuma adresi", () => {
    const { auto, job } = toJob({ csddOfficeId: "1" });
    expect(auto.standard).toBe(true);
    expect(job).toMatchObject({ routeFrom: "Tukums, Rīgas iela", routeTo: "RĪGA, Sergeja Eizenšteina iela 6" });
    expect(localStandardCheck(job, NOW.getTime()).ok).toBe(true);
  });

  it("brīva teksta adrese joprojām nav automātikai; teksts, kas neatbilst izvēlei, arī nē", () => {
    const parsed = parseCreateWaybillInput({ ...base, routeFromAddress: "Liepāja, Lielā iela 1" }, NOW);
    expect(parsed.ok && parsed.value.routeFrom).toBe("Liepāja, Lielā iela 1");
    const { request, job } = toJob(riga);
    expect(classifyWaybillForAuto({ ...request, routeFrom: "RĪGA, CITA IELA" }, free)).toEqual({ standard: false, reason: "cits maršruts" });
    expect(classifyWaybillForAuto({ ...request, address: undefined }, free)).toEqual({ standard: false, reason: "cits maršruts" });
    for (const bad of [{ routeFrom: "RĪGA" }, { routeTo: "" }, { address: { kavId: "601" } }, { office: undefined }, { csddModel: { makeId: "1" } }]) {
      expect(localStandardCheck({ ...job, ...bad }, NOW.getTime()).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(autoWaybillReplaceEnabled({})).toBe(false);
  });
});

describe("katalogs un iemācītā tabula", () => {
  it("adrešu meklēšana bez garumzīmēm un pa līmeņiem", () => {
    expect(searchCsddAddresses(catalog, { q: "tukums rigas" })).toEqual([{ kavId: "501", text: "TUKUMA NOVADS, TUKUMS, RĪGAS IELA", sel: true, hasChildren: false, typeStreet: false }]);
    expect(searchCsddAddresses(catalog, { q: "riga" })[0]).toMatchObject({ kavId: "600", hasChildren: true });
    expect(searchCsddAddresses(catalog, { parentId: "" }).map((a) => a.text)).toEqual(["LIEPĀJA", "RĪGA", "TUKUMA NOVADS"]);
    expect(catalogAddress(catalog, { kavId: "501", houseNo: "75" })?.path).toEqual(["TUKUMA NOVADS", "TUKUMS", "RĪGAS IELA"]);
  });

  it("mācās tekstu un VIN; tas pats otrreiz neko nemaina; divi modeļi vienam tekstam paliek abi", () => {
    const ix40 = { makeId: "2", make: "BMW", modelId: "21", model: "IX XDRIVE40" };
    const ix50 = { ...ix40, modelId: "22", model: "IX XDRIVE50" };
    const one = learnCsddModel(learned, { text: "BMW ix40", vin: "WBY00000000000001", choice: ix40 })!;
    expect(select({ brandModel: "bmw IX 40" }, { learned: one })).toMatchObject({ ok: true, value: { csddModel: ix40 } });
    expect(learnCsddModel(one, { text: "BMW IX40", vin: "WBY00000000000001", choice: ix40 })).toBeNull();
    const two = learnCsddModel(one, { text: "BMW ix40", choice: ix50 })!;
    expect(select({ brandModel: "BMW ix40" }, { learned: two })).toMatchObject({ ok: false, status: 422, candidates: [ix40, ix50] });
    expect(parseCsddLearned(JSON.parse(JSON.stringify(two)))).toEqual(two);
  });
});
