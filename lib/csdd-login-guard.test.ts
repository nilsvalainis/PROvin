import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLoginGuard, loginCsdd, ownerLogin } from "@/relay/csdd-registrs/lib/csdd-session.mjs";
import guardMod from "@/scripts/iriss-ttr/csdd-login-guard.cjs";
import { createWarmBrowserPool } from "@/scripts/iriss-ttr/waybill-driver.mjs";
import { periodicPlateSync, processJob } from "@/scripts/iriss-ttr/waybill-worker-core.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any -- CSDD un Playwright imitācijas */

const require = createRequire(import.meta.url);
const adapterMod: any = require("../scripts/iriss-ttr/waybill-adapter.cjs");
const { classifyLogin, credentialSource, readCredentialFile, sanitizePageText } = guardMod as any;
const GUARD_FILE = path.resolve("scripts/iriss-ttr/csdd-login-guard.cjs");
const CTL_FILE = path.resolve("scripts/iriss-ttr/csdd-login-ctl.mjs");
const BASE = "https://csdd.invalid";
const SECRET_USER = "testalietotajs";
const SECRET_PASS = "Slepena#Parole9";
const LOGIN_TEXT = "Lai veiktu autorizācijas procesu, lūdzu ievadiet savu lietotāja vārdu un paroli:";

type Reply = "ok" | "rejected" | "password_change" | "unexpected" | "timeout" | "no_connection";

let dir: string;
let logs: string[];
let env: Record<string, string>;
const log = (msg: string, extra: object = {}) => void logs.push(JSON.stringify({ msg, ...extra }));
const guard = (service = "test") => createLoginGuard({ env, service, log }) as any;
const stateFile = (a: string) => path.join(dir, "guard", `${a}.json`);
const status = (a: string) => JSON.parse(fs.readFileSync(stateFile(a), "utf8")).status;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "csdd-guard-"));
  logs = [];
  env = { CSDD_LOGIN_GUARD_DIR: path.join(dir, "guard"), CSDD_CREDENTIALS_DIR: path.join(dir, "etc"), IRISS_TTR_DIR: dir };
  fs.mkdirSync(path.join(dir, "etc"));
  for (const f of ["csdd-iriss.env", "csdd-dza.env"]) {
    fs.writeFileSync(path.join(dir, "etc", f), `CSDD_USER=${SECRET_USER}\nCSDD_PASS=${SECRET_PASS}\n`);
  }
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

/** CSDD serveris (imitācija): skaita NOSŪTĪTĀS pieslēgšanās formas. Katra lapa = jauns pārlūks. */
function fakeServer(reply: Reply = "rejected") {
  const srv = { reply, submits: 0, onSubmit: () => {} };
  const newPage = () => {
    let view: Reply | "login" = "login";
    const f: Record<string, string> = {};
    const page = () => {
      const base = { userField: false, companyChoice: false, passwordFields: 0, formInContent: false, err: "", menu: "", values: Object.values(f).filter(Boolean) };
      const login = { ...base, userField: true, passwordFields: 1, formInContent: true, p1: LOGIN_TEXT };
      if (view === "login") return login;
      if (view === "rejected") return { ...login, err: `Kļūdas paziņojums\nLietotājs ${SECRET_USER.toUpperCase()}: nepareiza parole ${SECRET_PASS}` };
      if (view === "no_connection") return { ...login, err: "Pieprasījums tika pārtraukts, jo ir traucēti sakari" };
      if (view === "password_change") return { ...base, passwordFields: 2, formInContent: true, p1: "Paroles derīguma termiņš beidzies\nJaunā parole:", menu: "Beigt darbu" };
      if (view === "unexpected") return { ...base, p1: "Notiek tehniskie darbi" };
      return { ...base, p1: "Autorizācijas process ir izpildīts veiksmīgi. Jūsu lietotāja dati ir sekojoši:", menu: "Mainīt paroli\nBeigt darbu" };
    };
    return {
      goto: async () => {},
      windowName: async () => "",
      setWindowName: async () => {},
      waitJx: async () => {
        if (view === "timeout") throw new Error("Timeout 90000ms exceeded");
      },
      has: async (sel: string) => sel === "#vards" && page().userField,
      options: async () => [],
      fill: async (sel: string, v: string) => void (f[sel] = v),
      select: async () => {},
      loginPage: async () => page(),
      click: async () => {
        srv.submits += 1;
        srv.onSubmit();
        view = srv.reply;
      },
    };
  };
  return { srv, newPage };
}

/** Pavadzīmju worker ceļš: adapteris; katrs izsaukums = jauns process/pārlūks (bez atmiņas). */
const viaWorker = (server: ReturnType<typeof fakeServer>, ctx = 1) =>
  adapterMod
    .createAdapter(() => server.newPage(), { env })
    .open({}, { ctx, plate: ctx === 1 ? "B193-7" : "B192-7", jobId: "t", flow: "new" }, { cfg: {}, ttrDir: dir, log, setPhase: async () => {} });
/** csdd-registrs ceļš. */
const viaRegistrs = (server: ReturnType<typeof fakeServer>, owner: "IRISS" | "DZA" = "IRISS") =>
  loginCsdd(server.newPage() as any, ownerLogin(owner, env), { baseUrl: BASE, guard: guard("csdd-registrs") });

describe("CSDD drošinātājs: viens noraidījums aptur kontu abos servisos", () => {
  it("noraidīts worker -> kopā tieši 1 nosūtīšana, arī pēc restarta, mēneša un paroles faila maiņas", async () => {
    guard().allowOnce("IRISS");
    const csdd = fakeServer("rejected");
    await expect(viaWorker(csdd)).rejects.toThrow(/CSDD konts ĪRISS apturēts: CSDD noraidīja pieslēgšanos/);
    for (let i = 0; i < 5; i++) {
      await expect(viaWorker(csdd)).rejects.toThrow(/apturēts/);
      await expect(viaRegistrs(csdd)).rejects.toMatchObject({ code: "csdd_login_stopped" });
    }
    fs.writeFileSync(path.join(dir, "etc", "csdd-iriss.env"), "CSDD_USER=cits\nCSDD_PASS=jauna\n");
    const later = createLoginGuard({ env, now: () => Date.now() + 30 * 86_400_000 }) as any;
    expect(later.check("IRISS").allowed).toBe(false);
    await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
    expect(csdd.srv.submits).toBe(1);
    // Paziņojums žurnālā tieši vienreiz.
    expect(logs.filter((l) => l.includes("csdd_konts_apturets"))).toHaveLength(1);
  });

  it("noraidīts csdd-registrs -> arī worker vairs nesūta", async () => {
    guard().allowOnce("IRISS");
    const csdd = fakeServer("rejected");
    await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
    await expect(viaWorker(csdd)).rejects.toThrow(/apturēts/);
    expect(csdd.srv.submits).toBe(1);
  });

  it("otrs konts neskarts: ĪRISS apturēts, DZA pieslēdzas", async () => {
    guard().allowOnce("IRISS");
    guard().allowOnce("DZA");
    await expect(viaWorker(fakeServer("rejected"), 1)).rejects.toThrow(/ĪRISS/);
    await viaWorker(fakeServer("ok"), 2);
    expect(status("IRISS")).toBe("stopped");
    expect(status("DZA")).toBe("ok");
  });

  it("veiksmīga pieslēgšanās -> automātika turpinās; pirmais noraidījums pēc tās aptur", async () => {
    guard().allowOnce("IRISS");
    const csdd = fakeServer("ok");
    await viaWorker(csdd);
    await viaRegistrs(csdd);
    await viaWorker(csdd);
    expect(csdd.srv.submits).toBe(3);
    csdd.srv.reply = "rejected";
    await expect(viaWorker(csdd)).rejects.toThrow(/apturēts/);
    await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
    expect(csdd.srv.submits).toBe(4);
  });
});

describe("CSDD drošinātājs: mēģinājums ir diskā pirms nosūtīšanas", () => {
  it("nosūtīšanas brīdī failā jau ir attempting", async () => {
    guard().allowOnce("IRISS");
    const csdd = fakeServer("ok");
    let seen = "";
    csdd.srv.onSubmit = () => void (seen = status("IRISS"));
    await viaWorker(csdd);
    expect(seen).toBe("attempting");
  });

  it("process nogalināts uzreiz pēc nosūtīšanas -> neskaidrs, apturēts, vairs nesūta", async () => {
    guard().allowOnce("IRISS");
    const child = spawnSync(process.execPath, [
      "-e",
      `const g=require(${JSON.stringify(GUARD_FILE)}).createLoginGuard({env:${JSON.stringify(env)},service:"avārija"});g.begin("IRISS");process.kill(process.pid,"SIGKILL")`,
    ]);
    expect(child.signal).toBe("SIGKILL");
    expect(status("IRISS")).toBe("attempting");
    const csdd = fakeServer("ok");
    await expect(viaWorker(csdd)).rejects.toThrow(/rezultāts nav zināms/);
    await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
    expect(csdd.srv.submits).toBe(0);
    expect(status("IRISS")).toBe("stopped");
    expect(logs.filter((l) => l.includes("csdd_konts_apturets"))).toHaveLength(1);
  });

  it("taimauts vai sakaru kļūda pēc nosūtīšanas -> neskaidrs, apturēts", async () => {
    for (const reply of ["timeout", "no_connection"] as const) {
      guard().allowOnce("IRISS");
      const csdd = fakeServer(reply);
      await expect(viaWorker(csdd)).rejects.toThrow(/rezultāts nav zināms/);
      await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
      expect(csdd.srv.submits).toBe(1);
    }
  });

  it("vienlaicīgi mēģinājumi: otrs process nesūta; pēc 10 min nepabeigts mēģinājums ir apturēts", async () => {
    guard().allowOnce("IRISS");
    const id = guard("viens").begin("IRISS");
    expect(() => guard("otrs").begin("IRISS")).toThrow(expect.objectContaining({ code: "csdd_login_busy" }));
    const later = createLoginGuard({ env, now: () => Date.now() + 11 * 60_000 }) as any;
    expect(later.check("IRISS").allowed).toBe(false);
    // Novēlots "izdevās" apturēto stāvokli nepārraksta.
    expect(() => guard("viens").finish("IRISS", id, "ok")).toThrow(/apturēts/);
    expect(status("IRISS")).toBe("stopped");
  });

  it("4 īsti procesi reizē -> tikai viens dabū mēģinājumu", async () => {
    guard().allowOnce("IRISS");
    const code = `const g=require(${JSON.stringify(GUARD_FILE)}).createLoginGuard({env:${JSON.stringify(env)}});try{g.begin("IRISS");console.log("WON");setTimeout(()=>{},1500)}catch(e){console.log(e.code)}`;
    const outs = await Promise.all(
      Array.from({ length: 4 }, () => new Promise<string>((resolve) => {
        const c = spawn(process.execPath, ["-e", code]);
        let o = "";
        c.stdout.on("data", (d) => (o += d));
        c.on("close", () => resolve(o.trim()));
      })),
    );
    expect(outs.filter((o) => o === "WON")).toHaveLength(1);
  });
});

describe("CSDD drošinātājs: fail-closed un manuāla atļauja", () => {
  it("stāvokļa nav, bojāts vai svešs -> nesūta nevienā servisā", async () => {
    const csdd = fakeServer("ok");
    await expect(viaWorker(csdd)).rejects.toThrow(/nav drošinātāja stāvokļa/);
    fs.mkdirSync(path.join(dir, "guard"));
    for (const bad of ["", "{", "null", '{"version":1,"account":"DZA","status":"ok"}', '{"version":1,"account":"IRISS","status":"cits"}', '{"version":1,"account":"IRISS","status":"attempting"}']) {
      fs.writeFileSync(stateFile("IRISS"), bad);
      await expect(viaWorker(csdd)).rejects.toThrow(/stāvoklis ir bojāts/);
      await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
    }
    fs.rmSync(stateFile("IRISS"));
    fs.mkdirSync(stateFile("IRISS"));
    await expect(viaWorker(csdd)).rejects.toThrow(/nav nolasāms/);
    expect(csdd.srv.submits).toBe(0);
  });

  it("stāvokli nevar ierakstīt (palicis lock) -> nesūta; allow-once to notīra", async () => {
    guard().allowOnce("IRISS");
    fs.writeFileSync(path.join(dir, "guard", "IRISS.lock"), JSON.stringify({ pid: 2 ** 22 + 1, start: "1" }));
    const csdd = fakeServer("ok");
    await expect(viaWorker(csdd)).rejects.toThrow(/aizslēgts/);
    expect(csdd.srv.submits).toBe(0);
    guard().allowOnce("IRISS");
    await viaWorker(csdd);
    expect(csdd.srv.submits).toBe(1);
  });

  it("csdd-login-ctl allow-once = tieši viens mēģinājums tieši vienam kontam", async () => {
    const ctl = (...a: string[]) => spawnSync(process.execPath, [CTL_FILE, ...a], { env: { ...process.env, ...env }, encoding: "utf8" });
    expect(ctl("allow-once").status).toBe(2);
    expect(ctl("allow-once", "VISI").status).toBe(2);
    expect(fs.existsSync(path.join(dir, "guard"))).toBe(false);
    const out = ctl("allow-once", "IRISS");
    expect(out.stdout).toContain("atļauts VIENS mēģinājums");
    expect(out.stdout + out.stderr).not.toContain(SECRET_PASS);
    expect(fs.existsSync(stateFile("DZA"))).toBe(false);
    const csdd = fakeServer("rejected");
    await expect(viaRegistrs(csdd)).rejects.toThrow(/apturēts/);
    await expect(viaWorker(csdd)).rejects.toThrow(/apturēts/);
    await expect(viaWorker(csdd, 2)).rejects.toThrow(/apturēts/);
    expect(csdd.srv.submits).toBe(1);
    const st = ctl("status").stdout;
    expect(st).toContain("IRISS: APTURĒTS - CSDD noraidīja pieslēgšanos");
    expect(st).not.toContain(SECRET_PASS);
    expect(st.toLowerCase()).not.toContain(SECRET_USER);
  });
});

describe("CSDD lapas nolasīšana", () => {
  it("atšķir noraidījumu, paroles maiņu un neparedzētu lapu; CSDD teksts žurnālā bez noslēpumiem", async () => {
    for (const [reply, kind, text] of [
      ["rejected", "rejected", "nepareiza parole"],
      ["password_change", "password_change", "Paroles derīguma termiņš beidzies"],
      ["unexpected", "unexpected_page", "Notiek tehniskie darbi"],
    ] as const) {
      guard().allowOnce("IRISS");
      logs = [];
      await expect(viaWorker(fakeServer(reply))).rejects.toThrow(/apturēts/);
      const saved = fs.readFileSync(stateFile("IRISS"), "utf8");
      expect(JSON.parse(saved)).toMatchObject({ status: "stopped", kind, pageText: expect.stringContaining(text) });
      const all = logs.join("\n") + saved;
      expect(all).toContain(text);
      expect(all.toLowerCase()).not.toContain(SECRET_USER);
      expect(all.toLowerCase()).not.toContain(SECRET_PASS.toLowerCase());
      // Statiskais pieslēgšanās lapas teksts žurnālā nenonāk.
      expect(all).not.toContain("Lai veiktu");
    }
  });

  /** CSDD teksts 18.12.2026. */
  const EXPIRED = "Beidzies Jūsu tekošās paroles maksimālais izmantošanas termiņš!\nLūdzu nomainiet to pret jaunu!\nParoles maiņa tiek nodrošināta CSDD vienotajā portālā. Lai nomainītu savu paroli, lūdzu, dodieties uz portālu my.csdd.gov.lv.";

  it("beigusies parole: savs iemesls un rīcība, arī ja CSDD pieslēgšanos pieņēma; vairs nemēģina", async () => {
    const before = { userField: true, err: "", p1: LOGIN_TEXT, values: [] };
    const page = { userField: false, companyChoice: false, passwordFields: 0, formInContent: false, err: "", p1: EXPIRED, menu: "", values: [] };
    for (const after of [page, { ...page, menu: "Beigt darbu" }, { ...page, companyChoice: true }, { ...page, p1: LOGIN_TEXT, userField: true, err: EXPIRED }]) {
      expect((guardMod as any).classifyLogin(before, after)).toBe("password_expired");
    }
    expect((guardMod as any).classifyLogin(before, { ...page, p1: LOGIN_TEXT, userField: true, err: "O-004. Nepazīstams lietotājs vai parole" })).toBe("rejected");

    // Parole pieņemta, teksts parādās tikai pēc firmas izvēles vai sadaļas vietā.
    guard().allowOnce("DZA");
    await viaWorker(fakeServer("ok"), 2);
    expect(status("DZA")).toBe("ok");
    const check = (p1: string) => (guardMod as any).assertPasswordValid({ guard: guard(), account: "DZA", ops: { loginPage: async () => ({ ...page, p1, menu: "Beigt darbu" }) } });
    await check("Autorizācijas process ir izpildīts");
    expect(status("DZA")).toBe("ok");
    await expect(check(EXPIRED)).rejects.toThrow("Beigusies CSDD parole. Nomaini to my.csdd.gov.lv");
    expect(guard().check("DZA")).toMatchObject({ allowed: false, kind: "password_expired" });
    const again = fakeServer("ok");
    await expect(viaRegistrs(again, "DZA")).rejects.toThrow(/Beigusies CSDD parole/);
    expect(again.srv.submits).toBe(0);
  });

  it("parastā lapa ar «Mainīt paroli» izvēlnē ir veiksmīga pieslēgšanās", () => {
    const before = { userField: true, err: "", p1: LOGIN_TEXT, values: [] };
    const base = { userField: false, companyChoice: false, passwordFields: 0, formInContent: false, err: "", values: [] };
    expect(classifyLogin(before, { ...base, p1: "Autorizācijas process ir izpildīts veiksmīgi", menu: "Mainīt paroli\nBeigt darbu" })).toBe("ok");
    expect(classifyLogin(before, { ...base, companyChoice: true, formInContent: true, p1: "Iestāde:", menu: "Beigt darbu" })).toBe("ok");
    expect(classifyLogin(before, { ...base, formInContent: true, p1: "Apstipriniet e-pastu", menu: "Beigt darbu" })).toBe("unexpected_page");
  });

  it("sanitizePageText: noslēpumi, e-pasts, personas dati un kontrolsummas izņemti, kļūda paliek", () => {
    const s = sanitizePageText(
      `Lietotāja vārds vai parole nav pareiza | Vārds: JĀNIS | testa.adrese@example.com | 010190-12345 | ${"ab12".repeat(8)} | X${SECRET_PASS}X | ${encodeURIComponent(SECRET_PASS)}`,
      [SECRET_USER, SECRET_PASS],
    );
    expect(s).toContain("Lietotāja vārds vai parole nav pareiza");
    for (const bad of ["JĀNIS", "testa.adrese@example.com", "010190", "ab12", "Slepena"]) expect(s).not.toContain(bad);
  });
});

describe("apturēts konts: bez pārlūka un VPN, skaidra kļūda", () => {
  const blockedOnly = (...ctxs: number[]) => (ctx: number | string) => (ctxs.includes(Number(String(ctx).replace("ctx", ""))) ? "CSDD konts apturēts: tests." : "");
  // 12:00 Rīgā (dienas logs).
  const DAY = Date.parse("2026-12-22T10:00:00Z");
  const deps = (accountBlocked: (ctx: number | string) => string) => ({
    now: () => DAY,
    log: () => {},
    accountBlocked,
    vpnStatus: vi.fn(async () => ({ vpn: "up" })),
    vpnLease: vi.fn(async () => {}),
    vpnRelease: vi.fn(async () => {}),
    runScript: vi.fn(async (_s: string, i: any) => ({ ok: true, plates: {}, platesChecked: i.plates })),
    readPdfBase64: async () => "",
    replaceStopEnabled: true,
    dryRun: false,
    api: { plates: vi.fn(async () => {}), claim: vi.fn(async () => true), event: vi.fn(async () => ""), result: vi.fn(async () => {}), release: vi.fn(async () => {}) },
  });

  it("periodiskā sinhronizācija: apturēto izlaiž, otru nolasa; abi apturēti -> ne skripta, ne VPN", async () => {
    const one = deps(blockedOnly(1));
    expect((await periodicPlateSync(one)).outcome).toBe("synced");
    expect(one.runScript.mock.calls.map((c) => c[1].ctx)).toEqual([2]);
    const snap = (one.api.plates.mock.calls as any[])[0][0].plates;
    expect(snap.map((p: any) => [p.plate, p.ok])).toEqual([["B193-7", false], ["B762-7", false], ["B192-7", true]]);
    expect(snap[0].error).toContain("apturēts");
    const both = deps(blockedOnly(1, 2));
    expect((await periodicPlateSync(both)).outcome).toBe("suspended");
    expect(both.runScript).not.toHaveBeenCalled();
    expect(both.vpnStatus).not.toHaveBeenCalled();
  });

  const job = {
    id: "wbr_t1",
    action: "create_waybill",
    vehicle: { plate: "B193-7", brandModel: "VW GOLF", vin: "" },
    auto: { standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "new" },
    routeFrom: "Tukums, Rīgas iela",
    routeTo: "Tukuma CSDD",
    validHours: 12,
    createdAt: new Date(DAY).toISOString(),
    validUntil: new Date(DAY + 12 * 3_600_000).toISOString(),
  };

  it("pavadzīmes darbs: kļūda latviski bez VPN un pārlūka; otras firmas apturēšana netraucē", async () => {
    const d = deps(blockedOnly(1));
    expect(await processJob(job, d)).toEqual({ outcome: "account_suspended" });
    expect(d.vpnLease).not.toHaveBeenCalled();
    expect(d.runScript).not.toHaveBeenCalled();
    expect(d.api.result).toHaveBeenCalledWith("wbr_t1", { ok: false, outcome: "not_created", errorReason: "CSDD konts apturēts: tests. Pavadzīme NAV izveidota.", by: "auto" });
    const other = deps(blockedOnly(2));
    await processJob(job, other);
    expect(other.vpnLease).toHaveBeenCalled();
  });

  it("noraidīts darba laikā: viens skripta izsaukums, skaidra kļūda, bez atkārtotas sinhronizācijas", async () => {
    let stopped = "";
    const d = deps(() => stopped);
    d.runScript.mockImplementation((async () => {
      stopped = "CSDD konts ĪRISS apturēts: CSDD noraidīja pieslēgšanos.";
      return { ok: false, error: stopped };
    }) as any);
    expect((await processJob(job, d)).outcome).toBe("account_suspended");
    expect(d.runScript).toHaveBeenCalledTimes(1);
    expect(d.api.result).toHaveBeenCalledWith("wbr_t1", expect.objectContaining({ ok: false, errorReason: expect.stringMatching(/NAV izveidota.*noraidīja/) }));
    expect(d.api.release).not.toHaveBeenCalled();
    expect(d.vpnRelease).toHaveBeenCalled();
  });

  it("draiveris ar īsto adapteri: apturētam kontam Chromium netiek palaists", async () => {
    fs.copyFileSync(path.resolve("scripts/iriss-ttr/waybill-adapter.cjs"), path.join(dir, "waybill-adapter.cjs"));
    fs.mkdirSync(path.join(dir, "ctl"));
    fs.copyFileSync(GUARD_FILE, path.join(dir, "ctl", "csdd-login-guard.cjs"));
    const prev = process.env.CSDD_LOGIN_GUARD_DIR;
    process.env.CSDD_LOGIN_GUARD_DIR = env.CSDD_LOGIN_GUARD_DIR;
    try {
      const launch = vi.fn();
      const pool = createWarmBrowserPool({ ttrDir: dir, env: {}, log: () => {}, loadPw: async () => ({ chromium: { launch } }), loadCfg: () => ({ startUrl: `${BASE}/` }) });
      const d = await pool.driverFor(1, "sync");
      await expect(d.open({ ctx: 1, plate: "B193-7", jobId: "x" })).rejects.toThrow(/apturēts/);
      expect(launch).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.CSDD_LOGIN_GUARD_DIR;
      else process.env.CSDD_LOGIN_GUARD_DIR = prev;
    }
  });

  it("read-registry.mjs un run.sh: abi apturēti -> VPN lease netiek prasīts, dienas atzīmes nav", async () => {
    guard().stop("IRISS");
    guard().stop("DZA");
    let requests = 0;
    const server = http.createServer((_q, r) => {
      requests += 1;
      r.end("{}");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    const state = path.join(dir, "state");
    const childEnv = { ...process.env, ...env, ENV_FILE: "/dev/null", REGISTRS_STATE_DIR: state, VPN_CTL_URL: `http://127.0.0.1:${port}`, REGISTRS_BASE_URL: `http://127.0.0.1:${port}`, PROVIN_REGISTRS_URL: `http://127.0.0.1:${port}` };
    const runChild = (cmd: string, args: string[]) =>
      new Promise<{ code: number | null; out: string }>((resolve) => {
        const c = spawn(cmd, args, { env: childEnv });
        let out = "";
        c.stdout.on("data", (x) => (out += x));
        c.on("close", (code) => resolve({ code, out }));
      });
    try {
      expect((await runChild(process.execPath, ["relay/csdd-registrs/read-registry.mjs"])).code).toBe(4);
      expect((await runChild("bash", ["relay/csdd-registrs/run.sh", "--force"])).out).toContain("CSDD konts apturēts - nepieslēdzos");
    } finally {
      server.close();
    }
    expect(requests).toBe(0);
    expect(fs.readdirSync(state)).toEqual(["last-run.json"]);
  });
});

describe("viens piekļuves avots abiem servisiem", () => {
  it("bez konfigurācijas abi lieto csdd-<konts>.env; vecās vietas tikai, ja tā nav; iestatīts mainīgais ir noteicošais", () => {
    for (const [owner, file, old] of [["IRISS", "csdd-iriss.env", "creds"], ["DZA", "csdd-dza.env", "creds-autoapkope-dza"]] as const) {
      const canonical = path.join(dir, "etc", file);
      fs.writeFileSync(path.join(dir, old), "vecs\nvecs\n");
      expect(ownerLogin(owner, env).file).toBe(canonical);
      expect(credentialSource(owner, env, dir)).toMatchObject({ file: canonical, others: [path.join(dir, old)] });
      fs.rmSync(canonical);
      expect(ownerLogin(owner, env).file).toBe(path.join(dir, old));
      const envVar = owner === "IRISS" ? "CSDD_TTR_ENV_FILE" : "CSDD_TTR_ENV_FILE_DZA";
      expect(credentialSource(owner, { ...env, [envVar]: "/nav/faila" }, dir).file).toBe("/nav/faila");
    }
  });

  it("nejaušas atstarpes rindas beigās netiek sūtītas kā paroles daļa", () => {
    const f = path.join(dir, "x.env");
    fs.writeFileSync(f, "CSDD_USER=u  \r\nCSDD_PASS='p p' \n");
    expect(readCredentialFile(f)).toEqual({ user: "u", pass: "p p" });
  });
});
