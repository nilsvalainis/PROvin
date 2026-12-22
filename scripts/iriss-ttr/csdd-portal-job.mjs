// Portāla CSDD darbi (22.12): «Pārbaudīt CSDD» un Nila «Mēģināt vienu reizi». Bez IO, testi: lib/iriss-csdd-job.test.ts.
// check: numuru stāvoklis esošajā (siltajā) sesijā; apturētam kontam - kļūda bez pieslēgšanās.
// login: vienreizēja atļauja apturētam kontam = tas pats, ko csdd-login-ctl.mjs allow-once, un uzreiz viens lasīšanas darbs.
//   Tieši vienreiz: (1) serveris atļauju izsniedz vienreiz (claim), (2) id paliek diskā pirms allow-once, tāpēc arī pēc avārijas
//   vai atkārtotas atbildes to otrreiz neizpilda, (3) neizmantotu atļauju atņem un atjauno iepriekšējo apturēšanu.
//   Pēc noraidījuma konts atkal ir apturēts; jauna atļauja rodas tikai no jauna cilvēka spiediena portālā.

import fs from "node:fs";
import path from "node:path";
import { plateSnapshot, platesOfCtx, syncInput, vpnBusyForHuman } from "./waybill-worker-core.mjs";

const ID_RE = /^csj_[a-z0-9]{8,40}$/;
const CTX = { IRISS: 1, DZA: 2 };

/** IRISS_CSDD_TRY_LOGIN_ACCOUNTS serverī: konti, kuriem portāla atļauja der. Noklusējums tikai IRISS; tukšs - nevienam. */
export function portalLoginAccounts(raw) {
  return (raw === undefined ? "IRISS" : String(raw)).split(",").map((s) => s.trim().toUpperCase()).filter((s) => s in CTX);
}

/** Izlietotās atļaujas: `<dir>/<id>.json` (600), izveido atomiski (wx). */
export function createPermitStore(dir) {
  const file = (id) => path.join(dir, `${id}.json`);
  const put = (id, rec, flag) => fs.writeFileSync(file(id), JSON.stringify(rec), { mode: 0o600, flag });
  return {
    /** false - šis id jau ir lietots. */
    take(id, account, previous) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      try {
        put(id, { account, previous, at: new Date().toISOString(), settled: false }, "wx");
        return true;
      } catch (err) {
        if (err?.code === "EEXIST") return false;
        throw err;
      }
    },
    settle(id) {
      put(id, { ...JSON.parse(fs.readFileSync(file(id), "utf8")), settled: true }, "w");
    },
    /** Avārijā palikušās. */
    open() {
      if (!fs.existsSync(dir)) return [];
      return fs
        .readdirSync(dir)
        .filter((n) => n.endsWith(".json"))
        .map((n) => ({ id: n.slice(0, -5), ...JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")) }))
        .filter((r) => r.settled === false);
    },
  };
}

/** Worker palaišanā: atļauja, ko iepriekšējais process nepaspēja izmantot, vairs neder. */
export function revokeUnusedPermits({ permits, guard, log }) {
  for (const p of permits.open()) {
    const revoked = guard.revokeOnce(p.account, p.previous);
    permits.settle(p.id);
    log("csdd_permit_recovered", { id: p.id, konts: p.account, revoked });
  }
}

/**
 * deps: { api: {claimCsdd, csddResult, known, plates}, guard, permits, vpnStatus, vpnLease, vpnRelease, runScript, freshSession, loginAccounts, now, log }.
 * Atgriež { outcome }. Nekad nemet kļūdu.
 */
export async function processCsddJob(job, deps) {
  const ctx = CTX[job?.account];
  if (!ID_RE.test(job?.id || "") || !ctx || (job.kind !== "check" && job.kind !== "login")) return { outcome: "invalid" };
  // Paņem uzreiz (arī, ja izpildīt nevarēs): lietotājs saņem iemeslu, un šo pašu lūgumu otrreiz neviens nepaņem.
  if (!(await deps.api.claimCsdd(job.id).catch(() => false))) return { outcome: "not_claimed" };
  let ok = false;
  let error = "";
  let leased = false;
  let granted = false;
  let previous = null;
  try {
    if (!(deps.now() < Date.parse(job.expiresAt))) throw new Error("Atļaujas laiks ir beidzies. CSDD nav aiztikts.");
    if (job.kind === "login") {
      if (!deps.loginAccounts.includes(job.account)) throw new Error("Šim kontam serverī pagaidām izslēgts.");
      if (deps.guard.check(job.account).status !== "stopped") throw new Error("CSDD konts serverī nav apturēts, atļauja nav vajadzīga.");
    } else {
      const c = deps.guard.check(job.account);
      if (!c.allowed) throw new Error(c.message);
    }
    if (vpnBusyForHuman(await deps.vpnStatus().catch(() => null))) throw new Error("CSDD VPN šobrīd nav pieejams vai to lieto cilvēks. CSDD nav aiztikts.");
    leased = true;
    await deps.vpnLease();
    const known = (await deps.api.known().catch(() => ({})))[`ctx${ctx}`] || [];
    if (job.kind === "login") {
      await deps.freshSession(ctx);
      previous = deps.guard.read(job.account);
      if (previous.status !== "stopped") throw new Error("CSDD konta stāvoklis tikmēr mainījies. CSDD nav aiztikts.");
      if (!deps.permits.take(job.id, job.account, previous)) throw new Error("Šī atļauja jau ir izmantota.");
      granted = true;
      deps.guard.allowOnce(job.account);
      deps.log("csdd_permit_granted", { id: job.id, konts: job.account });
    }
    const res = await deps.runScript("sync", syncInput(ctx, known));
    if (job.kind === "login" && deps.guard.check(job.account).status !== "ok") throw new Error(res?.error || "Pieslēgšanās neizdevās.");
    if (!res?.ok) throw new Error(res?.error || "CSDD numuru stāvokli nevarēja nolasīt.");
    await deps.api.plates(plateSnapshot([{ platesChecked: platesOfCtx(ctx), ...res }], new Date(deps.now()).toISOString()));
    ok = true;
  } catch (err) {
    error = (err instanceof Error ? err.message : String(err)).slice(0, 280);
  } finally {
    if (granted) {
      try {
        if (deps.guard.revokeOnce(job.account, previous)) error = `Mēģinājums netika izmantots: ${error || "pieslēgšanās lapa neatvērās"}`;
        const after = deps.guard.check(job.account);
        if (after.status === "stopped") error = after.message;
        deps.permits.settle(job.id);
      } catch (err) {
        deps.log("csdd_permit_settle_failed", { id: job.id, err: err instanceof Error ? err.message : "error" });
      }
    }
    if (leased) await deps.vpnRelease().catch((e) => deps.log("vpn_release_failed", { id: job.id, err: e instanceof Error ? e.message : "error" }));
  }
  await deps.api.csddResult(job.id, ok, error).catch((e) => deps.log("csdd_job_result_failed", { id: job.id, err: e instanceof Error ? e.message : "error" }));
  deps.log("csdd_job_done", { id: job.id, kind: job.kind, ok, error });
  return { outcome: ok ? "done" : "failed", error };
}
