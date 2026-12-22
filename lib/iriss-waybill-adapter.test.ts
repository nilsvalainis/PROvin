import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUTO_WAYBILL_PLATES } from "@/lib/iriss-waybill-auto";
import { scriptInput } from "@/scripts/iriss-ttr/waybill-worker-core.mjs";
import loginGuardMod from "@/scripts/iriss-ttr/csdd-login-guard.cjs";
import * as addressCore from "@/scripts/iriss-ttr/csdd-address-core.mjs";
import * as modelsCore from "@/scripts/iriss-ttr/csdd-models-core.mjs";
import * as csddCore from "@/scripts/iriss-ttr/csdd-waybills-core.mjs";
import {
  createLedger,
  formatRigaDate,
  isClickAllowed,
  parseJobInput,
  runAnnul,
  runStop,
  runRefill,
  runSave,
  runSync,
} from "@/scripts/iriss-ttr/waybill-scripts-core.mjs";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const adapterMod: any = require("../scripts/iriss-ttr/waybill-adapter.cjs");

type Opt = { value: string; text: string };
type Phase = "login" | "fill" | "save" | "pdf" | "annul";

/** CSDD pavadzīme reģistrā (imitācija). until - ms. */
type FakeWaybill = { no: string; plate: string; status: string; until: number; brand: string; vin?: string; id: string };
const HOUR = 3_600_000;
/** Noklusējumā: vēsture (beigusies) - CSDD sarakstā ir numuri, no kuriem sākt meklēt. */
const historyWaybills = (): FakeWaybill[] => [
  { no: "P02808", plate: "B193-7", status: "Beidzies", until: Date.now() - 50 * HOUR, brand: "TOYOTA COROLLA", id: "1557301" },
  { no: "P02809", plate: "B762-7", status: "Pārtraukts", until: Date.now() - 2 * HOUR, brand: "VOLVO XC60", id: "1557302" },
];
const cardText = (w: FakeWaybill) =>
  [
    `Pavadzīmes numurs: ${w.no}`,
    `Statuss: ${w.status}`,
    `Numura zīme: ${w.plate}`,
    `Marka, modelis: ${w.brand}`,
    w.vin ? `VIN: ${w.vin}` : "",
    `Izsniegta: ${formatRigaDate(new Date(w.until - 48 * HOUR).toISOString())}`,
    `Derīga līdz: ${formatRigaDate(new Date(w.until).toISOString())}`,
  ]
    .filter(Boolean)
    .join("\n");

/**
 * Meklēšanas lapa, kad numurs nav atrasts: laukā «Pavadzīmes numurs» paliek ierakstītais, un p1Card to pieliek tekstam
 * (02.-20.12 žurnāls: tāpēc katrs neesošs numurs «eksistēja», 24 pārbaudes katrā darbā).
 */
const searchPageText = (typed: string) => `Pavadzīmju meklēšana\nPavadzīmes numurs  ${typed} \nNumura zīme\nStatuss\nMeklēt`;

const IRISS_REPS: Opt[] = [
  { value: "", text: "" },
  { value: "1065584", text: "NILS VALAINIS" },
  { value: "77", text: "CITS CILVĒKS" },
];
const DZA_REPS: Opt[] = [
  { value: "", text: "" },
  { value: "505410", text: "TAIVO BATINS" },
  { value: "88", text: "LAINE DABIŅA" },
];
const MAKES: Opt[] = [
  { value: "", text: "" },
  { value: "13644", text: "AUDI" },
  // 19.11: CSDD sarakstā kā reģistrā - «VW», «MERCEDES BENZ» (akts GDZ00220 «VW ARTEON», 198-vklase forma).
  { value: "875", text: "VW" },
  { value: "900", text: "MERCEDES BENZ" },
  { value: "910", text: "BMW" },
];
const MODELS: Record<string, Opt[]> = {
  "875": [
    { value: "45036", text: "T-ROC" },
    { value: "45000", text: "GOLF" },
  ],
  "900": [
    { value: "4955", text: "E350" },
    { value: "4956", text: "E 220" },
  ],
  "910": [
    { value: "5100", text: "330" },
    { value: "5101", text: "330" },
  ],
};
/** Adrešu koks: Tukuma novads (324393) > TUKUMS > R > RĪGAS IELA > 7 > 75; RĪGA > BRĪVĪBAS GATVE; pagasts ar mājām pēc nosaukuma. */
const TREE: Record<string, [string, "setKavSel" | "expand", string][]> = {
  "324359": [["0O", "expand", "O"], ["0S", "expand", "S"], ["00324359D0", "expand", "Š"], ["0K", "expand", "K"]],
  "0O": [["9001", "setKavSel", "OSTAS IELA"], ["9002", "setKavSel", "OZOLU IELA"]],
  "0S": [["9003", "setKavSel", "SAULES IELA"]],
  "00324359D0": [["9004", "setKavSel", "ŠĶEDES IELA"]],
  "0K": [["9005", "setKavSel", "KRIŠJĀŅA BARONA IELA"], ["9006", "setKavSel", "KUNGU IELA"], ["9007", "setKavSel", "KUNGU LAUKUMS"]],
  "500": [["501", "expand", "H"]],
  "501": [["502", "setKavSel", '&quot;HERMAŅI 1&quot;']],
  "324393": [
    ["1001", "setKavSel", "TUKUMS"],
    ["1002", "setKavSel", "TALSI"],
  ],
  "1001": [
    ["2001", "expand", "R"],
    ["2002", "expand", "S"],
  ],
  "2001": [
    ["3001", "setKavSel", "RĪGAS IELA"],
    ["3002", "setKavSel", "RAIŅA IELA"],
  ],
  "3001": [["4001", "expand", "7"]],
  "4001": [
    ["345777", "setKavSel", "75"],
    ["345778", "setKavSel", "77"],
  ],
};
const treeHtml = (id: string) =>
  (TREE[id] || []).map(([i, fn, t]) => `<a class="lp" id="i01_a${i}" onclick="return ${fn}('i01',${i})" href="#" title="${t}">${t}</a>`).join("\n");

/** Ko CSDD ieraksta adreses laukā pēc mezgla izvēles (27. un 3ae8. ekrānuzņēmums). */
const ADDRESS_TEXT: Record<string, string> = {
  "3001": "TUKUMA NOVADS, TUKUMS, RĪGAS IELA",
  "345777": "TUKUMA NOVADS, TUKUMS, RĪGAS IELA 75",
  "700": "RĪGA, BRĪVĪBAS GATVE",
  "9001": "LIEPĀJA, OSTAS IELA",
  "9004": "LIEPĀJA, ŠĶEDES IELA",
  "500": "TUKUMA NOVADS, SMĀRDES PAGASTS",
  "502": 'TUKUMA NOVADS, SMĀRDES PAGASTS, "HERMAŅI 1"',
};

type Company = "iriss" | "dza";

/** CSDD TTR imitācija: atceras sesiju, formu, ex() izsaukumus un klikšķus (ar fāzi). */
function fakeCsdd(
  opts: {
    company?: Company;
    freePlates?: string[];
    acts?: string[];
    kiestChoice?: boolean;
    lra?: string[];
    saveText?: string;
    waybills?: FakeWaybill[];
    /** Saraksts (rep_lapv) rāda šīs rindas; noklusējumā visas reģistra pavadzīmes. */
    listRows?: string[];
    /** CSDD atsakās saglabāt (numurs aizņemts): kļūdas teksts, nav #lapv_id, nekas netiek izveidots. */
    saveRejects?: string;
    /** Saglabā, bet lapā numura nav (incidents 23.10): pavadzīme izveidota, #p1 bez numura. */
    saveHidesNumber?: boolean;
    /** Pēc Saglabāt pavadzīmju meklēšana nestrādā (pārbaude nav iespējama). */
    tlBrokenAfterSave?: boolean;
    /** Markas CSDD sarakstā (noklusējumā MAKES). */
    makes?: Opt[];
    /** «Saglabāt» izpildās, bet atbilde nepienāk (taimauts pēc klikšķa). */
    saveTimesOut?: boolean;
    /** CSDD adreses laukā ieraksta šo (nevis izvēlētā mezgla adresi). */
    addressText?: string;
  } = {},
) {
  const company = opts.company || "iriss";
  const s = {
    loggedIn: false,
    loginUser: "",
    choosingCompany: false,
    kiest: "",
    view: "login" as "login" | "main" | "lapv" | "acts" | "saved" | "tl" | "replist" | "card" | "notfound" | "parform" | "saveErr",
    waybills: opts.waybills ?? historyWaybills(),
    card: null as FakeWaybill | null,
    annulled: [] as string[],
    form: {} as Record<string, string>,
    exCalls: [] as string[],
    clicks: [] as { sel: string; why: string; phase: Phase }[],
    phase: "fill" as Phase,
    saves: 0,
    windowName: "",
    gets: [] as string[],
  };
  const free = opts.freePlates || (company === "iriss" ? ["B193-7", "B762-7"] : ["B192-7"]);
  const lra = opts.lra || (company === "iriss" ? ["2776"] : ["2894"]);
  const selectOpts = (sel: string): Opt[] => {
    if (sel === "select[name=kiest_id]") return [{ value: "5092", text: "DZINTARZEME AUTO" }, { value: "5281", text: "AUTOAPKOPE" }];
    if (s.view !== "lapv") return [];
    if (sel === "select[name=rn]") return [{ value: "", text: "" }, ...free.map((p) => ({ value: p, text: p }))];
    if (sel === "select[name=lra_id]") return lra.map((v) => ({ value: v, text: `vieta ${v}` }));
    if (sel === "select[name=gprs_id_kom_parstavis]") return company === "iriss" ? IRISS_REPS : DZA_REPS;
    if (sel === "#kmod_id") return opts.makes ?? MAKES;
    if (sel === "#kmod_id_mod") return s.form.__kmodLoaded ? MODELS[s.form.kmod_id] || [] : [];
    if (sel === "select[name=ans_kiest_id]") return [{ value: "24", text: "TUKUMS, Vilkājas iela 9A" }, { value: "1", text: "RĪGA, Sergeja Eizenšteina iela 6" }, { value: "", text: "" }];
    return [];
  };
  const nameOf = (sel: string) => (/name=(\w+)/.exec(sel) || /#(\w+)/.exec(sel) || [])[1] || sel;
  const h = {
    cfg: { startUrl: "https://ows.csdd.gov.lv:7775/" },
    ttrDir: "",
    log: () => {},
    setPhase: async (p: Phase) => {
      s.phase = p;
    },
    loc: (sel: string) => sel,
    safeClick: async () => {},
    csdd: csddCore,
    models: modelsCore,
    addresses: addressCore,
    noLogin: false,
  };
  const nextNo = () => {
    const max = Math.max(2809, ...s.waybills.map((w) => Number(w.no.slice(1))));
    return `P${String(max + 1).padStart(5, "0")}`;
  };
  const ops = {
    goto: async () => {
      s.view = s.loggedIn ? "main" : "login";
    },
    waitJx: async () => {},
    loginPage: async () => ({
      userField: s.view === "login",
      companyChoice: s.choosingCompany,
      passwordFields: 0,
      formInContent: false,
      err: "",
      p1: s.view === "login" ? "ievadiet lietotāja vārdu un paroli" : "Autorizācijas process ir izpildīts",
      menu: "",
      values: [],
    }),
    callEx: async (action: string, arg?: number | null, params?: string | null) => {
      s.exCalls.push(arg == null ? action : `${action}|${arg}|${params}`);
      if (action === "lapv" && params === "a=3") {
        s.view = "lapv";
        s.form = {};
      } else if (action === "lapv_kmod") s.form.__kmodLoaded = "1";
      else if (action === "rep_lapt_tl") s.view = "acts";
      else if (action === "tl") s.view = "tl";
      else if (action === "rep_lapv") s.view = "replist";
      else if (action === "lapv" && params === "a=2") {
        s.card = s.waybills.find((w) => w.no === s.form.lapv_num) ?? null;
        s.view = s.card ? "card" : "notfound";
      } else if (action === "lapv" && /^a=11&lapv_id=/.test(params || "")) {
        s.card = s.waybills.find((w) => `a=11&lapv_id=${w.id}` === params) ?? null;
        s.view = s.card ? "card" : "notfound";
      } else if (action === "lapv_par") {
        if (s.view !== "card" || !s.card) throw new Error("lapv_par bez kartītes");
        s.view = "parform";
      }
    },
    has: async (sel: string) => {
      if (sel === "#vards") return s.view === "login";
      if (sel === "select[name=kiest_id]") return s.choosingCompany;
      if (sel === "form[name=lapv_form]" || sel === "select[name=rn]" || sel === "#kmod_id" || sel === "#kmod_id_mod") return s.view === "lapv";
      if (sel === "#lapv_num") return s.view === "tl" && !(opts.tlBrokenAfterSave && s.saves > 0);
      return false;
    },
    fill: async (sel: string, v: string) => {
      if (sel === "#vards") s.loginUser = v;
      else if (sel !== "#parole") s.form[nameOf(sel)] = v;
    },
    select: async (sel: string, v: string) => {
      if (sel === "select[name=kiest_id]") s.kiest = v;
      else s.form[nameOf(sel)] = v;
    },
    options: async (sel: string) => selectOpts(sel),
    formValues: async () => {
      if (s.view !== "lapv") return null;
      const f = s.form;
      const txt = (sel: string, v: string) => selectOpts(sel).find((o) => o.value === v)?.text || "";
      return {
        ...f,
        kmod_id__text: txt("#kmod_id", f.kmod_id),
        kmod_id_mod__text: txt("#kmod_id_mod", f.kmod_id_mod),
        ans_kiest_id__text: txt("select[name=ans_kiest_id]", f.ans_kiest_id),
        __adr: opts.addressText ?? ADDRESS_TEXT[f.i01_kav_id] ?? "",
      };
    },
    setSelect: async (sel: string, v: string) => (selectOpts(sel).some((o) => o.value === v) ? (s.form[nameOf(sel)] = v) : ""),
    formTreeHtml: async () => treeHtml("324393"),
    value: async (sel: string) =>
      sel === "#lapv_id" && s.view === "saved" && !opts.saveHidesNumber ? "991122" : sel === "#lapv_id" && s.view === "card" && s.card ? s.card.id : "",
    p1Text: async () => {
      if (s.view === "saved") {
        if (opts.saveHidesNumber) return "Dati saglabāti";
        return opts.saveText ?? "Pavadzīme saglabāta\nPavadzīmes numurs: P02810\nStatuss: Derīgs";
      }
      if (s.view === "saveErr") return opts.saveRejects ?? "";
      if (s.view === "card" && s.card) return cardText(s.card);
      if (s.view === "parform" && s.card) return `Pavadzīmes ${s.card.no} pārtraukšana\nIemesls:`;
      if (s.view === "notfound") return "Nekas nav atrasts";
      return "";
    },
    p1Rows: async () => {
      if (s.view === "acts") return ["Nr. VIN Marka", ...(opts.acts || [])];
      if (s.view === "replist") return ["Numurs Numura zīme Marka Statuss", ...(opts.listRows ?? s.waybills.map((w) => `${w.no} ${w.plate} ${w.brand} ${w.status}`))];
      return [];
    },
    p1Onclicks: async () => [] as { oc: string; t: string }[],
    // Kartīte ar lauku vērtībām (imitācijā teksts jau satur vērtības).
    p1Card: async () => (s.view === "card" && s.card ? cardText(s.card) : s.view === "notfound" ? searchPageText(s.form.lapv_num) : ""),
    windowName: async () => s.windowName,
    setWindowName: async (n: string) => {
      s.windowName = n;
    },
    setKavSel: async (id: string | number) => {
      s.form.i01_kav_id = String(id);
    },
    httpGet: async (url: string) => {
      s.gets.push(url);
      const id = /[?&]id=(\w+)/.exec(url)?.[1] || "";
      if (/pdf=lapv/.test(url)) return { status: 200, text: async () => "", body: async () => Buffer.from("%PDF-1.4 test") };
      return { status: 200, text: async () => treeHtml(id), body: async () => Buffer.from("") };
    },
    click: async (sel: string, why: string) => {
      s.clicks.push({ sel, why, phase: s.phase });
      // Tas pats lēmums, ko driver safeClick pieņem pēc elementa nozīmes.
      const el =
        why === "save"
          ? { text: "Saglabāt" }
          : why === "annul"
            ? { text: "Pārtraukt!" }
            : { text: why === "company" ? "Turpināt" : "Ienākt", name: "submit" };
      if (!isClickAllowed(el, s.phase).allowed) throw new Error(`klikšķis aizliegts: ${why}`);
      if (why === "login") {
        s.loggedIn = true;
        if (opts.kiestChoice ?? company === "dza") s.choosingCompany = true;
        s.view = "main";
      } else if (why === "company") {
        s.choosingCompany = false;
      } else if (why === "save") {
        s.saves += 1;
        if (opts.saveRejects) {
          s.view = "saveErr";
          return;
        }
        s.view = "saved";
        s.waybills.push({
          no: opts.saveHidesNumber ? nextNo() : "P02810",
          plate: s.form.rn,
          status: "Derīgs",
          until: Date.now() + Number(s.form.der_stundas || 1) * HOUR,
          brand: "VOLKSWAGEN T-ROC",
          id: "991122",
        });
        if (opts.saveTimesOut) throw new Error("Timeout 30000ms exceeded");
      } else if (why === "annul") {
        if (s.view !== "parform" || !s.card) throw new Error("Pārtraukt! bez formas");
        s.card.status = "Pārtraukts";
        s.annulled.push(s.card.no);
        s.view = "card";
      }
    },
  };
  return { s, h, ops };
}

const iriss = {
  id: "wbr_abc123",
  vehicle: { plate: "B193-7", brandModel: "VW T-ROC", vin: "WVGZZZA1ZKV000001" },
  auto: { ...AUTO_WAYBILL_PLATES["B193-7"] },
  routeFrom: "Tukums, Rīgas iela",
  routeTo: "Tukuma CSDD",
  validFrom: "2026-10-22T10:00:00.000Z",
  validUntil: "2026-10-24T10:00:00.000Z",
  validHours: 48,
};
const dza = { ...iriss, id: "wbr_dza1", vehicle: { plate: "B192-7", brandModel: "MB E350", vin: "" }, auto: { ...AUTO_WAYBILL_PLATES["B192-7"] } };

let dir: string;
/** Drošinātājs un piekļuve tikai testa mapē (nekad /var/lib vai /etc). */
const guardEnv = () => ({ CSDD_LOGIN_GUARD_DIR: path.join(dir, "guard"), CSDD_CREDENTIALS_DIR: path.join(dir, "etc") });
let prevEnv: NodeJS.ProcessEnv;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-adapter-"));
  fs.writeFileSync(path.join(dir, "creds"), "iriss-user\niriss-pass\n");
  for (const a of ["IRISS", "DZA"]) loginGuardMod.createLoginGuard({ env: guardEnv() }).allowOnce(a);
  fs.writeFileSync(path.join(dir, "dza.env"), "CSDD_USER=dza-user\nCSDD_PASS=dza-pass\n");
  prevEnv = { ...process.env };
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  process.env = prevEnv;
});

/** Adapteris + CSDD imitācija -> draiveris core runRefill/runSave (kā waybill-driver.mjs ar adapteri). */
function setup(fake: ReturnType<typeof fakeCsdd>, env: Record<string, string> = {}) {
  fake.h.ttrDir = dir;
  const a = adapterMod.createAdapter(() => fake.ops, { env: { ...guardEnv(), CSDD_TTR_ENV_FILE_DZA: path.join(dir, "dza.env"), ...env } });
  const page = {};
  return {
    open: (i: unknown) => a.open(page, i, fake.h),
    findActiveWaybill: (i: unknown) => a.findActiveWaybill(page, i, fake.h),
    openFromTradeAct: (i: unknown) => a.openFromTradeAct(page, i, fake.h),
    openNewWaybill: (i: unknown) => a.openNewWaybill(page, i, fake.h),
    fillForm: (v: unknown) => a.fillForm(page, v, fake.h),
    readForm: () => a.readForm(page, fake.h),
    formMode: () => a.formMode(page, fake.h),
    clickSave: async () => {
      await fake.h.setPhase("save");
      await a.clickSave(page, fake.h);
      await fake.h.setPhase("pdf");
    },
    readWaybillNo: () => a.readWaybillNo(page, fake.h),
    verifySavedWaybill: (i: unknown) => a.verifySavedWaybill(page, i, fake.h),
    readActiveWaybills: (q: unknown) => a.readActiveWaybills(page, q, fake.h),
    annulWaybill: async (q: unknown) => a.annulWaybill(page, q, fake.h),
    stopWaybill: async (q: unknown) => a.stopWaybill(page, q, fake.h),
    preflightNew: (i: unknown) => a.preflightNew?.(page, i, fake.h),
    downloadPdf: (n: string) => a.downloadPdf(page, n, fake.h),
    close: async () => {},
  };
}

const input = (job: typeof iriss) => parseJobInput(JSON.stringify(scriptInput(job)));
const ledger = () => createLedger(path.join(dir, "state"));
/** Kā runCli: kļūda no draivera -> {ok:false, error}. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const refill = (args: any) =>
  runRefill(args).catch((e: Error) => ({ ok: false as const, error: e.message, fields: undefined }));
const onlyAllowedEx = (calls: string[]) => calls.every((c) => adapterMod.exAllowed(c));

describe("waybill-adapter: ĪRISS jauna standarta pavadzīme", () => {
  it("worker ievade ar ctx 'ctx1'/'ctx2' tiek pieņemta", () => {
    expect(input(iriss).ctx).toBe(1);
    expect(input(dza).ctx).toBe(2);
  });

  it("refill aizpilda kā Aivara skripts un nespiež Saglabāt", async () => {
    const fake = fakeCsdd();
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: true, fields: { plate: "B1937", validHours: 48 } });
    expect(fake.s.form).toMatchObject({
      der_stundas: "48",
      lra_id: "2776",
      rn: "B193-7",
      gprs_id_kom_parstavis: "1065584",
      kmod_id: "875",
      kmod_id_mod: "45036",
      i01_kav_id: "345777",
      ans_kiest_id: "24",
    });
    expect(fake.s.form.mn_m1).toBeUndefined();
    expect(fake.s.loginUser).toBe("iriss-user");
    expect(fake.s.saves).toBe(0);
    expect(fake.s.clicks.map((c) => `${c.why}:${c.phase}`)).toEqual(["login:login"]);
    expect(onlyAllowedEx(fake.s.exCalls)).toBe(true);
    expect(fake.s.exCalls).toContain("lapv|0|a=3");
  });

  it("save: viens Saglabāt klikšķis, numurs no CSDD un PDF; atkārtots save neko nespiež", async () => {
    const fake = fakeCsdd();
    const l = ledger();
    const driver = setup(fake);
    await refill({ input: input(iriss), ledger: l, driver });
    const saved = await runSave({ input: input(iriss), ledger: l, driver });
    expect(saved).toMatchObject({ ok: true, waybillNo: "P02810", pdfPath: expect.stringMatching(/^pdf\/wbr_abc123-P02810\.pdf$/) });
    expect(fs.readFileSync(path.join(dir, saved.pdfPath)).subarray(0, 4).toString()).toBe("%PDF");
    expect(fake.s.saves).toBe(1);
    expect(fake.s.clicks.filter((c) => c.why === "save").map((c) => c.phase)).toEqual(["save"]);
    const again = await runSave({ input: input(iriss), ledger: l, driver });
    expect(again).toMatchObject({ ok: true, waybillNo: "P02810", repeated: true });
    expect(fake.s.saves).toBe(1);
    expect(onlyAllowedEx(fake.s.exCalls)).toBe(true);
  });

  it("ja mājas 75 kokā nav, izvēlas ielu un ieraksta māju", async () => {
    const saved = TREE["4001"];
    TREE["4001"] = [["345778", "setKavSel", "77"]];
    try {
      const fake = fakeCsdd();
      const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
      expect(out.ok).toBe(true);
      expect(fake.s.form).toMatchObject({ i01_kav_id: "3001", mn_m1: "75" });
    } finally {
      TREE["4001"] = saved;
    }
  });

  it("numurs nav izvēlams (aizņemts) -> kļūda, nekas netiek pārtraukts", async () => {
    const fake = fakeCsdd({ freePlates: ["B762-7"] });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("nav izvēlams") });
    expect(fake.s.saves).toBe(0);
    expect(onlyAllowedEx(fake.s.exCalls)).toBe(true);
  });

  it("VIN tirdzniecības aktā -> Aivaram, pavadzīme netiek veidota", async () => {
    const fake = fakeCsdd({ acts: ["GDZ00310 WVGZZZA1ZKV000001 VOLKSWAGEN T-ROC"] });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("tirdzniecības aktā") });
    expect(fake.s.form.rn).toBeUndefined();
  });

  it("neviennozīmīgs vai nezināms modelis -> kļūda pirms Saglabāt", async () => {
    for (const brandModel of ["BMW 330", "VW PASSAT", "TESLA MODEL 3"]) {
      const fake = fakeCsdd();
      const job = { ...iriss, vehicle: { ...iriss.vehicle, brandModel } };
      const out = await runSave({ input: input(job), ledger: ledger(), driver: setup(fake) });
      expect(out.ok).toBe(false);
      expect(fake.s.saves).toBe(0);
    }
  });

  it("nestandarta maršruts -> kļūda", async () => {
    const fake = fakeCsdd();
    const job = { ...iriss, routeFrom: "Rīga, Brīvības gatve 275" };
    const out = await refill({ input: input(job), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("maršruts") });
  });

  it("numurs, kas nav ĪRISS numurs, ar ctx1 tiek atteikts", async () => {
    const fake = fakeCsdd();
    const job = { ...iriss, vehicle: { ...iriss.vehicle, plate: "B192-7" } };
    const out = await refill({ input: input(job), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("nav ĪRISS") });
  });
});

describe("waybill-adapter: DZA (kiest_id 5092, lra 2894)", () => {
  it("pieslēdzas ar CSDD_TTR_ENV_FILE_DZA, izvēlas firmu 5092 pieslēgšanās fāzē un aizpilda", async () => {
    const fake = fakeCsdd({ company: "dza" });
    const out = await refill({ input: input(dza), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: true, fields: { plate: "B1927", validHours: 48 } });
    expect(fake.s.loginUser).toBe("dza-user");
    expect(fake.s.kiest).toBe("5092");
    expect(fake.s.clicks.map((c) => `${c.why}:${c.phase}`)).toEqual(["login:login", "company:login"]);
    expect(fake.s.form).toMatchObject({ lra_id: "2894", rn: "B192-7", gprs_id_kom_parstavis: "505410", kmod_id: "900", kmod_id_mod: "4955" });
    // Bez VIN akti tiek pārbaudīti pēc modeļa (tikai lasīšana).
    // Vispirms tikai lasa CSDD pavadzīmju sarakstu/kartītes (numura statuss), tad forma.
    expect(fake.s.exCalls[0]).toBe("rep_lapv");
    expect(fake.s.exCalls).toContain("lapv|0|a=3");
    expect(fake.s.exCalls).toContain("rep_lapt_tl");
  });

  it("DZA sesija ar ĪRISS tirdzniecības vietu (nepareiza firma) -> kļūda", async () => {
    const fake = fakeCsdd({ company: "dza", lra: ["2776"] });
    const out = await runSave({ input: input(dza), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("nepareiza firma") });
    expect(fake.s.saves).toBe(0);
  });

  it("bez DZA piekļuves -> kļūda pirms pieslēgšanās", async () => {
    const fake = fakeCsdd({ company: "dza" });
    const out = await refill({ input: input(dza), ledger: ledger(), driver: setup(fake, { CSDD_TTR_ENV_FILE_DZA: path.join(dir, "nav.env") }) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("CSDD_TTR_ENV_FILE_DZA") });
    expect(fake.s.clicks).toEqual([]);
  });

  it("ĪRISS sesijā negaidīta firmas izvēle -> kļūda", async () => {
    const fake = fakeCsdd({ kiestChoice: true });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("negaidīta firmas izvēle") });
  });
});

describe("waybill-adapter: drošība", () => {
  it("lapā atļautas tikai jaunas pavadzīmes un lasīšanas darbības; lapv_par (pārtraukt) - nekad ārpus annulWaybill", () => {
    expect([...adapterMod.ALLOWED_EX].sort()).toEqual(["gjps", "lapv_kmod", "lapv|0|a=3", "rep_lapt_tl", "rep_lapv", "rep_lapv|1|", "tl"]);
    expect(adapterMod.exAllowed("lapv|0|a=2")).toBe(true);
    expect(adapterMod.exAllowed("lapv|0|a=11&lapv_id=1557192")).toBe(true);
    for (const k of ["lapv_par", "lapv|0|a=4", "lapv|0|a=11&lapv_id=1;x", "lapv_par|0|", "tl|1|"]) expect(adapterMod.exAllowed(k)).toBe(false);
  });

  it("Saglabāt pēc klikšķa bez numura un CSDD nevar pārbaudīt: lock paliek, otrreiz nespiež", async () => {
    const fake = fakeCsdd({ saveText: "Kļūda", tlBrokenAfterSave: true });
    const l = ledger();
    const driver = setup(fake);
    const first = await runSave({ input: input(iriss), ledger: l, driver });
    expect(first).toMatchObject({ ok: false, error: expect.stringContaining("pārbaudi CSDD") });
    const second = await runSave({ input: input(iriss), ledger: l, driver });
    expect(second.ok).toBe(false);
    expect(fake.s.saves).toBe(1);
  });

  it("piekļuves faili: KEY=VALUE un Aivara divu rindu formāts", () => {
    expect(adapterMod.readCredentialFile(path.join(dir, "dza.env"))).toEqual({ user: "dza-user", pass: "dza-pass" });
    expect(adapterMod.readCredentialFile(path.join(dir, "creds"))).toEqual({ user: "iriss-user", pass: "iriss-pass" });
    expect(adapterMod.readCredentialFile(path.join(dir, "nav"))).toBeNull();
  });
});

describe("waybill-adapter: pieņemts auto (akts -> Noformēt pavadzīmi), tikai laiks + pārstāvis", () => {
  const VIN = "WVGZZZA1ZKV000001";
  const act = { ...iriss, tradeAct: true, representative: "Nils Valainis", auto: { ...iriss.auto, flow: "tradeAct" } };

  /** Imitācijai pievieno akta sarakstu, akta skatu un akta pavadzīmes formu (lapt_id + laukus, ko forma rāda). */
  function withActs(fake: ReturnType<typeof fakeCsdd>, actForm: Record<string, string> = {}) {
    let viewAct = "";
    const callEx = fake.ops.callEx;
    fake.ops.callEx = async (action: string, arg?: number | null, params?: string | null) => {
      await callEx(action, arg, params);
      const m = /^a=11&lapt_id=(\d+)$/.exec(params || "");
      if (action === "lapt" && m) viewAct = m[1] ?? "";
      if (action === "lapv" && params === "a=0") {
        fake.s.view = "lapv";
        fake.s.form = { lapt_id: viewAct, ...actForm };
      }
    };
    const p1Text = fake.ops.p1Text;
    Object.assign(fake.ops, {
      actRows: async () => (fake.s.view === "acts" ? [{ oc: "ex('lapt',0,'a=11&lapt_id=555')", t: `GDZ00310 ${VIN} VOLKSWAGEN T-ROC` }] : []),
      p1Text: async () => (viewAct && fake.s.view !== "saved" && fake.s.view !== "lapv" ? "Akta numurs: GDZ00310\nStatuss: Derīgs" : p1Text()),
    });
    return fake;
  }

  for (const validHours of [1, 12, 48, 36]) {
    it(`${validHours} h: aizpilda tikai laiku, numuru, vietu un pārstāvi; maršrutu neaiztiek; Saglabāt nespiež`, async () => {
      const fake = withActs(fakeCsdd());
      const job = {
        ...act,
        validHours,
        validUntil: new Date(Date.parse(act.validFrom) + validHours * 3_600_000).toISOString(),
      };
      const inp = input(job);
      expect(inp).toMatchObject({ flow: "tradeAct", routeFrom: "", routeTo: "", validHours });
      const out = await refill({ input: inp, ledger: ledger(), driver: setup(fake) });
      expect(out).toMatchObject({ ok: true, fields: { plate: "B1937", validHours } });
      expect(fake.s.form).toMatchObject({ lapt_id: "555", der_stundas: String(validHours), rn: "B193-7", gprs_id_kom_parstavis: "1065584" });
      expect(fake.s.form.i01_kav_id).toBeUndefined();
      expect(fake.s.form.kmod_id).toBeUndefined();
      expect(fake.s.saves).toBe(0);
      // lapv a=3 tikai lasa, vai numurs brīvs; pavadzīme tiek noformēta no akta (lapv a=0).
      expect(fake.s.exCalls).toContain("lapv|0|a=0");
    });
  }

  it("akta forma prasa tukšu adresi -> kļūda pirms Saglabāt (Aivaram), fiksēts maršruts netiek likts", async () => {
    const fake = withActs(fakeCsdd(), { i01_kav_id: "" });
    const out = await runSave({ input: input(act), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("prasa adresi") });
    expect(fake.s.form.i01_kav_id).toBe("");
    expect(fake.s.saves).toBe(0);
  });

  it("akts nav atrasts -> kļūda, jauna pavadzīme akta vietā netiek veidota", async () => {
    const fake = fakeCsdd();
    Object.assign(fake.ops, { actRows: async () => [] });
    const out = await refill({ input: input(act), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("akts") });
    expect(fake.s.form.rn).toBeUndefined();
    expect(fake.s.exCalls).not.toContain("lapv|0|a=0");
    expect(fake.s.saves).toBe(0);
  });
});

describe("j10: numura statuss no CSDD reģistra (incidents 23.10, B193-7 + P02812)", () => {
  const p02812 = (status = "Derīgs"): FakeWaybill => ({
    no: "P02812",
    plate: "B193-7",
    status,
    until: Date.now() + 40 * HOUR,
    brand: "MERCEDES-BENZ ML 350",
    id: "1557400",
  });

  it("ar roku izrakstīta P02812: B193-7 formā izvēlams, bet CSDD kartīte to atrod -> aizņemts, forma netiek pildīta", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), p02812()] });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, busy: { waybillNo: "P02812" } });
    expect(fake.s.form.rn).toBeUndefined();
    expect(fake.s.saves).toBe(0);
    expect(onlyAllowedEx(fake.s.exCalls)).toBe(true);
  });

  it("P02812 nav sarakstā (rep_lapv), bet ir nākamais numurs pēc zināmā -> to atrod pēc kārtas (probe)", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), p02812()], listRows: ["P02808 B193-7 TOYOTA COROLLA Beidzies"] });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, busy: { waybillNo: "P02812" } });
  });

  it("CSDD sarakstos nav neviena numura un nav zināmo -> nevar nolasīt -> kļūda pirms formas (Aivaram)", async () => {
    const fake = fakeCsdd({ waybills: [], listRows: [] });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("nevarēja nolasīt") });
    expect(fake.s.form.rn).toBeUndefined();
  });

  it("beigusies vai pārtraukta pavadzīme numuru neaizņem", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), p02812("Pārtraukts")] });
    const out = await refill({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(out.ok).toBe(true);
  });

  it("sync.js: visu firmas numuru aktīvās pavadzīmes (tikai lasa)", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), p02812()] });
    const res = await runSync({
      input: { jobId: "sync-1", ctx: 1, plates: ["B193-7", "B762-7"], known: [], plate: "B193-7", brandModel: "-", flow: "new", representative: "" },
      driver: setup(fake),
    });
    expect(res).toMatchObject({ ok: true, platesChecked: ["B193-7", "B762-7"], maxNumber: "P02812" });
    expect(res.plates["B193-7"]).toEqual([expect.objectContaining({ waybillNo: "P02812", brandModel: "MERCEDES-BENZ ML 350" })]);
    expect(res.plates["B762-7"]).toEqual([]);
    expect(fake.s.saves).toBe(0);
    expect(fake.s.annulled).toEqual([]);
    expect(onlyAllowedEx(fake.s.exCalls)).toBe(true);
  });
});

describe("j10: droša numura nolasīšana pēc Saglabāt", () => {
  it("lapā numura nav, bet CSDD pavadzīme izveidota -> numurs no CSDD kartītes (nav viltus 'kļūda pēc Saglabāt')", async () => {
    const fake = fakeCsdd({ saveHidesNumber: true });
    const l = ledger();
    const saved = await runSave({ input: input(iriss), ledger: l, driver: setup(fake) });
    expect(saved).toMatchObject({ ok: true, waybillNo: "P02810" });
    expect(fake.s.saves).toBe(1);
    expect(l.read(iriss.id)).toMatchObject({ state: "saved", waybillNo: "P02810" });
  });

  it("CSDD atsaka (numurs aizņemts): skaidrs 'nav izveidota' ar CSDD tekstu; atkārtots mēģinājums vispirms lasa CSDD", async () => {
    const fake = fakeCsdd({ saveRejects: "Kļūda: numura zīme B193-7 jau tiek izmantota pavadzīmē P02812" });
    const l = ledger();
    const driver = setup(fake);
    const first = await runSave({ input: input(iriss), ledger: l, driver });
    expect(first).toMatchObject({ ok: false, notCreated: true, error: expect.stringContaining("jau tiek izmantota") });
    expect(first.error).not.toContain("pārbaudi CSDD");
    // Pierādīti nav izveidota: «Atkārtot» drīkst (22.12), bet, ja numurs tikmēr aizņemts, Saglabāt nespiež.
    fake.s.waybills.push({ no: "P02810", plate: "B193-7", status: "Derīgs", until: Date.now() + HOUR, brand: "VW GOLF", id: "77" });
    const second = await runSave({ input: input(iriss), ledger: l, driver });
    expect(second).toMatchObject({ ok: false, error: expect.stringContaining("P02810") });
    expect(fake.s.saves).toBe(1);
  });
});

describe("j10: anulēt iepriekšējo un izveidot jaunu (tikai imitācija, live netiek palaists)", () => {
  const active = (no: string, plate = "B193-7"): FakeWaybill => ({ no, plate, status: "Derīgs", until: Date.now() + 30 * HOUR, brand: "MB ML350", id: `9${no.slice(1)}` });
  const replaceInput = (no: string) => parseJobInput(JSON.stringify({ ...scriptInput(iriss), replaceWaybillNo: no }));

  it("pārtrauc TIKAI apstiprināto pavadzīmi: kartīte -> lapv_par -> 'Pārtraukt!' (annul fāzē) -> vairs nav Derīga", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), active("P02812")] });
    const l = ledger();
    const res = await runAnnul({ input: replaceInput("P02812"), ledger: l, driver: setup(fake) });
    expect(res).toMatchObject({ ok: true, waybillNo: "P02812" });
    expect(fake.s.annulled).toEqual(["P02812"]);
    expect(fake.s.clicks.filter((c) => c.why === "annul").map((c) => c.phase)).toEqual(["annul"]);
    expect(fake.s.exCalls.filter((c) => c === "lapv_par")).toHaveLength(1);
    expect(fake.s.phase).toBe("fill");
    expect(fake.s.saves).toBe(0);
    // Atkārtojums: neko vairs nespiež.
    const again = await runAnnul({ input: replaceInput("P02812"), ledger: l, driver: setup(fake) });
    expect(again).toMatchObject({ ok: true, repeated: true });
    expect(fake.s.annulled).toEqual(["P02812"]);
  });

  it("20.11 stop.js: tas pats «Pārtraukt» solis (lapv_par -> 'Pārtraukt!'), bez annul.js", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), active("P02812")] });
    const res = await runStop({ input: replaceInput("P02812"), ledger: ledger(), driver: setup(fake) });
    expect(res).toMatchObject({ ok: true, waybillNo: "P02812" });
    expect(fake.s.annulled).toEqual(["P02812"]);
    expect(fake.s.exCalls.filter((c) => c === "lapv_par")).toHaveLength(1);
    expect(fake.s.clicks.filter((c) => c.why === "annul").map((c) => c.phase)).toEqual(["annul"]);
    expect(fake.s.saves).toBe(0);
  });

  it("20.11 stop.js: vecā pavadzīme uz citas numurzīmes -> neko nepārtrauc", async () => {
    const other = fakeCsdd({ waybills: [...historyWaybills(), active("P02812", "B762-7")] });
    expect(await runStop({ input: replaceInput("P02812"), ledger: ledger(), driver: setup(other) })).toMatchObject({
      ok: false,
      error: expect.stringContaining("neko nepārtraucu"),
    });
    expect(other.s.exCalls).not.toContain("lapv_par");
  });

  it("pavadzīme uz cita numura vai nav atrasta -> neko nepārtrauc (nav lapv_par)", async () => {
    for (const waybills of [[...historyWaybills(), active("P02812", "B762-7")], historyWaybills()]) {
      const fake = fakeCsdd({ waybills });
      const res = await runAnnul({ input: replaceInput("P02812"), ledger: ledger(), driver: setup(fake) });
      expect(res).toMatchObject({ ok: false, error: expect.stringContaining("neko nepārtraucu") });
      expect(fake.s.exCalls).not.toContain("lapv_par");
      expect(fake.s.annulled).toEqual([]);
    }
  });

  it("jau nav Derīga -> neko nespiež", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), { ...active("P02812"), status: "Beidzies" }] });
    const res = await runAnnul({ input: replaceInput("P02812"), ledger: ledger(), driver: setup(fake) });
    expect(res).toMatchObject({ ok: true, already: true });
    expect(fake.s.exCalls).not.toContain("lapv_par");
  });

  it("bez apstiprinātā numura annul neko nedara; ārpus annul fāzes 'Pārtraukt!' nekad nav atļauts", async () => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), active("P02812")] });
    const res = await runAnnul({ input: input(iriss), ledger: ledger(), driver: setup(fake) });
    expect(res.ok).toBe(false);
    expect(fake.s.exCalls).toEqual([]);
    for (const phase of ["login", "fill", "save", "pdf"] as const) expect(isClickAllowed({ text: "Pārtraukt!" }, phase).allowed).toBe(false);
    expect(isClickAllowed({ text: "Pārtraukt!" }, "annul").allowed).toBe(true);
    for (const text of ["Saglabāt", "Dzēst", "Anulēt aktu", "Turpināt"]) expect(isClickAllowed({ text }, "annul").allowed).toBe(false);
  });
});

describe("22.12: pēc Saglabāt trīs rezultāti - izveidota / pierādīti nav / nezināms", () => {
  const save = async (fake: ReturnType<typeof fakeCsdd>, l = ledger()) => ({
    l,
    out: await runSave({ input: input(iriss), ledger: l, driver: setup(fake) }),
  });

  it("neesošs numurs meklēšanas lapā nav pavadzīme: lielākais numurs ir īstais, pārbaudes 3, nevis 24", async () => {
    const fake = fakeCsdd();
    const res = await runSync({
      input: { jobId: "sync-1", ctx: 1, plates: ["B193-7", "B762-7"], known: [], plate: "B193-7", brandModel: "-", flow: "new", representative: "" },
      driver: setup(fake),
    });
    expect(res).toMatchObject({ ok: true, maxNumber: "P02809" });
    expect(fake.s.exCalls.filter((c) => c === "lapv|0|a=2").length).toBeLessThanOrEqual(5);
  });

  it("CSDD atsaka un pārbaude to apstiprina -> pierādīti nav", async () => {
    const { out } = await save(fakeCsdd({ saveRejects: "Kļūda: numura zīme jau tiek izmantota" }));
    expect(out).toMatchObject({ ok: false, outcome: "not_created" });
  });

  it("bez CSDD atteikuma teksta neatrasta pavadzīme ir nezināms, nevis «nav»", async () => {
    const { out } = await save(fakeCsdd({ saveRejects: "Lūdzu, uzgaidiet" }));
    expect(out).toMatchObject({ ok: false, outcome: "unknown" });
    expect(out.error).not.toMatch(/nav izveidota|jaunas pavadzīmes nav/i);
  });

  it("meklēšana pēc Saglabāt neatrod pat zināmu numuru -> nezināms", async () => {
    const fake = fakeCsdd({ saveRejects: "Kļūda: nevar saglabāt" });
    const callEx = fake.ops.callEx;
    fake.ops.callEx = async (action: string, arg?: number | null, params?: string | null) => {
      await callEx(action, arg, params);
      if (fake.s.saves && action === "lapv" && params === "a=2") {
        fake.s.view = "notfound";
        fake.s.card = null;
      }
    };
    expect((await save(fake)).out).toMatchObject({ ok: false, outcome: "unknown" });
  });

  it("taimauts pēc klikšķa, bet pavadzīme ir CSDD -> izveidota ar īsto numuru, Saglabāt vienreiz", async () => {
    const fake = fakeCsdd({ saveTimesOut: true });
    const { l, out } = await save(fake);
    expect(out).toMatchObject({ ok: true, waybillNo: "P02810" });
    expect(await runSave({ input: input(iriss), ledger: l, driver: setup(fake) })).toMatchObject({ ok: true, repeated: true });
    expect(fake.s.saves).toBe(1);
  });

  it("taimauts pēc klikšķa un pavadzīmi neatrod -> nezināms (arī ar kļūdas tekstu)", async () => {
    const fake = fakeCsdd({ saveTimesOut: true, tlBrokenAfterSave: true });
    const { l, out } = await save(fake);
    expect(out).toMatchObject({ ok: false, outcome: "unknown" });
    expect(await runSave({ input: input(iriss), ledger: l, driver: setup(fake) })).toMatchObject({ ok: false, outcome: "unknown" });
    expect(fake.s.saves).toBe(1);
  });
});

describe("22.12: Mercedes jaunajām pavadzīmēm (#1052 regresija)", () => {
  /** CSDD sarakstā ir gan «MERCEDES BENZ», gan «MERCEDES» (žurnāls 20.12: «marka neviennozīmīga: MERCEDES-BENZ»). */
  const makes = [...MAKES, { value: "901", text: "MERCEDES" }];
  const mb = (brandModel: string) => ({ ...iriss, vehicle: { ...iriss.vehicle, brandModel } });

  for (const bm of ["Mercedes-Benz E350", "MB E350", "Mercedes E350 CDI"]) {
    it(`${bm}: izvēlas «MERCEDES BENZ» E350, forma sakrīt, izraksta`, async () => {
      const fake = fakeCsdd({ makes });
      const out = await runSave({ input: input(mb(bm)), ledger: ledger(), driver: setup(fake) });
      expect(out).toMatchObject({ ok: true, waybillNo: "P02810" });
      expect(fake.s.form).toMatchObject({ kmod_id: "900", kmod_id_mod: "4955" });
    });
  }

  it("formā cits modelis vai marka nekad nesakrīt ar darbu (arī, ja marka tā pati)", async () => {
    const fake = fakeCsdd({ makes });
    const driver = setup(fake);
    const wrong = { ...driver, fillForm: async (v: unknown) => {
      await driver.fillForm(v);
      fake.s.form.kmod_id_mod = "4956";
    } };
    const out = await runSave({ input: input(mb("Mercedes Benz E350")), ledger: ledger(), driver: wrong });
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("brandModel"), outcome: "not_created" });
    expect(fake.s.saves).toBe(0);
  });
});

describe("22.12: aizstāšana - visu jauno pārbauda PIRMS vecās «Pārtraukt»", () => {
  const old = (): FakeWaybill => ({ no: "P02812", plate: "B193-7", status: "Derīgs", until: Date.now() + 30 * HOUR, brand: "VW GOLF", id: "902812" });
  const stop = (over: object, fakeOpts: Parameters<typeof fakeCsdd>[0] = {}) => {
    const fake = fakeCsdd({ waybills: [...historyWaybills(), old()], freePlates: ["B762-7"], ...fakeOpts });
    const inp = parseJobInput(JSON.stringify({ ...scriptInput({ ...iriss, ...over }), replaceWaybillNo: "P02812" }));
    return { fake, run: () => runStop({ input: inp, ledger: ledger(), driver: setup(fake) }) };
  };

  it("nezināms modelis, marka, maršruts, pārstāvja vai vietas trūkums -> vecā paliek spēkā", async () => {
    const cases: [object, Parameters<typeof fakeCsdd>[0]][] = [
      [{ vehicle: { ...iriss.vehicle, brandModel: "VW PASSAT" } }, {}],
      [{ vehicle: { ...iriss.vehicle, brandModel: "TESLA MODEL 3" } }, {}],
      [{ routeFrom: "Rīga" }, {}],
      [{}, { lra: ["1"] }],
      [{}, { acts: ["GDZ00310 WVGZZZA1ZKV000001 VOLKSWAGEN T-ROC"] }],
    ];
    for (const [over, fakeOpts] of cases) {
      const { fake, run } = stop(over, fakeOpts);
      expect(await run()).toMatchObject({ ok: false, nothingStopped: true });
      expect(fake.s.annulled).toEqual([]);
      expect(fake.s.exCalls).not.toContain("lapv_par");
    }
  });

  it("viss atrasts -> pārtrauc tikai veco, jauno nesaglabā", async () => {
    const { fake, run } = stop({});
    expect(await run()).toMatchObject({ ok: true, waybillNo: "P02812" });
    expect(fake.s.annulled).toEqual(["P02812"]);
    expect(fake.s.saves).toBe(0);
  });
});

describe("22.12: jebkurš auto, jebkura adrese (izvēle no CSDD kataloga)", () => {
  const rigaAddress = { kavId: "700", path: ["RĪGA", "BRĪVĪBAS GATVE"], houseName: "", houseNo: "275" };
  const farm = { kavId: "500", path: ["TUKUMA NOVADS", "SMĀRDES PAGASTS"], houseName: "Hermaņi", houseNo: "1" };
  const rigaOffice = { id: "1", name: "RĪGA, Sergeja Eizenšteina iela 6" };
  const none = { id: "", name: "" };
  const withRoute = (address: object, office: { id: string; name: string } = none, more: object = {}) => ({
    ...iriss,
    address,
    office,
    routeFrom: addressCore.waybillAddressText(address as typeof rigaAddress),
    routeTo: office.name,
    ...more,
  });
  const saveJob = async (job: object, fakeOpts: Parameters<typeof fakeCsdd>[0] = {}, wrap?: (d: ReturnType<typeof setup>, f: ReturnType<typeof fakeCsdd>) => object) => {
    const fake = fakeCsdd(fakeOpts);
    const driver = setup(fake);
    // Katrs mēģinājums ir atsevišķs darbs (savs žurnāls).
    const own = createLedger(fs.mkdtempSync(path.join(dir, "state-")));
    const out = await runSave({ input: input(job as typeof iriss), ledger: own, driver: wrap ? wrap(driver, fake) : driver });
    return { fake, out };
  };

  it("Rīga, Brīvības gatve 275 (mājas kokā nav) ar CSDD nodaļu un bez tās", async () => {
    for (const office of [rigaOffice, none]) {
      const { fake, out } = await saveJob(withRoute(rigaAddress, office));
      expect(out).toMatchObject({ ok: true, waybillNo: "P02810" });
      expect(fake.s.form).toMatchObject({ i01_kav_id: "700", mn_m1: "275", ans_kiest_id: office.id });
      expect(fake.s.form.mnos_m1).toBeUndefined();
      expect(onlyAllowedEx(fake.s.exCalls)).toBe(true);
    }
  });

  it("māja kokā ir atsevišķs mezgls -> izvēlas to, lauki tukši; citādi mājas nosaukums un numurs laukos", async () => {
    const inTree = await saveJob(withRoute(farm));
    expect(inTree.out.ok).toBe(true);
    expect(inTree.fake.s.form).toMatchObject({ i01_kav_id: "502" });
    expect(inTree.fake.s.form.mnos_m1 ?? inTree.fake.s.form.mn_m1).toBeUndefined();
    const typed = await saveJob(withRoute({ ...farm, houseName: "Kalniņi", houseNo: "" }));
    expect(typed.out.ok).toBe(true);
    expect(typed.fake.s.form).toMatchObject({ i01_kav_id: "500", mnos_m1: "Kalniņi" });
  });

  it("CSDD formā uzrakstīta cita adrese, cita nodaļa vai cita māja -> Saglabāt netiek spiests", async () => {
    const wrongText = await saveJob(withRoute(rigaAddress), { addressText: "RĪGA, BRĪVĪBAS IELA" });
    expect(wrongText.out).toMatchObject({ ok: false, outcome: "not_created", error: expect.stringContaining("routeFrom") });
    expect(wrongText.fake.s.saves).toBe(0);
    for (const [field, value, bad] of [
      ["i01_kav_id", "3001", "routeFrom"],
      ["mn_m1", "27", "routeFrom"],
      ["mnos_m1", "Cita", "routeFrom"],
      ["ans_kiest_id", "24", "routeTo"],
    ]) {
      const { fake, out } = await saveJob(withRoute(rigaAddress), {}, (d, f) => ({
        ...d,
        fillForm: async (v: unknown) => {
          await d.fillForm(v);
          f.s.form[field] = value;
        },
      }));
      expect(out, field).toMatchObject({ ok: false, outcome: "not_created", error: expect.stringContaining(bad) });
      expect(fake.s.saves).toBe(0);
    }
  });

  it("nodaļa ar citu nosaukumu nekā izvēlēta vai nederīga adrese -> kļūda, nekad noklusējums", async () => {
    const { fake, out } = await saveJob(withRoute(rigaAddress, { id: "1", name: "LIEPĀJA" }));
    expect(out).toMatchObject({ ok: false, error: expect.stringContaining("nodaļa nav sarakstā") });
    expect(fake.s.saves).toBe(0);
    expect(() => input({ ...withRoute(rigaAddress), address: { kavId: "700" } } as unknown as typeof iriss)).toThrow(/adrese nederīga/);
  });

  it("izvēlēts modelis: pēc id un nosaukuma; id mainījies -> pēc nosaukuma; tāda vairs nav -> kļūda", async () => {
    const chosen = { makeId: "875", make: "VW", modelId: "45000", model: "GOLF" };
    const job = (csddModel: object) => ({ ...iriss, vehicle: { ...iriss.vehicle, brandModel: "VW GOLF" }, csddModel });
    const ok = await saveJob(job(chosen));
    expect(ok.out).toMatchObject({ ok: true, csddModel: chosen });
    expect(ok.fake.s.form).toMatchObject({ kmod_id: "875", kmod_id_mod: "45000" });
    expect((await saveJob(job({ ...chosen, modelId: "99999" }))).fake.s.form.kmod_id_mod).toBe("45000");
    // Id pieder citam modelim: noteicošais ir nosaukums, ko cilvēks redzēja.
    expect((await saveJob(job({ ...chosen, modelId: "45036" }))).fake.s.form.kmod_id_mod).toBe("45000");
    const gone = await saveJob(job({ ...chosen, model: "GOLF IX", modelId: "45000" }));
    expect(gone.out).toMatchObject({ ok: false, outcome: "not_created", choice: { kind: "model", make: { name: "VW" } } });
    expect(gone.fake.s.saves).toBe(0);
  });

  it("nedrošs modelis aizstāšanā: jautājums ar kandidātiem, vecā paliek spēkā", async () => {
    const old: FakeWaybill = { no: "P02812", plate: "B193-7", status: "Derīgs", until: Date.now() + 30 * HOUR, brand: "VW GOLF", id: "902812" };
    const fake = fakeCsdd({ waybills: [...historyWaybills(), old], freePlates: ["B762-7"] });
    const job = { ...iriss, vehicle: { ...iriss.vehicle, brandModel: "VW Golf Alltrack" } };
    const inp = parseJobInput(JSON.stringify({ ...scriptInput(job), replaceWaybillNo: "P02812" }));
    const out = await runStop({ input: inp, ledger: ledger(), driver: setup(fake) });
    expect(out).toMatchObject({
      ok: false,
      nothingStopped: true,
      choice: { kind: "model", make: { id: "875", name: "VW" }, candidates: [{ makeId: "875", make: "VW", modelId: "45000", model: "GOLF" }] },
    });
    expect(fake.s.annulled).toEqual([]);
  });

  it("numura pārbaudē jau zināmi pārtrauktās kartītes vēlreiz neatver; derīgo vienmēr atrod", async () => {
    const active: FakeWaybill = { no: "P02810", plate: "B762-7", status: "Derīgs", until: Date.now() + 5 * HOUR, brand: "VW GOLF", id: "902810" };
    const fake = fakeCsdd({ waybills: [...historyWaybills(), active] });
    const driver = setup(fake);
    await driver.open(input(iriss));
    const q = { plates: ["B193-7", "B762-7"], known: ["P02808", "P02809"] };
    const first = await driver.readActiveWaybills(q);
    expect(first).toMatchObject({ ok: true, closed: ["P02808", "P02809"], maxNumber: "P02810" });
    const second = await driver.readActiveWaybills({ ...q, closed: first.closed });
    expect(second).toMatchObject({ ok: true, plates: first.plates, maxNumber: "P02810" });
    expect(second.checked).toBe(first.checked - 2);
  });

  it("cits pārstāvis no CSDD saraksta: jaunā un akta pavadzīmē; nav sarakstā vai cita firma -> kļūda", async () => {
    const rep = { id: "77", name: "CITS CILVĒKS" };
    const job = { ...iriss, csddRepresentative: rep, representative: rep.name };
    const ok = await saveJob(job);
    expect(ok.out.ok).toBe(true);
    expect(ok.fake.s.form.gprs_id_kom_parstavis).toBe("77");
    const gone = await saveJob({ ...job, csddRepresentative: { id: "78", name: rep.name } });
    expect(gone.out).toMatchObject({ ok: false, error: expect.stringContaining("pārstāvis CSDD sarakstā nav atrasts") });
    // Formā paliek noklusējuma pārstāvis -> nesaglabā.
    const wrong = await saveJob(job, {}, (d, f) => ({ ...d, fillForm: async (v: unknown) => (await d.fillForm(v), (f.s.form.gprs_id_kom_parstavis = "1065584")) }));
    expect(wrong.out).toMatchObject({ ok: false, outcome: "not_created", error: expect.stringContaining("plate") });
    expect(gone.fake.s.saves + wrong.fake.s.saves).toBe(0);
    const act = parseJobInput(JSON.stringify(scriptInput({ ...job, tradeAct: true })));
    expect(act).toMatchObject({ flow: "tradeAct", representative: rep.name, csddRepresentative: rep, address: null });
  });

  it("iela ar roku («Liepāja, Ostas iela 1»): atrod dzīvajā kokā un pārbauda CSDD uzrakstīto; arī bez garumzīmēm un bez «iela»", async () => {
    for (const [street, id] of [["Ostas iela", "9001"], ["ostas", "9001"], ["Skedes iela", "9004"]]) {
      const { fake, out } = await saveJob(withRoute({ kavId: "324359", path: ["LIEPĀJA"], street, houseName: "", houseNo: "1" }));
      expect(out, street).toMatchObject({ ok: true });
      expect(fake.s.form).toMatchObject({ i01_kav_id: id, mn_m1: "1" });
      // Pilsētas saraksts un burta grupa vienreiz, nevis katrai pārbaudei no jauna.
      expect(fake.s.gets.filter((u) => /id=324359$/.test(u))).toHaveLength(1);
    }
    const wrong = await saveJob(withRoute({ kavId: "324359", path: ["LIEPĀJA"], street: "Ostas iela", houseName: "", houseNo: "1" }), { addressText: "LIEPĀJA, OZOLU IELA" });
    expect(wrong.out).toMatchObject({ ok: false, outcome: "not_created" });
    expect(wrong.fake.s.saves).toBe(0);
  });

  it("iela nav viennozīmīga vai nav atrasta: jautājums ar kandidātiem pirms «Pārtraukt»", async () => {
    const ask = async (street: string) => {
      const old: FakeWaybill = { no: "P02812", plate: "B193-7", status: "Derīgs", until: Date.now() + 30 * HOUR, brand: "VW GOLF", id: "902812" };
      const fake = fakeCsdd({ waybills: [...historyWaybills(), old] });
      const job = withRoute({ kavId: "324359", path: ["LIEPĀJA"], street, houseName: "", houseNo: "1" });
      const inp = parseJobInput(JSON.stringify({ ...scriptInput(job), replaceWaybillNo: "P02812" }));
      const out = await runStop({ input: inp, ledger: createLedger(fs.mkdtempSync(path.join(dir, "s-"))), driver: setup(fake) });
      expect(fake.s.annulled).toEqual([]);
      return out;
    };
    expect(await ask("Kungu")).toMatchObject({ ok: false, nothingStopped: true, choice: { kind: "address", candidates: [{ id: "9006", name: "KUNGU IELA" }, { id: "9007", name: "KUNGU LAUKUMS" }] } });
    expect(await ask("K. Barona iela")).toMatchObject({ nothingStopped: true, choice: { candidates: [{ id: "9005", name: "KRIŠJĀŅA BARONA IELA" }] } });
    expect(await ask("Olimpijas iela")).toMatchObject({ nothingStopped: true, choice: { kind: "address", candidates: [] } });
  });

  it("beforeSave: jautā, kad forma jau pārbaudīta; «nē» -> Saglabāt nespiež un darbu drīkst sākt vēlreiz", async () => {
    const fake = fakeCsdd();
    const own = ledger();
    const asked: string[] = [];
    const args = { input: input(iriss), ledger: own, driver: setup(fake) };
    const out = await runSave({ ...args, beforeSave: async () => (asked.push(fake.s.form.kmod_id_mod), false) } as Parameters<typeof runSave>[0]);
    expect(out).toMatchObject({ ok: false, outcome: "not_created", cancelled: true });
    expect(asked).toEqual(["45036"]);
    expect(fake.s.saves).toBe(0);
    expect(own.hasLock(iriss.id)).toBe(false);
    expect(await runSave({ ...args, beforeSave: async () => true } as Parameters<typeof runSave>[0])).toMatchObject({ ok: true, waybillNo: "P02810" });
    expect(fake.s.saves).toBe(1);
  });

  it("katalogs: tikai atver tukšu formu un ielādē modeļus un koku; neko nepilda un nesaglabā", async () => {
    const fake = fakeCsdd();
    fake.h.ttrDir = dir;
    const a = adapterMod.createAdapter(() => fake.ops, { env: guardEnv() });
    await a.open({}, input(iriss), fake.h);
    const lists = await a.readFormLists({}, fake.h);
    expect(lists.makes).toContainEqual({ id: "875", name: "VW" });
    expect(lists.offices).toContainEqual({ id: "24", name: "TUKUMS, Vilkājas iela 9A" });
    expect(lists.tree).toEqual([{ id: "1001", sel: true, t: "TUKUMS" }, { id: "1002", sel: true, t: "TALSI" }]);
    expect(await a.readMakeModels({}, "875", fake.h)).toContainEqual({ id: "45000", name: "GOLF" });
    expect(await a.readTreeNode({}, "501", fake.h)).toEqual([{ id: "502", sel: true, t: '"HERMAŅI 1"' }]);
    expect(fake.s.exCalls).toEqual(["lapv|0|a=3", "lapv_kmod"]);
    expect(fake.s.clicks.map((c) => c.why)).toEqual(["login"]);
    // Sesija beigusies un pieslēgties nav atļauts -> kļūda pirms formas nosūtīšanas.
    const again = fakeCsdd();
    again.h.ttrDir = dir;
    again.h.noLogin = true;
    await expect(adapterMod.createAdapter(() => again.ops, { env: guardEnv() }).open({}, input(iriss), again.h)).rejects.toThrow(/sesija beigusies/);
    expect(again.s.clicks).toEqual([]);
  });
});
