import { describe, expect, it } from "vitest";

import {
  AUTODNA_HUMAN_PAGE_PATH,
  autodnaAwaitsHuman,
  autodnaHumanRelayInfo,
  autodnaHumanViewerUrl,
  autodnaNeedsHumanPush,
  reduceAutodnaProgress,
} from "@/lib/autodna-auto-logic";
import { autodnaGuardAwaitsHuman, autodnaPurchaseGuardFromRelay } from "@/lib/autodna-purchase-guard";
import { createAutodnaBrowser } from "@/relay/provin-autodna/lib/dna-flow.mjs";
import {
  HUMAN_VNC_TTL_MS,
  clipAround,
  createHumanVnc,
  fallbackClip,
  VNC_EMBED_ORIGIN,
  parseVncRequestPath,
  tokenLooksValid,
  vncViewerPath,
} from "@/relay/provin-autodna/lib/human-vnc.mjs";
import { createRelayCore } from "@/relay/provin-autodna/lib/relay-core.mjs";

const VIN = "WVWZZZ1JZXW000001";
const PDF_B64 = Buffer.from("%PDF-1.7\n% anonimizēts\n").toString("base64");

function fakeProcs() {
  const calls: string[] = [];
  return {
    calls,
    httpPort: 6094,
    async start({ clip }: { clip: string | null }) {
      calls.push(`start:${clip ?? "full"}`);
      return { ok: true };
    },
    stop() {
      calls.push("stop");
    },
  };
}

function humanWithClock(ttlMs = HUMAN_VNC_TTL_MS) {
  let t = Date.parse("2026-12-29T10:00:00Z");
  const procs = fakeProcs();
  const logs: string[] = [];
  const human = createHumanVnc({ procs, ttlMs, now: () => t, log: (m: string) => logs.push(m), setTimer: () => null, clearTimer: () => undefined } as never);
  return { human, procs, logs, advance: (ms: number) => (t += ms) };
}

describe("AutoDNA cilvēka solis: noVNC tokens", () => {
  it("tokens derīgs tikai līdz termiņam (<= 10 min), pēc tam x11vnc apturēts un ceļš 404", async () => {
    const { human, procs, advance } = humanWithClock();
    const out = await human.open({ vin: VIN, ref: "sess_123456" });
    expect(out.ok).toBe(true);
    expect(tokenLooksValid(out.token)).toBe(true);
    expect(human.valid(out.token)).toBe(true);
    expect(human.valid("a".repeat(64))).toBe(false);
    expect(human.valid("")).toBe(false);
    advance(9 * 60_000);
    expect(human.valid(out.token)).toBe(true);
    advance(60_000 + 1);
    expect(human.valid(out.token)).toBe(false);
    expect(human.view()).toEqual({ active: false });
    expect(procs.calls).toEqual(["start:1366x700+0+0", "stop"]);
  });

  it("garāks TTL netiek pieņemts (griesti 10 min); jauns skats atceļ veco tokenu", async () => {
    const { human, advance } = humanWithClock(60 * 60_000);
    const a = await human.open({});
    advance(HUMAN_VNC_TTL_MS + 1);
    expect(human.valid(a.token)).toBe(false);
    const b = await human.open({});
    const c = await human.open({});
    expect(human.valid(b.token)).toBe(false);
    expect(human.valid(c.token)).toBe(true);
    human.close();
    expect(human.valid(c.token)).toBe(false);
  });

  it("žurnālā tokena nav; skata ceļš ar resize=scale un WS ceļu zem /autodna", async () => {
    const { human, logs } = humanWithClock();
    const out = await human.open({ vin: VIN });
    human.close("tests");
    expect(logs.join("\n")).not.toContain(out.token);
    expect(out.viewerPath).toBe(vncViewerPath(out.token));
    expect(out.viewerPath).toMatch(/^\/vnc\/[a-f0-9]{64}\/vnc\.html\?/);
    expect(out.viewerPath).toContain("resize=scale");
    expect(out.viewerPath).toContain(`path=${encodeURIComponent(`autodna/vnc/${out.token}/`)}`);
    expect(vncViewerPath("nav-tokens")).toBe("");
  });

  it("ceļa parsēšana: ar /autodna prefiksu un bez; īss tokens - nē", () => {
    const t = "b".repeat(64);
    expect(parseVncRequestPath(`/autodna/vnc/${t}/vnc.html`)).toEqual({ token: t, rest: "/vnc.html" });
    expect(parseVncRequestPath(`/vnc/${t}`)).toEqual({ token: t, rest: "/" });
    expect(parseVncRequestPath(`/vnc/${"b".repeat(32)}/`)).toBeNull();
    expect(parseVncRequestPath("/health")).toBeNull();
  });

  it("telefonam rāda ~4:5 apgabalu, rūtiņa augšējā trešdaļā; nezināma vieta - lapas augšdaļa pilnā platumā", () => {
    // rūtiņas centrs (cy=282) -> 18% no apgabala augšas (126 px): y = 282 - 126 = 156
    expect(clipAround({ x: 400, y: 250, width: 300, height: 65 })).toBe("560x700+270+157");
    const m = /^(\d+)x(\d+)\+(\d+)\+(\d+)$/.exec(clipAround({ x: 400, y: 250, width: 300, height: 65 }) ?? "");
    expect(Number(m?.[1]) / Number(m?.[2])).toBeCloseTo(0.8, 5);
    // augšā: nekad virs ekrāna; apakšā: nekad ārpus ekrāna (900)
    expect(clipAround({ x: 0, y: 0, width: 300, height: 65 })).toBe("560x700+0+0");
    expect(clipAround({ x: 1300, y: 880, width: 60, height: 20 })).toBe("560x700+806+200");
    // Chrome josla (bounds.y) netiek rādīta
    expect(clipAround({ x: 400, y: 120, width: 300, height: 65 }, { bounds: { y: 85 } } as never)).toBe("560x700+270+85");
    expect(clipAround(null)).toBeNull();
    expect(clipAround({ x: 1, y: 1, width: 0, height: 10 })).toBeNull();
    expect(clipAround({ x: 5000, y: 10, width: 10, height: 10 })).toBeNull();
    expect(fallbackClip()).toBe("1366x700+0+0");
  });

  it("skatu drīkst iegult tikai https://www.provin.lv", () => {
    expect(VNC_EMBED_ORIGIN).toBe("https://www.provin.lv");
  });
});

/** Viltus pārlūks: pieraksta katru izsaukumu. Klikšķa / peles / tastatūras metožu nav vispār. */
function fakeBrowser(opts: {
  prechecks: Array<{ allowed: boolean; code?: string; photos: number | null; history: number | null; turnstile?: boolean }>;
  purchases?: Array<{ ok: boolean; clicked: boolean; code?: string }>;
  readyAfter?: number;
  credits?: number;
}) {
  const calls: string[] = [];
  let bought = false;
  let credits = opts.credits ?? 5;
  let checks = 0;
  let pi = 0;
  let pu = 0;
  return {
    calls,
    async peekSession() {
      return { state: "active" };
    },
    async ensureSession() {
      return { state: "active" };
    },
    async account(vin = "") {
      calls.push("account");
      return { credits, bought: vin ? bought : false };
    },
    async precheck(_vin: string, o?: { reuse?: boolean }) {
      calls.push(`precheck${o?.reuse ? ":reuse" : ""}`);
      return opts.prechecks[Math.min(pi++, opts.prechecks.length - 1)];
    },
    async purchase(_vin: string, o?: { reuse?: boolean }) {
      calls.push(`purchase${o?.reuse ? ":reuse" : ""}`);
      const list = opts.purchases ?? [{ ok: true, clicked: true }];
      const out = list[Math.min(pu++, list.length - 1)];
      if (out.ok) {
        bought = true;
        credits -= 1;
      }
      return out;
    },
    async humanFocus() {
      calls.push("humanFocus");
      return { ok: true, box: null };
    },
    async humanCheckState() {
      calls.push("humanCheck");
      checks += 1;
      const ready = opts.readyAfter != null && checks >= opts.readyAfter;
      return { ready, pending: !ready, turnstile: !ready };
    },
    async downloadPdf() {
      calls.push("pdf");
      return bought ? { ok: true, base64: PDF_B64, size: 20 } : { ok: false, code: "not_in_history" };
    },
  };
}

const TURNSTILE = { allowed: false, code: "precheck_unavailable", photos: null, history: null, turnstile: true };
const RECORDS = { allowed: true, photos: 3, history: 2 };
const NO_RECORDS = { allowed: false, code: "precheck_no_records", photos: 0, history: 0 };

function makeCore(b: ReturnType<typeof fakeBrowser>) {
  let t = Date.parse("2026-12-29T10:00:00Z");
  const events: Record<string, unknown>[] = [];
  const h = humanWithClock();
  const core = createRelayCore({
    browser: b,
    notify: async (e: Record<string, unknown>) => void events.push(e),
    stateFile: "",
    now: () => new Date(t),
    sleep: async (ms: number) => {
      t += ms;
      h.advance(ms);
    },
    reportWaitMs: 0,
    human: h.human as never,
    humanWaitMs: 10 * 60_000,
    humanPollMs: 3000,
  });
  return { core, events, h, advance: (ms: number) => ((t += ms), h.advance(ms)) };
}

const states = (ev: Record<string, unknown>[]) => ev.filter((e) => e.kind === "job").map((e) => e.state);

describe("AutoDNA cilvēka solis: stāvokļu mašīna", () => {
  it("Turnstile priekšpārbaudē -> viens needs_human (bez tokena), gaida ik 3 s, pēc ķeksa turpina tajā pašā lapā un nopērk", async () => {
    const b = fakeBrowser({ prechecks: [TURNSTILE, RECORDS], readyAfter: 4 });
    const { core, events, h } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    const nh = events.filter((e) => e.state === "needs_human");
    expect(nh).toHaveLength(1);
    expect(JSON.stringify(nh[0])).not.toMatch(/[a-f0-9]{64}|viewerPath|vnc/);
    expect(nh[0]).toMatchObject({ code: "turnstile", where: "precheck" });
    expect(b.calls.filter((c) => c === "humanCheck")).toHaveLength(4);
    expect(b.calls).toEqual(["account", "precheck", "humanFocus", "humanCheck", "humanCheck", "humanCheck", "humanCheck", "precheck:reuse", "purchase:reuse", "account", "pdf"]);
    expect(states(events).at(-1)).toBe("result");
    // Skats aizvērts pēc darba; tokens vairs neder.
    expect(h.procs.calls).toEqual(["start:1366x700+0+0", "stop"]);
    expect(h.human.view()).toEqual({ active: false });
  });

  it("relejs rūtiņu nespiež: viltus pārlūkam nav nekādu klikšķa metožu, un kodols izsauc tikai lasīšanas soļus", async () => {
    const b = fakeBrowser({ prechecks: [TURNSTILE, RECORDS], readyAfter: 2 });
    const { core } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    const allowed = new Set(["account", "precheck", "precheck:reuse", "humanFocus", "humanCheck", "purchase:reuse", "pdf"]);
    expect(b.calls.every((c) => allowed.has(c))).toBe(true);
    // Pirkums (ar saviem aizsargiem) tikai pēc tam, kad lapa gatava un priekšpārbaude nolasīta no jauna.
    expect(b.calls.indexOf("purchase:reuse")).toBeGreaterThan(b.calls.indexOf("precheck:reuse"));
  });

  it("pēc ķeksa priekšpārbaude 0/0 -> precheck_no_records, NEPĒRK, VIN reģistrā nepaliek", async () => {
    const b = fakeBrowser({ prechecks: [TURNSTILE, NO_RECORDS], readyAfter: 1 });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    expect(events.at(-1)).toMatchObject({ state: "error", code: "precheck_no_records" });
    expect(core.purchasedVins()).toEqual({});
  });

  it("Turnstile pirkuma solī -> cilvēka solis, tad purchase() vēlreiz ar tiem pašiem aizsargiem; nekad divreiz", async () => {
    const b = fakeBrowser({
      prechecks: [RECORDS],
      purchases: [{ ok: false, clicked: false, code: "turnstile" }, { ok: true, clicked: true }],
      readyAfter: 1,
    });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.filter((c) => c.startsWith("purchase"))).toEqual(["purchase", "purchase:reuse"]);
    expect(events.filter((e) => e.state === "needs_human")).toHaveLength(1);
    expect(states(events).at(-1)).toBe("result");
    expect(Object.keys(core.purchasedVins())).toEqual([VIN]);
    // Tas pats VIN vēlreiz: AutoDNA rāda nopirktu -> lejupielāde, nevis pirkums.
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase", requestId: "otrs" });
    await core.tick();
    expect(b.calls.filter((c) => c.startsWith("purchase"))).toHaveLength(2);
  });

  it("pēc ķeksa pirkuma lapa citāda (nav kredītu izvēles) -> nepērk, klusi atliek", async () => {
    const b = fakeBrowser({
      prechecks: [TURNSTILE, RECORDS],
      purchases: [{ ok: false, clicked: false, code: "no_credit_option" }],
      readyAfter: 1,
    });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(states(events)).not.toContain("error");
    expect(core.purchasedVins()).toEqual({});
  });

  it("10 min neviens neieliek ķeksi -> skats aizvērts, klusa atkārtošana; skats atveras no jauna, push tikai pirmajā reizē", async () => {
    const b = fakeBrowser({ prechecks: [TURNSTILE] });
    const { core, events, h, advance } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.filter((c) => c === "humanCheck")).toHaveLength(200);
    expect(h.procs.calls).toEqual(["start:1366x700+0+0", "stop"]);
    expect(states(events)).not.toContain("error");
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    // nākamais mēģinājums pēc 4 min: skats atkal atveras (rūtiņa joprojām), bet push (repeat) vairs nav
    const info = core.humanInfo() as { nextAttemptAt?: string; ref?: string };
    expect(info).toMatchObject({ ref: "sess_123456", vin: VIN, attempt: 2 });
    expect(typeof info.nextAttemptAt).toBe("string");
    advance(5 * 60_000);
    await core.tick();
    const asks = events.filter((e) => e.state === "needs_human");
    expect(asks).toHaveLength(2);
    expect(asks.map((e) => e.repeat)).toEqual([false, true]);
    expect(h.procs.calls).toEqual(["start:1366x700+0+0", "stop", "start:1366x700+0+0", "stop"]);
  });

  it("bez cilvēka skata (noklusējums): Turnstile -> gaida pirkumu telefonā, skats netiek atvērts", async () => {
    const b = fakeBrowser({ prechecks: [TURNSTILE] });
    const events: Record<string, unknown>[] = [];
    const core = createRelayCore({ browser: b, notify: async (e: Record<string, unknown>) => void events.push(e), stateFile: "", sleep: async () => undefined, reportWaitMs: 0 });
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls).not.toContain("humanFocus");
    expect(states(events)).not.toContain("needs_human");
    expect(states(events)).toContain("waiting_phone");
  });
});

describe("AutoDNA cilvēka solis: pārlūka soļi neklikšķina", () => {
  /** Viltus Playwright lapa: jebkura cita metode kā url/evaluate/isClosed/context tiek pierakstīta kā pārkāpums. */
  function fakePage(snapshot: Record<string, unknown>) {
    const used: string[] = [];
    const ctx = { pages: () => [page] };
    const base = {
      url: () => `https://www.autodna.lv/vin/${VIN}`,
      isClosed: () => false,
      context: () => ctx,
      evaluate: async () => snapshot,
      frames: () => [] as unknown[],
      mainFrame: () => null,
    };
    const page: Record<string, unknown> = new Proxy(base, {
      get(target, prop: string | symbol) {
        // `await` pārbauda `then` - lapa nav solījums.
        if (typeof prop === "symbol" || prop === "then") return undefined;
        if (prop in target) return (target as Record<string, unknown>)[prop];
        used.push(prop);
        return () => {
          throw new Error(`neatļauts: ${prop}`);
        };
      },
    });
    return { page, ctx, used };
  }

  it("humanCheckState / humanFocus lieto tikai lapas nolasīšanu (bez click / mouse / keyboard / goto / reload)", async () => {
    const { ctx, used } = fakePage({ pending: false, turnstile: false, vinOnPage: VIN, creditOption: { present: true }, payButtons: [] });
    const br = createAutodnaBrowser({ getContext: async () => ctx, email: "", password: "", log: () => undefined, debugDir: "/nonexistent" });
    expect(await br.humanCheckState(VIN)).toMatchObject({ ready: true });
    await br.humanFocus(VIN);
    expect(used).toEqual([]);
  });

  it("neizdevies nolasījums nav «gatavs»; Turnstile vēl redzams - nav gatavs", async () => {
    const a = fakePage({ pending: false, turnstile: false, creditOption: { present: false }, payButtons: [] });
    const br = createAutodnaBrowser({ getContext: async () => a.ctx, email: "", password: "", log: () => undefined, debugDir: "/nonexistent" });
    expect((await br.humanCheckState(VIN)).ready).toBe(false);
    const b2 = fakePage({ pending: true, turnstile: true, vinOnPage: VIN, creditOption: { present: false }, payButtons: [] });
    const br2 = createAutodnaBrowser({ getContext: async () => b2.ctx, email: "", password: "", log: () => undefined, debugDir: "/nonexistent" });
    expect((await br2.humanCheckState(VIN)).ready).toBe(false);
  });
});

describe("AutoDNA cilvēka solis: PROVIN puse", () => {
  const T = "c".repeat(64);
  const base = "https://csdd-relay.provin.lv/autodna";

  it("noVNC saite tikai no aktīva skata, tikai ar mūsu hostu un tīru ceļu", () => {
    const path = `/vnc/${T}/vnc.html?autoconnect=true&resize=scale&path=autodna%2Fvnc%2F${T}%2F`;
    expect(autodnaHumanViewerUrl(base, { active: true, viewerPath: path })).toBe(`${base}${path}`);
    expect(autodnaHumanViewerUrl(base, { active: false, viewerPath: path })).toBeNull();
    expect(autodnaHumanViewerUrl(base, { active: true, viewerPath: "//evil.example/x" })).toBeNull();
    expect(autodnaHumanViewerUrl(base, { active: true, viewerPath: `/vnc/${T}/vnc.html?x=<script>` })).toBeNull();
    expect(autodnaHumanViewerUrl(base, { active: true, viewerPath: path, expiresAt: "2020-01-01T00:00:00Z" })).toBeNull();
    expect(autodnaHumanViewerUrl("http://x", { active: true, viewerPath: path })).toBeNull();
  });

  it("push: viena ziņa uz pasūtījumu (tag), saite uz admina lapu bez tokena", () => {
    const m = autodnaNeedsHumanPush("sess_123456", VIN);
    expect(m.title).toBe("AutoDNA: ieliec ķeksi");
    expect(m.url).toBe(AUTODNA_HUMAN_PAGE_PATH);
    expect(m.tag).toBe("autodna-human-sess_123456");
    expect(m.audience).toBe("pro");
    expect(JSON.stringify(m)).not.toContain(VIN);
  });

  it("needs_human notikums -> aktīvs stāvoklis ar ziņu; pēc tam progress noņem turnstile kodu", () => {
    const ev = { kind: "job" as const, jobId: "j1", ref: "sess_123456", vin: VIN, jobKind: "purchase" as const };
    const s1 = reduceAutodnaProgress(null, { ...ev, state: "needs_human" }, "2026-12-29T10:00:00Z");
    expect(s1).toMatchObject({ state: "checking", code: "turnstile" });
    const s2 = reduceAutodnaProgress(s1, { ...ev, state: "purchasing" }, "2026-12-29T10:01:00Z");
    expect(s2.state).toBe("purchasing");
    expect(s2.code).toBeUndefined();
  });

  it("admina lapas stāvoklis: tikai droši lauki, nākamais mēģinājums nākotnē, nezināmais atmests", () => {
    const path = `/vnc/${T}/vnc.html?autoconnect=true&resize=scale`;
    const soon = new Date(Date.now() + 3 * 60_000).toISOString();
    const out = autodnaHumanRelayInfo(base, { active: true, viewerPath: path, ref: "sess_123456", vin: VIN, cf: "failed", nextAttemptAt: soon, attempt: 2, attemptsMax: 9, evil: "x" });
    expect(out).toEqual({ viewerUrl: `${base}${path}`, ref: "sess_123456", vin: VIN, cf: "failed", nextAttemptAt: soon, attempt: 2, attemptsMax: 9 });
    const idle = autodnaHumanRelayInfo(base, { active: false, nextAttemptAt: soon, cf: "bad" });
    expect(idle).toEqual({ viewerUrl: null, nextAttemptAt: soon });
    expect(autodnaHumanRelayInfo(base, { active: false, nextAttemptAt: "2020-01-01T00:00:00Z" })).toEqual({ viewerUrl: null });
    expect(autodnaHumanRelayInfo(base, null)).toEqual({ viewerUrl: null });
  });

  it("«gaida ķeksi» = checking + turnstile; Cloudflare noraidījums maina ziņu; kļūda ar to pašu kodu nav «gaida»", () => {
    const ev = { kind: "job" as const, jobId: "j1", ref: "sess_123456", vin: VIN, jobKind: "purchase" as const, state: "needs_human" as const };
    const ok = reduceAutodnaProgress(null, ev, "2026-12-29T10:00:00Z");
    const bad = reduceAutodnaProgress(null, { ...ev, cf: "failed" }, "2026-12-29T10:00:00Z");
    expect(autodnaAwaitsHuman(ok)).toBe(true);
    expect(ok.message).not.toMatch(/Cloudflare/);
    expect(bad.message).toMatch(/Cloudflare noraidīja/);
    expect(autodnaAwaitsHuman({ state: "error", code: "turnstile" })).toBe(false);
    expect(autodnaAwaitsHuman(null)).toBe(false);
  });

  it("Vercel aizsargs: releja Turnstile nodod relejam tikai pirkumam; «nav ierakstu» aptur vienmēr", () => {
    const ts = autodnaPurchaseGuardFromRelay({ allowed: false, code: "precheck_unavailable", photos: null, history: null, reason: "turnstile" });
    expect(ts.turnstile).toBe(true);
    expect(autodnaGuardAwaitsHuman(ts, "purchase")).toBe(true);
    expect(autodnaGuardAwaitsHuman(ts, "report")).toBe(false);
    const none = autodnaPurchaseGuardFromRelay({ allowed: false, code: "precheck_no_records", photos: 0, history: 0, reason: "turnstile" });
    expect(autodnaGuardAwaitsHuman(none, "purchase")).toBe(false);
    const plain = autodnaPurchaseGuardFromRelay({ allowed: false, code: "precheck_unavailable", photos: null, history: null });
    expect(autodnaGuardAwaitsHuman(plain, "purchase")).toBe(false);
    expect(autodnaGuardAwaitsHuman({ ...ts, source: "live" }, "purchase")).toBe(false);
  });
});

describe("AutoDNA cilvēka solis: Cloudflare noraidījums un iegulšana", () => {
  it("humanFocus: «Verifikācija neizdevās» -> lapa pārlādēta (nekādu klikšķu), stāvoklis failed", async () => {
    const used: string[] = [];
    const frame = { url: () => "https://challenges.cloudflare.com/cdn-cgi/x", evaluate: async () => "Verifikācija neizdevās Problēmu novēršana" };
    const main = {};
    const base = {
      url: () => `https://www.autodna.lv/vin/${VIN}`,
      isClosed: () => false,
      frames: () => [main, frame],
      mainFrame: () => main,
      evaluate: async () => ({ pending: false, turnstile: false }),
      waitForTimeout: async () => undefined,
      reload: async () => {
        used.push("reload");
      },
    };
    const page: Record<string, unknown> = new Proxy(base, {
      get(t, prop: string | symbol) {
        if (typeof prop === "symbol" || prop === "then") return undefined;
        if (prop in t) return (t as Record<string, unknown>)[prop];
        if (prop === "context") return () => ({ pages: () => [page] });
        used.push(String(prop));
        return () => {
          throw new Error(`neatļauts: ${String(prop)}`);
        };
      },
    });
    const br = createAutodnaBrowser({ getContext: async () => ({ pages: () => [page] }) as never, email: "", password: "", log: () => undefined, debugDir: "/nonexistent" });
    const out = await br.humanFocus(VIN);
    expect(out).toMatchObject({ ok: true, cf: "failed" });
    expect(used.filter((u) => u !== "reload")).toEqual([]);
    expect(used).toContain("reload");
  });

  it("releja noVNC atbildei iegulšana atļauta tikai no admina domēna", async () => {
    const src = (await import("node:fs")).readFileSync("relay/provin-autodna/lib/human-vnc.mjs", "utf8");
    expect(src).toContain("frame-ancestors ${VNC_EMBED_ORIGIN}");
    expect(src).toMatch(/x-frame-options\|content-security-policy/);
  });
});
