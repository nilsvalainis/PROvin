import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { emptyQuickEvalDoc, type QuickEvalDoc } from "@/lib/quick-eval-store";
import { LISTING_PEEK_COMMENT_CLOSERS } from "@/lib/listing-peek-comment-presets";
import { buildListingPeekLibrary } from "@/lib/listing-peek-library";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { VinScanIndicator } from "@/lib/vin-scan/types";
import { quickEvalBasics, quickEvalDraft, quickEvalListRow, quickEvalSignalRow, quickEvalSources, quickEvalWaiting, quickEvalWaitingSummary, sortQuickEvalPeeks } from "@/lib/quick-eval-view";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const H = 3600_000;
const peek = (p: Partial<ListingPeekEntry> = {}): ListingPeekEntry => ({
  id: "00000000-0000-4000-8000-000000000001",
  email: "klients-1@example.test",
  phone: "",
  listingUrl: "https://www.ss.lv/msg/lv/transport/cars/skoda/octavia/paraugs.html",
  vin: "TMBPARAUGS0000001",
  createdAt: new Date(NOW - 31 * H).toISOString(),
  status: "in_progress",
  source: "listing_peek",
  ...p,
});
const ind = (p: Partial<VinScanIndicator> & { id: string }): VinScanIndicator =>
  ({ label: p.id, country: "", status: "found", summary: "x", detail: "", openUrl: null, ...p }) as VinScanIndicator;
const doc = (p: Partial<QuickEvalDoc> = {}): QuickEvalDoc => ({ ...emptyQuickEvalDoc(peek().id), ...p });
const scan = (...indicators: VinScanIndicator[]) => ({ at: "2026-12-22T10:00:00Z", indicators });
const basics = (d: QuickEvalDoc | null, p = peek()) => quickEvalBasics({ peek: p, doc: d, listingUrl: p.listingUrl, now: NOW });
const running = { state: "running" as const, key: "x", startedAt: new Date(NOW - 60_000).toISOString(), steps: {}, flags: [], recommendations: [] };
const withData = doc({ vinScan: scan(ind({ id: "tjekbil", label: "Dānija", mileage: [{ date: "2024-01-01", odometer: "100000" }] as never })) });

describe("ātrā vērtējuma stāvoklis", () => {
  it("ielasās, nav datu, dati gatavi, sludinājums izņemts", () => {
    expect(basics(null).state).toBe("empty");
    expect(basics(doc({ auto: running })).state).toBe("loading");
    expect(basics(withData).state).toBe("ready");
    expect(basics({ ...withData, summary: { listingRemoved: true } }).state).toBe("removed");
  });

  it("VIN dekodēšana vien vēl nav dati; iestrēgusi automātika vairs nav «ielasās»", () => {
    expect(basics(doc({ vinScan: scan(ind({ id: "vin_decode" })) })).state).toBe("empty");
    expect(basics(doc({ auto: { ...running, startedAt: new Date(NOW - H).toISOString() } })).state).toBe("empty");
  });

  it("nosaukums no sludinājuma saites, kamēr reģistru nav", () => {
    expect(basics(null).title).toBe("Skoda Octavia");
  });
});

describe("avotu saraksts", () => {
  it("katrs avots ir tikai vienā vietā, un kļūda paliek redzama", () => {
    const b = basics(doc({ vinScan: scan(ind({ id: "tjekbil", label: "Dānija" }), ind({ id: "rdw", label: "RDW", status: "none" }), ind({ id: "vegvesen", label: "Norvēģija", status: "timeout" })) }));
    const s = quickEvalSources(b.cards, b.v4.rows);
    const keys = [...s.data, ...s.empty].map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(s.data.map((x) => x.key)).toContain("tjekbil");
    expect(s.empty.find((x) => x.key === "vegvesen")?.tone).toBe("bad");
    expect(s.empty.find((x) => x.key === "rdw")?.tone).toBe("none");
    expect(s.empty.map((x) => x.key)).toContain("ltab");
  });
});

describe("saraksta rinda", () => {
  const row = (p: Partial<ListingPeekEntry>, d: QuickEvalDoc | null, extra: { exported?: boolean; bought?: string } = {}) =>
    quickEvalListRow({ peek: peek(p), basics: basics(d, peek(p)), listingUrl: "", exported: extra.exported ?? false, bought: extra.bought ?? null, now: NOW });

  it("gaidošie: stāvoklis, kanāls un cik ilgi gaida", () => {
    expect(row({ phone: "+37120000001" }, withData)).toMatchObject({ sub: "Dati gatavi · E-pasts, WhatsApp", end: "31 h", dot: "ok", group: "answer" });
    expect(row({}, null)).toMatchObject({ sub: "Nav datu · E-pasts", dot: "warn", group: "answer" });
    expect(row({}, doc({ auto: running }))).toMatchObject({ sub: "Dati ielasās · E-pasts", dot: "muted", group: "loading" });
  });

  it("atbildēti, noraidīti un nopirkuši", () => {
    const sent = { status: "completed" as const, comment: "Teksts klientam.", commentSentAt: "2026-12-22T12:05:00Z" };
    expect(row(sent, withData)).toMatchObject({ sub: "Atbildēts · E-pasts", end: "22.12.", group: "" });
    expect(row({ ...sent, commentVia: "whatsapp" }, withData).sub).toBe("Atbildēts · WhatsApp");
    expect(row({ status: "completed" }, withData).sub).toBe("Atbildēts · Bez atbildes");
    expect(row({ status: "rejected" }, withData).sub).toBe("Noraidīts");
    expect(row(sent, withData, { exported: true, bought: "PROVIN AUDITS" })).toMatchObject({ sub: "Nopirka AUDITU · E-pasts", dot: "ok" });
    expect(row(sent, withData, { exported: true }).sub).toBe("Pārnests uz pasūtījumu · E-pasts");
  });

  it("gaidīšanas laiks un secība: vecākais gaidošais augšā, pārējie pēc jaunākā", () => {
    expect([4 * 60_000, 9 * H, 71 * H, 80 * H].map((ms) => quickEvalWaiting(new Date(NOW - ms).toISOString(), NOW))).toEqual(["4 min", "9 h", "71 h", "3 d"]);
    const mk = (id: string, status: ListingPeekEntry["status"], h: number) => ({ id, status, createdAt: new Date(NOW - h * H).toISOString() });
    expect(sortQuickEvalPeeks([mk("a", "completed", 50), mk("b", "new", 2), mk("c", "in_progress", 30), mk("d", "completed", 10)]).map((x) => x.id)).toEqual(["c", "b", "d", "a"]);
  });
});

describe("saraksta augša", () => {
  const at = (h: number) => ({ createdAt: new Date(NOW - h * H).toISOString() });
  it("cik gaida, cik ilgi vecākais un cik pāri 24 h", () => {
    expect(quickEvalWaitingSummary([at(2), at(31), at(9)], NOW)).toBe("3 gaida atbildi · visilgāk 31 h · ilgāk par 24 h: 1");
    expect(quickEvalWaitingSummary([at(2)], NOW)).toBe("1 gaida atbildi · visilgāk 2 h");
    expect(quickEvalWaitingSummary([at(100)], NOW)).toContain("visilgāk 4 d");
    expect(quickEvalWaitingSummary([], NOW)).toBe("0 gaida atbildi");
  });
});

describe("signāla rinda", () => {
  const ctx = {
    drops: [{ from: {} as never, to: {} as never, km: 44_200 }],
    ltab: { claims: true, events: [{ t: 1, date: "08.02.2024", label: "" }] },
    problems: [{ node: "engine" as const, text: "a", source: "kb" as const }, { node: "gearbox" as const, text: "b", source: "kb" as const }],
  };
  const sig = (id: string, extra = {}) => ({ id, title: "Garš nosaukums", text: "", source: "flag" as const, tag: "", checked: true, ...extra });
  it("km un datums tikai labajā pusē; ar roku labotu nosaukumu nemaina", () => {
    expect(quickEvalSignalRow(sig("mileage_drop"), ctx)).toEqual({ title: "Nobraukums nesakrīt", value: "-44 200 km" });
    expect(quickEvalSignalRow(sig("ltab_claims"), ctx)).toEqual({ title: "Negadījums", value: "08.02.2024" });
    expect(quickEvalSignalRow(sig("model_problems"), ctx)).toEqual({ title: "Modeļa vājās vietas", value: "Dzinējs, kārba" });
    expect(quickEvalSignalRow(sig("mileage_drop", { edited: true }), ctx).title).toBe("Garš nosaukums");
    expect(quickEvalSignalRow(sig("flag_x"), ctx)).toEqual({ title: "Garš nosaukums", value: "" });
  });
});

describe("quickEvalDraft", () => {
  const lib = buildListingPeekLibrary(null);
  const base = { commentSentAt: undefined, commentDraft: undefined, commentDraftAt: undefined };
  it("vecais summary.comment (summary_save) paliek redzams, ja commentDraft nav", () => {
    expect(quickEvalDraft(base, { text: "Sveiki, rokas teksts", source: "manual", at: "2026-12-20T10:00:00Z" }, lib)).toEqual({ text: "Sveiki, rokas teksts", source: "manual", at: "2026-12-20T10:00:00Z" });
  });
  it("šablona sākumteksts nav melnraksts", () => {
    expect(quickEvalDraft(base, { text: "šablons", source: "template", at: "2026-12-20T10:00:00Z" }, lib)).toBeNull();
  });
  it("jaunākais uzvar: asistenta melnraksts pret lapas saglabāto", () => {
    const stored = { text: "lapas", source: "manual", at: "2026-12-20T10:00:00Z" };
    expect(quickEvalDraft({ ...base, commentDraft: "asistenta", commentDraftAt: "2026-12-21T10:00:00Z" }, stored, lib)?.text).toBe("asistenta");
    expect(quickEvalDraft({ ...base, commentDraft: "asistenta", commentDraftAt: "2026-12-19T10:00:00Z" }, stored, lib)?.text).toBe("lapas");
  });
  it("tikai piedāvājuma rindkopa nav melnraksts - ne lapas, ne asistenta", () => {
    for (const text of LISTING_PEEK_COMMENT_CLOSERS) {
      expect(quickEvalDraft(base, { text, source: "manual", at: "2026-12-20T10:00:00Z" }, lib)).toBeNull();
      expect(quickEvalDraft({ ...base, commentDraft: text, commentDraftAt: "2026-12-21T10:00:00Z" }, null, lib)).toBeNull();
    }
  });
  it("nosūtītu tekstu neņem", () => {
    expect(quickEvalDraft({ ...base, commentSentAt: "2026-12-22T10:00:00Z" }, { text: "veca", source: "manual", at: "2026-12-20T10:00:00Z" }, lib)).toBeNull();
  });
});

describe("quickEvalListRow: pabeigts bez atbildes", () => {
  it("rāda iemeslu, nevis «Bez atbildes»", () => {
    const row = quickEvalListRow({
      peek: peek({ status: "completed", closedReason: "duplicate" }),
      basics: { title: "Auto", vin: "", plate: "", state: "ready" },
      listingUrl: "",
      bought: null,
      exported: false,
      now: NOW,
    });
    expect(row.sub).toContain("Dublikāts");
  });
});

describe("auto nosaukums", () => {
  const url = "https://ss.lv/msg/lv/transport/cars/skoda/octavia/paraugs.html";
  const v = (id: VinScanIndicator["id"], make: string, model: string, year = "") => ind({ id, vehicle: { make, model, year } as never });
  const title = (listingUrl: string, ...rows: VinScanIndicator[]) => basics(doc({ vinScan: scan(...rows) }), peek({ listingUrl })).title;

  it("sludinājums uzvar CARFAX priekšskatu", () => {
    expect(title(url, v("carfax_eu", "SKODA", "Citigo-e"))).toBe("Skoda Octavia");
  });
  it("bez sludinājuma modeļa - vairākums; CARFAX nebalso un der tikai viens pats", () => {
    const rows = [v("carfax_eu", "SKODA", "Citigo-e"), v("tjekbil", "SKODA", "Citigo"), v("rdw", "SKODA", "OCTAVIA COMBI", "2017"), v("autoistorija_lt" as never, "Skoda", "Octavia")];
    expect(title("https://example.test/1", ...rows)).toBe("SKODA OCTAVIA COMBI");
    expect(title("https://example.test/1", rows[0]!)).toBe("SKODA Citigo-e");
  });
  it("CSDD uzvar visus", () => {
    const d = doc({ vinScan: scan(v("carfax_eu", "SKODA", "Citigo-e")), sourceBlocks: mergeSourceBlocksWithDefaults({ csdd: { makeModel: "SKODA SUPERB" } } as never) });
    expect(basics(d, peek({ listingUrl: url })).title).toBe("SKODA SUPERB");
  });
  it("kopīgā VIN SCAN keša modelis nosaukumu nemaina: saraksts to keša neredz", () => {
    const d = doc({ vinScan: scan(v("tjekbil", "SKODA", "Octavia")) });
    const p = peek({ listingUrl: "" });
    expect(quickEvalBasics({ peek: p, doc: d, listingUrl: "", now: NOW, vinScan: scan(v("csdd", "SKODA", "Fabia")) as never }).title).toBe("SKODA Octavia");
  });
});
