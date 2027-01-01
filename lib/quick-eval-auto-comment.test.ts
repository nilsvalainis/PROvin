import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state: { peek: Record<string, unknown> | null; doc: Record<string, unknown> | null; key: boolean } = { peek: null, doc: null, key: true };
vi.mock("@/lib/listing-peek-store", async (o) => ({ ...(await o<object>()), getListingPeekById: vi.fn(async () => state.peek), listListingPeeks: vi.fn(async () => [state.peek]) }));
vi.mock("@/lib/quick-eval-store", async (o) => ({
  ...(await o<object>()),
  readQuickEval: vi.fn(async () => state.doc),
  updateQuickEval: vi.fn(async (_id: string, fn: (d: unknown) => unknown) => (state.doc = (await fn(state.doc)) as Record<string, unknown>)),
}));
vi.mock("@/lib/admin-ai-dispatch", async (o) => ({ ...(await o<object>()), hasAnyAdminAiProviderKey: () => state.key, adminGenerateJsonText: vi.fn(async () => '{"comment":"Apskatē pievērs uzmanību virsbūvei un bremzēm."}') }));
vi.mock("@/lib/messages/message-templates-store", async (o) => ({ ...(await o<object>()), readMessageTemplatesDoc: vi.fn(async () => null) }));

import { adminGenerateJsonText } from "@/lib/admin-ai-dispatch";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { LISTING_PEEK_COMMENT_CLOSERS, LISTING_PEEK_COMMENT_CLOSER } from "@/lib/listing-peek-comment-presets";
import { strictAutoComment } from "@/lib/quick-eval-summary";
import { autoQuickEvalComment, sweepQuickEvalComments } from "@/lib/quick-eval-summary-server";

const at = "2026-12-31T10:00:00Z";
const doc = (csdd: "ok" | "error", summary: object = {}) => ({
  version: 1, peekId: "p", vin: "WVWZZZ3CZJE123456", createdAt: at, updatedAt: at, summary,
  sourceBlocks: mergeSourceBlocksWithDefaults((csdd === "ok" ? { csdd: { makeModel: "VW Passat", registrationNumber: "AB1234" } } : {}) as never),
  seed: { at, parts: { csdd } },
  vinScan: { at, indicators: [] },
});
const comment = () => (state.doc?.summary as { comment?: { text: string; source: string } }).comment;

describe("komentārs pēc avotu ielases", () => {
  beforeEach(() => {
    state.peek = { id: "p", email: "a@example.test", phone: "", listingUrl: "", vin: "WVWZZZ3CZJE123456", createdAt: at, status: "in_progress" };
    state.doc = doc("ok");
    state.key = true;
    vi.mocked(adminGenerateJsonText).mockClear();
  });

  it("saglabā melnrakstu, klientam neko nesūta", async () => {
    expect(await autoQuickEvalComment("p")).toBe("saved");
    expect(comment()).toMatchObject({ source: "ai" });
    expect(comment()!.text).toContain("Apskatē pievērs uzmanību virsbūvei un bremzēm.");
    expect(state.peek).not.toHaveProperty("commentSentAt");
  });

  const OCTAVIA = "https://ss.lv/msg/lv/transport/cars/skoda/octavia/paraugs.html";

  it("bez CSDD datiem raksta no tā, kas ir; AI saņem pareizo modeli", async () => {
    state.peek!.listingUrl = OCTAVIA;
    state.doc = { ...doc("error"), vinScan: { at, indicators: [{ id: "carfax_eu", label: "CARFAX.eu", country: "EU", status: "found", summary: "x", vehicle: { make: "SKODA", model: "Citigo-e", year: "2017" } }] } };
    expect(await autoQuickEvalComment("p")).toBe("saved");
    expect(comment()).toMatchObject({ source: "ai" });
    const prompt = vi.mocked(adminGenerateJsonText).mock.calls[0]![0].userPrompt;
    expect(prompt).toContain("Skoda Octavia");
    expect(prompt).not.toContain("Citigo");
  });

  it("nav neviena avota un modelis nezināms - neraksta", async () => {
    state.doc = doc("error");
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    expect(adminGenerateJsonText).not.toHaveBeenCalled();
  });

  it("CSDD pienāk vēlāk: savu neaiztiktu tekstu uzraksta no jauna vienreiz, operatora - nē", async () => {
    state.peek!.listingUrl = OCTAVIA;
    state.doc = doc("error");
    await autoQuickEvalComment("p");
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    const withCsdd = () => (state.doc = { ...state.doc, sourceBlocks: doc("ok").sourceBlocks });
    withCsdd();
    expect(await autoQuickEvalComment("p")).toBe("saved");
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    expect(adminGenerateJsonText).toHaveBeenCalledTimes(2);

    state.doc = doc("error");
    await autoQuickEvalComment("p");
    (state.doc.summary as { comment: unknown }).comment = { text: "Operatora teksts.", source: "manual", at: "2026-12-31T12:00:00Z" };
    withCsdd();
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    expect(comment()!.text).toBe("Operatora teksts.");
  });

  it.each([...LISTING_PEEK_COMMENT_CLOSERS])("melnraksts tikai ar piedāvājuma tekstu nav komentārs: uzraksta", async (text) => {
    state.doc = doc("ok", { comment: { text, source: "manual", at } });
    expect(await autoQuickEvalComment("p")).toBe("saved");
    expect(comment()!.text).toContain("Apskatē pievērs uzmanību");
  });

  it.each([
    ["AI kļūda", () => vi.mocked(adminGenerateJsonText).mockRejectedValueOnce(new Error("503"))],
    ["AI raksta tikai detaļas", () => vi.mocked(adminGenerateJsonText).mockResolvedValueOnce('{"comment":"AutoDNA rāda 12 ierakstus. 2022. gadā bija 184 200 km."}')],
    ["nav AI atslēgas", () => (state.key = false)],
  ])("%s: rezerves teksts no signāliem, nevis tukšums", async (_n, prep) => {
    prep();
    expect(await autoQuickEvalComment("p")).toBe("saved");
    expect(comment()!.source).toBe("template");
    expect(comment()!.text.replace(LISTING_PEEK_COMMENT_CLOSER, "").trim().length).toBeGreaterThan(40);
    expect(comment()!.text).not.toMatch(/AutoDNA|184/);
    // Uzreiz to pašu AI vairs nemoka.
    expect(await autoQuickEvalComment("p")).toBe("skipped");
  });

  it("cron: gaidošajam uzraksta fonā, nosūtītajam nē, lasa reizi 15 min", async () => {
    const t = Date.parse("2026-12-31T12:00:00Z");
    expect(await sweepQuickEvalComments(t + 6 * 60_000)).toEqual({ checked: 0, saved: 0 });
    expect(await sweepQuickEvalComments(t)).toEqual({ checked: 1, saved: 1 });
    expect(await sweepQuickEvalComments(t)).toEqual({ checked: 1, saved: 0 });
    state.peek!.commentSentAt = at;
    expect(await sweepQuickEvalComments(t)).toEqual({ checked: 0, saved: 0 });
  });

  it.each([
    ["nosūtīts", () => (state.peek!.commentSentAt = at)],
    ["noraidīts", () => (state.peek!.status = "rejected")],
    ["ir asistenta melnraksts", () => Object.assign(state.peek!, { commentDraft: "Mans teksts.", commentDraftAt: at })],
    ["ir savs teksts", () => (state.doc = doc("ok", { comment: { text: "Mans teksts.", source: "manual", at } }))],
    ["sludinājums izņemts", () => (state.doc = doc("ok", { listingRemoved: true }))],
  ])("izlaiž: %s", async (_n, prep) => {
    prep();
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    expect(adminGenerateJsonText).not.toHaveBeenCalled();
  });

  it("kamēr AI raksta, operators sāka pats - viņa teksts paliek", async () => {
    vi.mocked(adminGenerateJsonText).mockImplementationOnce(async () => {
      state.doc = doc("ok", { comment: { text: "Operatora teksts.", source: "manual", at } });
      return '{"comment":"AI teksts par bremzēm."}';
    });
    await autoQuickEvalComment("p");
    expect(comment()!.text).toBe("Operatora teksts.");
  });
});

describe("automātiskā komentāra saturs (kods, ne prompts)", () => {
  const ok = "Nobraukuma vēsturē ir neatbilstības, kuras vērts noskaidrot pirms apskates.";
  it.each([
    "Odometrs rādīja 184 200 km.", "2022. gadā mainījās īpašnieks.", "Apskate bija 11.02.2026.", "Cena kritusies par 4 000 €.", "AutoDNA rāda neatbilstības.",
    "CSDD dati nav pieejami.", "autoistorija.lt ir ieraksti.", "Vēsturē ir divi negadījumi.", "Ir trīs izsoles ieraksti.", "Atrasti 70 ieraksti.", "Iesakām nepirkt šo auto.",
  ])("izmet: %s", (bad) => expect(strictAutoComment(`${ok} ${bad}`)).toBe(ok));
  it("garu tekstu saīsina pa teikumiem; ja paliek par maz - tukšs (tad raksta rezerves tekstu)", () => {
    const out = strictAutoComment(Array.from({ length: 12 }, () => ok).join(" "));
    expect(out.length).toBeLessThanOrEqual(500);
    expect(out.endsWith("apskates.")).toBe(true);
    expect(strictAutoComment("Labs auto.")).toBe("");
  });
});
