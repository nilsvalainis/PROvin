/** AI kritiķis FLASH MAX pārbaudē ar viltotu AI un izdomātu pasūtījumu. */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ critic: vi.fn(), opus: vi.fn(), readDraft: vi.fn(), key: vi.fn() }));
vi.mock("@/lib/admin-ai-dispatch", () => ({ adminGenerateJsonText: m.critic }));
vi.mock("@/lib/flash-max-final-review-server", () => ({ runFlashMaxFinalReview: m.opus }));
vi.mock("@/lib/admin-ai", () => ({ getAnthropicApiKeyFromEnv: m.key }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: async () => ({ ok: true }) }));
vi.mock("@/lib/admin-order-draft-store", async (orig) => ({ ...(await orig<object>()), readOrderDraftUncached: m.readDraft }));

import { runFlashMaxReview } from "@/lib/admin-bg-jobs-flashmax-server";
import type { FlashMaxChainInput } from "@/lib/admin-bg-jobs-flashmax";
import { AI_CRITIC_MAX_INPUT_CHARS, AI_CRITIC_MAX_TOKENS, runAiCritic } from "@/lib/ai-critic";
import { aiCriticMonthlyCapUsd, reserveAiCriticUsd } from "@/lib/ai-critic-budget";
import { emptyOrderDraftWorkspace } from "@/lib/admin-order-draft-block-write-core";

const TEXT = "Turbīna jāpārbauda servisā. Stūres iekārta bojāta sadursmē ar koku. Kārbas darbība jāpārbauda siltā stāvoklī.";
const BAD = "Stūres iekārta bojāta sadursmē ar koku.";
const FIELDS = [{ id: "technical_risks", label: "Riski", text: TEXT }];
const INPUT = { steps: [], operatorNotes: "", ctx: { vin: "", listingUrl: "", customerName: "", notes: "" } } as unknown as FlashMaxChainInput;
const answer = (find: string, replace = "") =>
  JSON.stringify({ findings: [{ field: "technical_risks", kind: "nepamatots", reason: "Datos tā nav.", find, replace }] });

let dir = "";
beforeEach(async () => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  dir = await mkdtemp(path.join(os.tmpdir(), "crit-"));
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("AI_CRITIC_ENABLED", "1");
  m.key.mockReturnValue("fake");
  m.readDraft.mockResolvedValue({ workspace: { ...emptyOrderDraftWorkspace(), tehniskoRiskuAnalize: TEXT }, orderEdits: {} });
  m.opus.mockResolvedValue({ ok: true, findings: [] });
  m.critic.mockResolvedValue(answer(BAD));
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});
const review = () => runFlashMaxReview("manual_order_1700000000000_testc", FIELDS, INPUT, Date.now());

describe("AI kritiķis FLASH MAX pārbaudē", () => {
  it("tikai iesaka: atgriež ieteikumu, lauka tekstu neaiztiek", async () => {
    const r = await review();
    expect(r).toMatchObject({ status: "done", findings: [{ find: BAD, replace: "" }] });
    expect(FIELDS[0]!.text).toBe(TEXT);
    const o = m.critic.mock.calls[0]![0] as { maxTokens: number; budget: { endsAt: number } };
    expect(o.maxTokens).toBe(AI_CRITIC_MAX_TOKENS);
    expect(o.budget.endsAt - Date.now()).toBeLessThanOrEqual(60_000);
  });

  it("izslēgts - AI netiek izsaukts", async () => {
    vi.stubEnv("AI_CRITIC_ENABLED", "");
    expect(await review()).toMatchObject({ status: "done", findings: [] });
    expect(m.critic).not.toHaveBeenCalled();
  });

  it("par vienu teikumu uzvar Opus, nevis lētais kritiķis", async () => {
    m.opus.mockResolvedValue({ ok: true, findings: [{ id: "technical_risks#0", fieldId: "technical_risks", kind: "fakts", reason: "x", find: BAD, replace: "Stūres iekārta jāpārbauda." }] });
    const r = await review();
    expect(r.status === "done" && r.findings.map((f) => f.replace)).toEqual(["Stūres iekārta jāpārbauda."]);
  });

  it("kļūda, nederīga atbilde vai mēneša griesti: Opus rezultāts paliek", async () => {
    const opus = { id: "technical_risks#0", fieldId: "technical_risks", kind: "valoda", reason: "x", find: "Turbīna jāpārbauda servisā.", replace: "Turbīnu pārbauda servisā." };
    m.opus.mockResolvedValue({ ok: true, findings: [opus] });
    m.critic.mockRejectedValueOnce(new Error("503"));
    expect(await review()).toMatchObject({ status: "done", findings: [opus] });
    m.critic.mockResolvedValueOnce("nav json");
    expect(await review()).toMatchObject({ status: "done", findings: [opus] });
    vi.stubEnv("AI_CRITIC_MONTHLY_USD_CAP", "0");
    m.critic.mockClear();
    expect(await review()).toMatchObject({ status: "done", findings: [opus] });
    expect(m.critic).not.toHaveBeenCalled();
  });

  it("Opus un kritiķis iet vienlaikus, un Opus laiks skaitās no pieprasījuma sākuma", async () => {
    let release = () => {};
    m.critic.mockImplementation(() => new Promise((ok) => (release = () => ok(answer(BAD)))));
    m.opus.mockImplementation(async (i: { budget: { endsAt: number } }) => {
      expect(i.budget.endsAt).toBeLessThanOrEqual(start + 300_000);
      await vi.waitFor(() => expect(m.critic).toHaveBeenCalled());
      release();
      return { ok: true, findings: [] };
    });
    const start = Date.now() - 90_000;
    const r = await runFlashMaxReview("manual_order_1700000000000_testc", FIELDS, INPUT, start);
    expect(r).toMatchObject({ status: "done", findings: [{ find: BAD }] });
  });
});

describe("kritiķa griesti", () => {
  const input = { fields: FIELDS, factsSheet: "fakti" };

  it("noilde, ja AI neatbild", async () => {
    const r = await runAiCritic(input, () => new Promise(() => undefined), { timeoutMs: 20 });
    expect(r).toEqual({ ok: false, error: "ai_critic_timeout" });
  });

  it("pārāk liela ievade vai skaitītāja kļūda - AI neizsauc", async () => {
    const gen = vi.fn();
    expect((await runAiCritic({ ...input, sourceEvidence: "x".repeat(AI_CRITIC_MAX_INPUT_CHARS) }, gen)).ok).toBe(false);
    expect((await runAiCritic(input, gen, { reserveUsd: async () => Promise.reject(new Error("blob")) })).ok).toBe(false);
    expect(gen).not.toHaveBeenCalled();
  });

  it("mēneša griesti: rezervē, līdz pietiek, arī vienlaicīgi; jauns mēnesis sākas no nulles", async () => {
    vi.stubEnv("AI_CRITIC_MONTHLY_USD_CAP", "0,10");
    const now = Date.parse("2026-12-23T10:00:00Z");
    const got = await Promise.all([1, 2, 3, 4].map(() => reserveAiCriticUsd(0.04, now)));
    expect(got.filter(Boolean)).toHaveLength(2);
    expect(await reserveAiCriticUsd(0.04, Date.parse("2027-01-02T10:00:00Z"))).toBe(true);
    expect(aiCriticMonthlyCapUsd({ AI_CRITIC_MONTHLY_USD_CAP: "abc" })).toBe(5);
    expect(aiCriticMonthlyCapUsd({ AI_CRITIC_MONTHLY_USD_CAP: "0" })).toBe(0);
  });
});
