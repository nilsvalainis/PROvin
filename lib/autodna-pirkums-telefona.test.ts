import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AutodnaAutoStatus } from "@/lib/autodna-auto-types";
import { isAutodnaAutoActive } from "@/lib/autodna-auto-types";
import {
  autodnaAwaitsPhone,
  autodnaBuyOnPhonePush,
  autodnaPrecheckLine,
  autodnaStatusIsStuck,
  decideAutodnaStart,
  reduceAutodnaProgress,
} from "@/lib/autodna-auto-logic";
import { parseAutodnaAutoStatus } from "@/lib/autodna-auto-store";
import { createRelayCore } from "@/relay/provin-autodna/lib/relay-core.mjs";

// Lielā importu ķēde (autodna-auto) pirmajā ielādē ir lēna.
vi.setConfig({ testTimeout: 30_000 });

const store = new Map<string, AutodnaAutoStatus>();
const pushes: Array<{ title: string; body: string; url: string }> = [];
vi.mock("@/lib/autodna-auto-store", async (orig) => ({
  ...(await orig<typeof import("@/lib/autodna-auto-store")>()),
  readAutodnaAutoStatus: async (id: string) => store.get(id) ?? null,
  writeAutodnaAutoStatus: async (id: string, s: AutodnaAutoStatus) => {
    store.set(id, s);
    return { ok: true };
  },
  readAutodnaBalance: async () => null,
  writeAutodnaBalance: async () => ({ ok: true }),
}));
vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: async (m: { title: string; body: string; url: string }) => {
    pushes.push(m);
    return { sent: 1, removed: 0 };
  },
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => null,
  isSafeOrderDraftSessionId: (id: string) => /^[a-zA-Z0-9_]+$/.test(id),
}));
vi.mock("@/lib/dropbox-client", () => ({ getDropboxClient: () => null }));

const VIN = "WVWZZZ1JZXW000001";
const VIN2 = "WVWZZZ1JZXW000002";
const PDF_B64 = Buffer.from("%PDF-1.7\n% anonimizēts\n").toString("base64");
const TURNSTILE = { allowed: false, code: "precheck_unavailable", photos: null, history: null, turnstile: true };

/** Viltus pārlūks: pieraksta katru izsaukumu; /vin lapu (precheck / purchase) ir iespējams saskaitīt. */
function fakeBrowser(opts: { boughtAfterPolls?: number; prechecks?: Array<Record<string, unknown>> } = {}) {
  const calls: string[] = [];
  const bought = new Set<string>();
  let polls = 0;
  return {
    calls,
    bought,
    async peekSession() {
      return { state: "active" };
    },
    async ensureSession() {
      return { state: "active" };
    },
    async account(vin = "") {
      calls.push("account");
      return { credits: 5, bought: vin ? bought.has(vin) : false };
    },
    async precheck(vin: string) {
      calls.push(`precheck:${vin}`);
      return (opts.prechecks ?? [TURNSTILE])[0];
    },
    async purchase() {
      calls.push("purchase");
      return { ok: true, clicked: true };
    },
    async boughtInHistory(vin: string) {
      calls.push(`history:${vin}`);
      polls += 1;
      if (opts.boughtAfterPolls != null && polls >= opts.boughtAfterPolls) bought.add(vin);
      return bought.has(vin);
    },
    async downloadPdf(vin: string) {
      calls.push("pdf");
      return bought.has(vin) ? { ok: true, base64: PDF_B64, size: 20 } : { ok: false, code: "not_in_history" };
    },
  };
}

function makeCore(b: ReturnType<typeof fakeBrowser>) {
  let t = Date.parse("2026-12-29T10:00:00Z");
  const events: Record<string, unknown>[] = [];
  const core = createRelayCore({
    browser: b as never,
    notify: async (e: Record<string, unknown>) => void events.push(e),
    stateFile: "",
    now: () => new Date(t),
    sleep: async (ms: number) => void (t += ms),
    reportWaitMs: 0,
  });
  return { core, events, advance: (ms: number) => void (t += ms) };
}

const jobStates = (ev: Record<string, unknown>[]) => ev.filter((e) => e.kind === "job").map((e) => e.state);
const MIN = 60_000;

describe("AutoDNA pirkums telefonā: relejs", () => {
  it("rūtiņa -> viens waiting_phone; pēc tam /vin lapa vairs netiek atvērta (nav precheck / purchase), tikai konta saraksts", async () => {
    const b = fakeBrowser();
    const { core, events, advance } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(jobStates(events)).toEqual(["checking", "waiting_phone"]);
    expect(events.filter((e) => e.state === "waiting_phone")).toHaveLength(1);
    expect(b.calls.filter((c) => c.startsWith("precheck"))).toHaveLength(1);
    for (let i = 0; i < 8; i++) {
      advance(MIN);
      await core.tick();
    }
    expect(b.calls.filter((c) => c.startsWith("precheck"))).toHaveLength(1);
    expect(b.calls).not.toContain("purchase");
    expect(b.calls.filter((c) => c === `history:${VIN}`).length).toBeGreaterThanOrEqual(7);
    // Klusi: neviena jauna notikuma gaidīšanas laikā.
    expect(jobStates(events)).toEqual(["checking", "waiting_phone"]);
  });

  it("relejs brīvs starp pārbaudēm: tick pirms laika neko nedara, cits VIN tiek apstrādāts", async () => {
    const b = fakeBrowser({ prechecks: [TURNSTILE] });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    const before = b.calls.length;
    expect(await core.tick()).toBe(false);
    expect(b.calls.length).toBe(before);
    expect(core.stats().busy).toBe(false);
    b.bought.add(VIN2);
    core.enqueue({ ref: "sess_654321", vin: VIN2, kind: "report" });
    await core.tick();
    expect(events.some((e) => e.vin === VIN2 && e.state === "result")).toBe(true);
  });

  it("biežums: ik 60 s pirmās 15 min, tad ik 3 min", async () => {
    const b = fakeBrowser();
    const { core, advance } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    const count = () => b.calls.filter((c) => c.startsWith("history")).length;
    advance(59_000);
    await core.tick();
    expect(count()).toBe(0);
    advance(1_000);
    await core.tick();
    expect(count()).toBe(1);
    // 15 min no sākuma: ~14 pārbaudes pēc 1., tālāk ik 3 min
    for (let i = 0; i < 14; i++) {
      advance(MIN);
      await core.tick();
    }
    const atFifteen = count();
    expect(atFifteen).toBe(15);
    advance(MIN);
    await core.tick();
    expect(count()).toBe(atFifteen); // pēc loga jau 3 min solis
    advance(2 * MIN);
    await core.tick();
    expect(count()).toBe(atFifteen + 1);
  });

  it("VIN parādās kontā -> atskaite ielasīta, relejs NEPĒRK un otrreiz arī nepirks", async () => {
    const b = fakeBrowser({ boughtAfterPolls: 3 });
    const { core, events, advance } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    for (let i = 0; i < 3; i++) {
      advance(MIN);
      await core.tick();
    }
    expect(jobStates(events)).toEqual(["checking", "waiting_phone", "waiting_report", "downloading", "result"]);
    expect(events.find((e) => e.state === "result")).toMatchObject({ existing: false });
    expect(b.calls).not.toContain("purchase");
    expect((core.purchasedVins() as Record<string, unknown>)[VIN]).toMatchObject({ via: "phone" });
    // Jauns pirkuma pieprasījums tam pašam VIN: konts to rāda kā nopirktu -> tikai lejupielāde.
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase", requestId: "otrs" });
    await core.tick();
    expect(b.calls).not.toContain("purchase");
    expect(b.calls.filter((c) => c.startsWith("precheck"))).toHaveLength(1);
  });

  it("60 min bez pirkuma -> gala stāvoklis not_bought (nav error), pārbaudes beidzas", async () => {
    const b = fakeBrowser();
    const { core, events, advance } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    for (let i = 0; i < 70; i++) {
      advance(MIN);
      await core.tick();
    }
    expect(jobStates(events)).toEqual(["checking", "waiting_phone", "not_bought"]);
    expect(jobStates(events)).not.toContain("error");
    const polls = b.calls.filter((c) => c.startsWith("history")).length;
    advance(10 * MIN);
    await core.tick();
    expect(b.calls.filter((c) => c.startsWith("history")).length).toBe(polls);
    expect(core.stats().queued).toBe(0);
    // Esošā «ielādēt nopirkto» (report) joprojām darbojas bez /vin lapas.
    b.bought.add(VIN);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "report", requestId: "ielade" });
    await core.tick();
    expect(events.at(-1)).toMatchObject({ state: "result" });
    expect(b.calls.filter((c) => c.startsWith("precheck"))).toHaveLength(1);
    expect(b.calls).not.toContain("purchase");
  });

  it("pārlūka kļūda pārbaudē nenogalina uzdevumu (klusi mēģina vēlreiz)", async () => {
    const b = fakeBrowser();
    const { core, events, advance } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    b.boughtInHistory = async () => {
      throw new Error("chrome nokrita");
    };
    advance(MIN);
    await core.tick();
    expect(jobStates(events)).not.toContain("error");
  });
});

describe("AutoDNA pirkums telefonā: PROVIN puse", () => {
  beforeEach(() => {
    store.clear();
    pushes.length = 0;
  });

  it("waiting_phone -> aktīvs stāvoklis, bez koda; not_bought nav aktīvs un nav kļūda", () => {
    const now = "2026-12-29T10:00:00.000Z";
    const w = reduceAutodnaProgress(null, { kind: "job", jobId: "j1", ref: "sess_123456", vin: VIN, jobKind: "purchase", state: "waiting_phone", precheck: { photos: null, history: 2 } }, now);
    expect(w.state).toBe("waiting_phone");
    expect(autodnaAwaitsPhone(w)).toBe(true);
    expect(isAutodnaAutoActive(w)).toBe(true);
    expect(autodnaPrecheckLine(w.precheck)).toBe("vēstures ieraksti 2");
    const n = reduceAutodnaProgress(w, { kind: "job", jobId: "j1", ref: "sess_123456", vin: VIN, jobKind: "purchase", state: "not_bought" }, now);
    expect(n.state).toBe("not_bought");
    expect(isAutodnaAutoActive(n)).toBe(false);
    expect(n.code).toBeUndefined();
    // Pēc gala stāvokļa drīkst sākt no jauna (arī «ielādēt nopirkto»).
    expect(decideAutodnaStart(n, { vin: VIN, kind: "report", requestId: "x" }).start).toBe(true);
  });

  it("gaidīšana telefonā netiek uzskatīta par iestrēgušu pirmās 65 min; pēc tam drīkst sākt no jauna", () => {
    const at = "2026-12-29T10:00:00.000Z";
    const s: AutodnaAutoStatus = { state: "waiting_phone", vin: VIN, jobId: "j1", updatedAt: at };
    const t0 = Date.parse(at);
    expect(autodnaStatusIsStuck(s, t0 + 50 * MIN)).toBe(false);
    expect(decideAutodnaStart(s, { vin: VIN, kind: "purchase", requestId: "b" }, t0 + 50 * MIN)).toMatchObject({ start: false, reason: "active" });
    expect(autodnaStatusIsStuck(s, t0 + 66 * MIN)).toBe(true);
    expect(autodnaStatusIsStuck({ ...s, state: "checking" }, t0 + 21 * MIN)).toBe(true);
  });

  it("push: viens uz uzdevumu, ar VIN beigām un saiti uz to pašu lapu ar ?ref=; atkārtots notikums otru nesūta", async () => {
    const { handleAutodnaRelayEvent } = await import("@/lib/autodna-auto");
    const ev = { kind: "job" as const, jobId: "j1", ref: "sess_123456", vin: VIN, jobKind: "purchase" as const, state: "waiting_phone" as const };
    await handleAutodnaRelayEvent(ev);
    await handleAutodnaRelayEvent(ev);
    expect(pushes).toHaveLength(1);
    expect(pushes[0].title).toBe("AutoDNA: nopērc atskaiti");
    expect(pushes[0].body).toContain("…000001");
    expect(pushes[0].url).toBe("/admin/autodna/cilveks?ref=sess_123456");
    expect(autodnaBuyOnPhonePush("sess_123456", VIN).url).toBe(pushes[0].url);
    // not_bought: bez push (nav kļūdas trokšņa)
    await handleAutodnaRelayEvent({ ...ev, state: "not_bought" });
    expect(pushes).toHaveLength(1);
    expect(store.get("sess_123456")?.state).toBe("not_bought");
  });

  it("krātuve saglabā priekšpārbaudes skaitļus lapai", () => {
    const parsed = parseAutodnaAutoStatus({ state: "waiting_phone", updatedAt: "2026-12-29T10:00:00.000Z", precheck: { photos: 0, history: 2 } });
    expect(parsed?.precheck).toMatchObject({ photos: 0, history: 2 });
    expect(autodnaPrecheckLine(parsed?.precheck)).toBe("Arhīva foto 0, vēstures ieraksti 2");
    expect(parseAutodnaAutoStatus({ state: "not_bought", updatedAt: "2026-12-29T10:00:00.000Z" })?.state).toBe("not_bought");
  });
});
