// Pavadzīmju dežūra: uzrauga lēmumi bez IO (testi: lib/iriss-dezura.test.ts). Apraksts: README-dezura.md.
// Ieeja ir momentuzņēmums (servisi, VPN, konti, pieprasījumi, darbu žurnāls), izeja - soļu saraksts. Neviens solis CSDD neraksta:
// pieprasījumu atdod rindā serveris (lib/iriss-waybill-duty.ts), izraksta tikai worker. allow-once, «Anulēt», «Pārtraukt» te nav.

export const LIMITS = Object.freeze({
  restartsPerHour: 3,
  restartGapMs: 5 * 60_000,
  retries: 2,
  retryGapMs: [2 * 60_000, 6 * 60_000],
  pdfTries: 4,
  pdfGapMs: 10 * 60_000,
  agentPerRequest: 2,
  agentPerDay: 12,
  agentGapMs: 3 * 60_000,
  /** Claude neatbild: tik ilgi nemēģina. */
  agentDownMs: 30 * 60_000,
  requestMaxAgeMs: 6 * 3_600_000,
  queuedStuckMs: 5 * 60_000,
  /** Jautājums pieprasītājam bez atbildes. */
  remindMs: 30 * 60_000,
  /** Garākais godīgais darbs: 5 soļi pa 3 min. */
  workingStuckMs: 16 * 60_000,
  workerSilentMs: 12 * 60_000,
  verifyAfterMs: 3 * 60_000,
});

const DAY_MS = 24 * 3_600_000;
export const WORKER = "iriss-waybill-worker";
export const VPN_CTL = "iriss-vpn-ctl";

/** Kļūdas veids no worker teksta. Tikai zināmas pārejošas kļūdas atkārto; viss nezināmais iet dežūraģentam. */
export function classifyError(reason) {
  const t = String(reason || "");
  if (/CSDD konts .*apturēts|bez atļaujas vēlreiz nepieslēdzos/i.test(t)) return "konts";
  if (/serverī jāpārbauda VPN konts|vpn_start_blocked/i.test(t)) return "vpn";
  if (/CSDD aizņem|jau ir aktīva pavadzīme|joprojām aizņemts/i.test(t)) return "aiznemts";
  if (/auto ir tirdzniecības aktā/i.test(t)) return "no_akta";
  if (/akts (ar šo VIN )?nav atrasts/i.test(t)) return "akta_nav";
  if (/aktam vajag VIN/i.test(t)) return "vajag_vin";
  if (/pārstāv/i.test(t)) return "parstavis";
  if (/pirms mazāk nekā 30 min/i.test(t)) return "nesen";
  if (
    /taimaut|timeout|timed out|net::|ECONN|ETIMEDOUT|EAI_AGAIN|socket hang|fetch failed|navigation|(page|browser|context).{0,40}closed|serviss apstājās darba vidū|VPN neizdevās ieslēgt|VPN lieto|sesija beigusies|statusu nevarēja nolasīt|neatvērās|negaidīta lapa|notiek cita pieslēgšanās|sesiju lieto cits|siltā sesija/i.test(t)
  )
    return "parejoss";
  return "cits";
}

const QUEUED_RETURN = [
  [/numurs aizņemts/, "aiznemts"],
  [/pārstāv/, "parstavis"],
  [/aktam vajag VIN/, "vajag_vin"],
  [/termiņš beidzies/, "vecs"],
  [/nav auto/, "modelis"],
];

/** Darba žurnāls serverī (state/waybill-jobs): vai «Saglabāt» vai «Pārtraukt» bija nospiests un rezultāts nav zināms. */
export function ledgerFacts(save, stop, locked) {
  const clicked = save?.state === "saving" && save.clicked === true;
  const stopping = stop?.started === true && stop.done !== true;
  return {
    kind: clicked ? "save" : stopping ? "stop" : "",
    clickedAt: clicked ? save.at : stopping ? stop.at : "",
    oldStopped: stop?.done === true,
    /** Slēdzene bez ieraksta par klikšķi: neatkārtot, kamēr nav skaidrs. */
    unsafe: clicked || stopping || (locked && save?.state !== "saved"),
    saved: save?.state === "saved" ? { waybillNo: save.waybillNo || "", pdfPath: save.pdfPath || "" } : null,
  };
}

const ctxAccount = (plate) => (plate === "B192-7" ? "DZA" : "IRISS");

export function emptyState() {
  return { restarts: {}, vpnFailures: 0, retries: {}, pdf: {}, agent: { runs: {}, days: {}, downUntil: 0, lastAt: 0 }, csddErrors: [], seenErrors: {}, fixed: { retried: 0, chosen: 0, restarted: 0, verified: 0, pdf: 0 }, digestDay: "", rejected: {} };
}

/** Atmet ierakstus, kas vairs nevar ietekmēt lēmumu. */
export function pruneState(state, nowMs) {
  const s = { ...emptyState(), ...state };
  const fresh = (o, at) => Object.fromEntries(Object.entries(o).filter(([, v]) => nowMs - at(v) < 2 * DAY_MS));
  return {
    ...s,
    restarts: Object.fromEntries(Object.entries(s.restarts).map(([u, list]) => [u, list.filter((t) => nowMs - t < 3_600_000)])),
    retries: fresh(s.retries, (v) => v.at),
    pdf: fresh(s.pdf, (v) => v.at),
    seenErrors: fresh(s.seenErrors, (v) => v),
    rejected: fresh(s.rejected, (v) => v.at),
    csddErrors: s.csddErrors.filter((t) => nowMs - t < 3_600_000),
    agent: { ...s.agent, runs: fresh(s.agent.runs, (v) => v.at), days: Object.fromEntries(Object.entries(s.agent.days).slice(-3)) },
  };
}

/**
 * Viens uzrauga cikls. snap:
 *   nowMs, day (Rīgas datums), hour (Rīgas stunda ar daļu)
 *   units: { [WORKER]|[VPN_CTL]: { enabled, active } }
 *   vpn: vpn-ctl /status vai null
 *   accounts: { IRISS|DZA: { allowed, status, kind } }, quietAccounts: konti, par kuriem neziņo (apzināti apturēti)
 *   server: GET waybill-duty vai null (portāls neatbild)
 *   ledger: { [id]: ledgerFacts }, verify: { [id]: worker pārbaudes ieraksts }
 *   agentReady: vai dežūraģents ieslēgts, agentBusy
 * Atgriež { steps, problems, state }. Soļi: restart, act, verify, pdf, agent, digest.
 */
export function planCycle(snap, prev) {
  const { nowMs, units, vpn, accounts, server } = snap;
  const state = pruneState(prev, nowMs);
  const steps = [];
  const problems = [];
  const problem = (code, key, extra = {}) => problems.push({ key, code, requestId: "", konts: "", plate: "", car: "", waybillNo: "", ...extra });
  const about = (r) => ({ requestId: r.id, plate: r.plate, car: r.brandModel, waybillNo: r.waybillNo || r.oldWaybillNo });

  const worker = units[WORKER];
  const vpnCtl = units[VPN_CTL];
  if (!worker?.enabled || !vpnCtl?.enabled) return { steps, problems, state, note: "servisi izslēgti ar roku - neko nedaru" };

  // --- servisi
  const canRestart = (unit) => {
    const list = state.restarts[unit] || [];
    return list.length < LIMITS.restartsPerHour && nowMs - (list.at(-1) ?? 0) >= LIMITS.restartGapMs;
  };
  const restart = (unit, why) => {
    if ((state.restarts[unit] || []).length >= LIMITS.restartsPerHour) return problem("serviss", `serviss:${unit}`);
    if (canRestart(unit)) steps.push({ type: "restart", unit, why });
  };
  if (vpn) state.vpnFailures = Number(vpn.startFailures) || 0;
  if (state.vpnFailures >= 2) problem("vpn", "vpn");
  if (!vpnCtl.active || !vpn) {
    // vpn-ctl atmiņā glabā neveiksmīgos pieslēgumus; restarts tos aizmirstu un VPN kontu mēģinātu vēlreiz.
    if (state.vpnFailures > 0) {
      if (state.vpnFailures < 2) problem("vpn", "vpn");
    } else restart(VPN_CTL, vpnCtl.active ? "neatbild" : "apstājies");
  }

  // --- konti: tikai ziņo. Atļauju pieslēgties dod cilvēks.
  // «Mēģināt vienu reizi» (once) vai notiekoša pieslēgšanās: atļauja pieder tam mēģinājumam, dežūra nogaida iznākumu.
  const account = (plate) => {
    const a = accounts[ctxAccount(plate)];
    return { allowed: a?.allowed === true && a.status === "ok" };
  };
  for (const [name, a] of Object.entries(accounts)) {
    if (a.allowed || snap.quietAccounts.includes(name)) continue;
    const code = a.kind === "rejected" ? "konts_noraidits" : /^password/.test(a.kind || "") ? "konts_parole" : "konts_neskaidrs";
    problem(code, `konts:${name}`, { konts: name });
  }

  const loginRunning = Object.values(accounts).some((a) => a.status === "attempting" || a.status === "once");
  const seen = Date.parse(server?.worker?.seenAt || "");
  if (!worker.active) restart(WORKER, "apstājies");
  else if (server && !loginRunning && Number.isFinite(seen) && nowMs - seen > LIMITS.workerSilentMs) restart(WORKER, "neaptaujā portālu");

  if (!server) return { steps, problems, state, note: "portāls neatbild" };
  if (!server.enabled) return { steps: steps.filter((s) => s.type === "restart"), problems, state, note: "dežūra portālā izslēgta" };
  if (server.autoMode !== "live") return { steps, problems, state, note: "worker nav īstajā režīmā" };

  // --- pieprasījumi
  const since = (v) => nowMs - (Date.parse(v) || 0);
  const act = (r, action, count, extra = {}) => steps.push({ type: "act", id: r.id, expected: r.updatedAt, act: { action, ...extra }, count });
  let agentTaken = false;
  const needAgent = (r, why) => {
    const runs = state.agent.runs[r.id]?.n || 0;
    const today = state.agent.days[snap.day] || 0;
    const down = nowMs < state.agent.downUntil;
    const human = () => problem("cilveks", `cilveks:${r.id}`, about(r));
    if (!snap.agentReady || runs >= LIMITS.agentPerRequest) return human();
    if (down || today >= LIMITS.agentPerDay) return human();
    if (snap.agentBusy || agentTaken || nowMs - state.agent.lastAt < LIMITS.agentGapMs) return;
    agentTaken = true;
    steps.push({ type: "agent", id: r.id, why });
  };
  const retry = (r, gap) => {
    const t = state.retries[r.id] || { n: 0, at: 0 };
    if (t.n >= LIMITS.retries) return false;
    if (since(r.updatedAt) >= (gap ?? LIMITS.retryGapMs[t.n])) act(r, "retry", "retried");
    return true;
  };

  if (nowMs < state.agent.downUntil) problem("ai", "ai");

  let workerStuck = "";
  for (const r of [...server.requests].sort((a, b) => urgency(b) - urgency(a) || a.createdAt.localeCompare(b.createdAt))) {
    const led = snap.ledger[r.id] || { kind: "", unsafe: false, saved: null };
    if (r.status === "issued") {
      const t = state.pdf[r.id] || { n: 0, at: 0 };
      if (since(r.updatedAt) < LIMITS.pdfGapMs || nowMs - t.at < LIMITS.pdfGapMs) continue;
      if (t.n >= LIMITS.pdfTries) problem("pdf", `pdf:${r.id}`, about(r));
      // Cita izcelsme (izrakstīta ar roku) vai svešs numurs žurnālā: PDF no CSDD nemeklē.
      else steps.push({ type: "pdf", id: r.id, plate: r.plate, waybillNo: r.waybillNo, needPdf: !r.hasPdf });
      continue;
    }
    if (r.status === "in_progress") {
      if (since(r.stageAt || r.pickedAt) > LIMITS.workingStuckMs) workerStuck = "darbs iestrēdzis";
      continue;
    }
    if (r.waitsStop) continue;
    if (r.plate === "B192-7") {
      problem("dza", `dza:${r.id}`, { ...about(r), konts: "DZA" });
      continue;
    }
    // Cilvēks šai numurzīmei jau izveidoja jaunu pieprasījumu: veco neaiztiek, citādi būtu divas pavadzīmes.
    if (r.newer) continue;
    if (r.asks) {
      if (!r.reminded && since(r.updatedAt) >= LIMITS.remindMs) act(r, "remind", "");
      continue;
    }
    if (r.refusal) {
      problem("cilveks", `cilveks:${r.id}`, about(r));
      continue;
    }
    // Nezināms rezultāts: tikai lasīšanas pārbaude. Arī tad, ja serveris domā citādi, bet žurnālā klikšķis ir.
    if (r.checkCsdd || led.unsafe) {
      const v = snap.verify[r.id];
      if (r.checkCsdd && led.kind && account(r.plate).allowed && (!v || v.state === "open")) {
        if (!v && since(led.clickedAt) >= LIMITS.verifyAfterMs) steps.push({ type: "verify", id: r.id, request: verifyRequest(r, led) });
        continue;
      }
      if (r.checkCsdd && v?.state === "absent") {
        act(r, "verified_absent", "verified", { proof: { plate: r.plate, clickedAt: v.clickedAt, firstAt: v.checks[0].at, lastAt: v.checks.at(-1).at, checks: v.checks.length, control: true, oldStopped: v.oldStopped === true } });
        continue;
      }
      if (r.checkCsdd && (v?.state === "stop_active" || v?.state === "stop_closed")) {
        act(r, "verified_stop", "verified", { stopped: v.state === "stop_closed", checkedAt: v.checks.at(-1).at });
        continue;
      }
      if (v?.state === "issued") continue; // worker ziņo rezultātu
      if (r.checkCsdd && led.kind && !account(r.plate).allowed) continue; // par kontu jau ziņots
      problem("nezinams", `nezinams:${r.id}`, about(r));
      continue;
    }
    if (since(r.createdAt) > LIMITS.requestMaxAgeMs) {
      if (r.status === "queued" && !r.standard) act(r, "return", "", { code: "vecs" });
      continue;
    }
    if (r.status === "queued") {
      if (r.standard) {
        // Konts, VPN vai cilvēks VPN: worker gaida pareizi, un par to jau ziņots.
        const free = account(r.plate).allowed && vpn && !vpn.blockedForWaybill && state.vpnFailures < 2;
        if (free && since(r.updatedAt) > LIMITS.queuedStuckMs) workerStuck ||= "rinda netiek ņemta";
        continue;
      }
      if (/citā darbā|nav rindā/.test(r.reason)) continue;
      const back = QUEUED_RETURN.find(([re]) => re.test(r.reason));
      if (back) act(r, "return", "", { code: back[1] });
      else if (/maršruts|komentārs/.test(r.reason)) needAgent(r, r.reason);
      else problem("cilveks", `cilveks:${r.id}`, about(r));
      continue;
    }
    // --- kļūda, kurā pierādīti nekas nav izveidots
    if (r.activeWaybillNo) continue; // atbildi dod pieprasītājs, poga jau ir
    const kind = classifyError(r.errorReason);
    if (kind === "parejoss") {
      const k = `${r.id}:${r.updatedAt}`;
      if (!state.seenErrors[k]) {
        state.seenErrors[k] = nowMs;
        state.csddErrors.push(nowMs);
      }
    }
    const urgent = /^STEIDZAMI/.test(r.errorReason);
    const failed = () => (urgent ? problem("bez_pavadzimes", `bez:${r.id}`, about(r)) : problem("cilveks", `cilveks:${r.id}`, about(r)));
    if (r.returned) continue; // jau atdots pieprasītājam
    if (kind === "konts") {
      if (account(r.plate).allowed && !retry(r, 0)) failed();
      continue;
    }
    if (kind === "vpn") {
      if (state.vpnFailures === 0 && vpn && !retry(r, 0)) failed();
      continue;
    }
    if (kind === "aiznemts") continue;
    if (state.rejected[r.id]?.updatedAt === r.updatedAt) {
      failed(); // serveris šo labojumu jau noraidīja
      continue;
    }
    if (!account(r.plate).allowed || state.vpnFailures >= 2) continue; // atkārtot nav jēgas; par to jau ziņots
    if (kind === "parejoss") {
      if (!retry(r, urgent ? 30_000 : undefined)) failed();
    } else if (kind === "nesen") {
      if (!retry(r, 31 * 60_000)) failed();
    } else if (kind === "no_akta") {
      if (r.hasVin && !r.tradeAct) act(r, "from_act", "chosen");
      else act(r, "return", "", { code: "vajag_vin" });
    } else if (kind === "akta_nav" || kind === "vajag_vin" || kind === "parstavis") act(r, "return", "", { code: kind });
    else if (r.kind === "stop") failed();
    else {
      needAgent(r, "CSDD kļūda");
      if (urgent) failed();
    }
  }
  if (workerStuck && worker.active && !loginRunning && !steps.some((s) => s.type === "restart")) restart(WORKER, workerStuck);
  if (state.csddErrors.length >= 3) problem("csdd", "csdd");

  if (snap.hour >= 8 && snap.hour < 9 && state.digestDay !== snap.day) steps.push({ type: "digest", fixed: state.fixed });
  return { steps, problems: [...new Map(problems.map((p) => [p.key, p])).values()], state, note: "" };
}

const urgency = (r) => (/^STEIDZAMI/.test(r.errorReason || "") ? 1 : 0);

function verifyRequest(r, led) {
  return {
    id: r.id,
    kind: led.kind,
    plate: r.plate,
    validHours: r.validHours,
    clickedAt: led.clickedAt,
    oldNo: r.oldWaybillNo,
    stopOnly: r.kind === "stop",
    oldStopped: led.oldStopped === true,
    state: "open",
    checks: [],
    failures: 0,
  };
}

/** Pēc izpildīta (vai noraidīta) soļa: skaitītāji. */
export function applyStep(state, step, result, nowMs, day) {
  const s = structuredClone(state);
  if (step.type === "restart") {
    (s.restarts[step.unit] ||= []).push(nowMs);
    if (result.ok) s.fixed.restarted += 1;
  }
  if (step.type === "act") {
    if (step.act.action === "retry") s.retries[step.id] = { n: (s.retries[step.id]?.n || 0) + 1, at: nowMs };
    if (result.ok && step.count) s.fixed[step.count] += 1;
    if (!result.ok && !/tikmēr/.test(result.error || "")) s.rejected[step.id] = { updatedAt: step.expected, at: nowMs };
  }
  if (step.type === "pdf") {
    s.pdf[step.id] = { n: (s.pdf[step.id]?.n || 0) + 1, at: nowMs };
    if (result.ok && !result.queued) s.fixed.pdf += 1;
  }
  if (step.type === "agent") {
    // Skaita pirms palaišanas: arī avarējusi palaišana ir mēģinājums.
    s.agent.runs[step.id] = { n: (s.agent.runs[step.id]?.n || 0) + 1, at: nowMs };
    s.agent.days[day] = (s.agent.days[day] || 0) + 1;
    s.agent.lastAt = nowMs;
  }
  if (step.type === "digest" && result.ok) {
    s.digestDay = day;
    s.fixed = emptyState().fixed;
  }
  return s;
}

/** Aģenta palaišanas iznākums. down: Claude nav pieejams (limits, pieslēgšanās, taimauts). */
export function applyAgentOutcome(state, outcome, nowMs) {
  const s = structuredClone(state);
  s.agent.downUntil = outcome.down ? nowMs + LIMITS.agentDownMs : 0;
  if (outcome.acted) s.fixed.chosen += 1;
  return s;
}
