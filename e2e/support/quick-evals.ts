import fs from "node:fs";
import path from "node:path";
import { LISTING_PEEK_COMMENT_CLOSER } from "../../lib/listing-peek-comment-presets";
import { paidAuditSession } from "./fixtures";

/** Izdomāti ātrie vērtējumi e2e serverim: raksta tieši lokālajā krātuvē (.data/), ko stack.mjs pēc testiem izdzēš. */
const ROOT = path.join(__dirname, "..", "..", ".data");
const H = 3600_000;

export const QE = {
  ready: "11111111-0000-4000-8000-000000000001",
  removed: "11111111-0000-4000-8000-000000000002",
  empty: "11111111-0000-4000-8000-000000000003",
  loading: "11111111-0000-4000-8000-000000000004",
  plain: "11111111-0000-4000-8000-000000000005",
  sent: "11111111-0000-4000-8000-000000000006",
  bought: "11111111-0000-4000-8000-000000000007",
  rejected: "11111111-0000-4000-8000-000000000008",
  draft: "11111111-0000-4000-8000-000000000009",
  remind: "11111111-0000-4000-8000-000000000010",
} as const;
export const QE_ORDER = "cs_test_e2e_atrie_audits";

/** Apmaksāts audits, uz kuru pārnests vērtējums `bought`. Ieliek jau global-setup: vēlāk serveris pasūtījumus tur kešā. */
export const quickEvalOrder = () => ({
  ...paidAuditSession(QE_ORDER, { email: "klients-7@example.test", vin: "SB1PARAUGS0000007" }),
  created: Math.floor(Date.now() / 1000) - 7200,
});

const iso = (ms: number) => new Date(ms).toISOString();
const STEPS = ["plate_vin", "free_sources", "vin_scan", "auctions", "previews", "ecsdd", "ltab", "analysis"];

export function seedQuickEvals(now = Date.now()) {
  const ago = (h: number) => iso(now - h * H);
  const mileage = [
    ["2018-05-14", "31200", "DE"], ["2019-06-03", "62700", "DE"], ["2020-08-21", "104300", "DE"], ["2021-10-06", "142600", "DE"],
    ["2021-11-12", "98400", "LV"], ["2022-11-10", "112800", "LV"], ["2023-11-15", "127500", "LV"], ["2024-11-12", "143900", "LV"], ["2026-01-14", "159200", "LV"],
  ].map(([date, odometer, country]) => ({ date, odometer, country, source: country === "DE" ? "serviss" : "apskate" }));
  const csdd = (makeModel: string, registrationNumber: string, modelYear: string) => ({
    makeModel, registrationNumber, modelYear, engineDisplacementCm3: "1968", enginePowerKw: "110", fuelType: "Dīzeļdegviela", nextInspectionDate: "2027-01-14", insuranceValidUntil: "2027-03-02",
  });
  const doc = (peekId: string, vin: string, extra: Record<string, unknown>) => ({ version: 1, peekId, vin, sourceBlocks: {}, createdAt: ago(31), updatedAt: ago(30), ...extra });
  const auto = (state: string, steps: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ state, key: "x", startedAt: ago(state === "running" ? 0.02 : 30), steps, flags: [], recommendations: [], ...extra });
  const allOk = Object.fromEntries(STEPS.map((id) => [id, { state: "ok" }]));
  const seed = { at: ago(30), parts: { listing: "ok", csdd: "ok", tjekbil: "not_found", mnt_ee: "not_found", lkf_ee: "not_found", carinfo: "not_found" } };
  const none = { at: ago(9), parts: { listing: "no_adify_data", csdd: "error", tjekbil: "not_found", mnt_ee: "not_found", lkf_ee: "not_found", carinfo: "error" } };
  const row = (id: string, label: string, extra: Record<string, unknown> = {}) => ({ id, label, country: "", status: "found", summary: "3 ieraksti", detail: "", openUrl: "https://example.test/avots", ...extra });
  const simple = (rows: [string, string][]) => ({ at: ago(20), indicators: [row("autodna_precheck", "AutoDNA", { mileage: rows.map(([date, odometer]) => ({ date, odometer, country: "LV", source: "apskate" })) })] });

  const docs = [
    doc(QE.ready, "TMBPARAUGS0000001", {
      sourceBlocks: { csdd: csdd("Škoda Octavia", "ZZ-0000", "2017"), tirgus: { listedForSale: "47", listingCreated: "2026-11-06", listingMileageOdometer: "168000", listingMileageDate: "2026-11-06" } },
      seed,
      ltab: { at: ago(20), mark: "claims" },
      vinScan: { at: ago(20), indicators: [row("autodna_precheck", "AutoDNA", { mileage }), row("plc_auction", "Izsoļu arhīvs", { summary: "1 izsole", auctions: [{ date: "2021-10-20", venue: "Izsole", title: "Škoda Octavia", price: "7 400 €", odometer: "142 700 km", damage: "Priekšpuse" }] }), row("rdw", "Nīderlande, RDW", { status: "none", summary: "" }), row("vegvesen", "Norvēģija", { status: "timeout", summary: "" })] },
      auto: auto("ready", allOk, {
        finishedAt: ago(29),
        flags: [{ severity: "info", text: "Vēsture vairākās valstīs: DE, LV" }],
        recommendations: [{ id: "autodna", text: "Papildu vēsture: 16 ieraksti", product: "audits" }, { id: "dealer", text: "Servisa vēsture no ražotāja", product: "dealer" }],
      }),
      summary: { problems: { at: ago(20), lines: [{ node: "engine", text: "EGR vārsta piesārņojums.", source: "kb" }, { node: "gearbox", text: "Sauso sajūgu nodilums.", source: "kb" }], missing: ["engine_code"], engineCodeGuess: "CRMB", vehicleLabel: "Škoda Octavia 2017" }, listingSpecs: { specs: { gearbox: "Automāts", drive: "Priekšējā" }, triedAt: iso(now) } },
    }),
    doc(QE.removed, "WVWPARAUGS0000002", { sourceBlocks: { csdd: csdd("Volkswagen Golf", "ZZ-0002", "2015") }, seed, summary: { listingRemoved: true, offer: "none", listingSpecs: { specs: {}, triedAt: iso(now) } } }),
    doc(QE.empty, "YV1PARAUGS0000003", { seed: none, vinScan: { at: ago(9), indicators: [row("vegvesen", "Norvēģija", { status: "timeout", summary: "" })] }, auto: auto("error", { ...allOk, vin_scan: { state: "error" } }, { error: "VIN SCAN neatbildēja" }), summary: { listingSpecs: { specs: {}, triedAt: iso(now) } } }),
    doc(QE.loading, "WBAPARAUGS0000004", { auto: auto("running", { plate_vin: { state: "ok" }, free_sources: { state: "ok" }, vin_scan: { state: "running" } }), summary: { listingSpecs: { specs: {}, triedAt: iso(now) } } }),
    doc(QE.plain, "WF0PARAUGS0000005", { sourceBlocks: { csdd: csdd("Ford Focus", "ZZ-0005", "2019") }, seed, vinScan: simple([["2022-03-20", "41500"], ["2024-03-18", "68900"], ["2026-03-16", "93200"]]), auto: auto("ready", allOk), summary: { comment: { text: LISTING_PEEK_COMMENT_CLOSER, source: "manual", at: ago(0.5) }, listingSpecs: { specs: {}, triedAt: iso(now) } } }),
    doc(QE.sent, "WAUPARAUGS0000006", { sourceBlocks: { csdd: csdd("Audi A4", "ZZ-0006", "2016") }, seed, vinScan: simple([["2022-04-11", "118300"], ["2024-04-09", "151700"]]), auto: auto("ready", allOk) }),
    doc(QE.bought, "SB1PARAUGS0000007", { sourceBlocks: { csdd: csdd("Toyota Avensis", "ZZ-0007", "2014") }, seed, vinScan: simple([["2020-05-02", "131900"], ["2023-04-30", "172400"]]), auto: auto("ready", allOk), exports: [{ sessionId: QE_ORDER, at: ago(2), mode: "auto", copied: ["csdd"], conflicts: [] }] }),
    doc(QE.draft, "WDDPARAUGS0000009", { sourceBlocks: { csdd: csdd("Mercedes C200", "ZZ-0009", "2016") }, seed, vinScan: simple([["2022-02-11", "88300"], ["2024-02-09", "121700"]]), auto: auto("ready", allOk), summary: { listingSpecs: { specs: {}, triedAt: iso(now) } } }),
    doc(QE.remind, "VF1PARAUGS0000010", { sourceBlocks: { csdd: csdd("Renault Megane", "ZZ-0010", "2018") }, seed, vinScan: simple([["2022-02-11", "48300"], ["2024-02-09", "71700"]]), auto: auto("ready", allOk) }),
  ];
  const peek = (id: string, n: number, h: number, vin: string, path_: string, extra: Record<string, unknown> = {}) => ({
    id, email: `klients-${n}@example.test`, phone: "", listingUrl: `https://www.ss.lv/msg/lv/transport/cars/${path_}/paraugs${n}.html`, vin, heardAbout: "google", createdAt: ago(h), status: "in_progress", source: "listing_peek", ...extra,
  });
  const answer = "Šim modelim ir zināmi riski, kas noteikti jāņem vērā gan pirms pirkuma, gan pēc tā.";
  const entries = [
    peek(QE.ready, 1, 31, "TMBPARAUGS0000001", "skoda/octavia", { phone: "+371 20000001" }),
    peek(QE.removed, 2, 20, "WVWPARAUGS0000002", "volkswagen/golf"),
    peek(QE.empty, 3, 9, "YV1PARAUGS0000003", "volvo/v60", { phone: "+371 20000003" }),
    peek(QE.loading, 4, 0.07, "WBAPARAUGS0000004", "bmw/320"),
    peek(QE.plain, 5, 1, "WF0PARAUGS0000005", "ford/focus", { phone: "+371 20000005" }),
    peek(QE.sent, 6, 40, "WAUPARAUGS0000006", "audi/a4", { status: "completed", comment: answer, commentSentAt: ago(24) }),
    peek(QE.bought, 7, 60, "SB1PARAUGS0000007", "toyota/avensis", { status: "completed", comment: answer, commentSentAt: ago(40), commentVia: "whatsapp" }),
    peek(QE.rejected, 8, 80, "W0LPARAUGS0000008", "opel/astra", { status: "rejected" }),
    peek(QE.draft, 9, 5, "WDDPARAUGS0000009", "mercedes/c200", { phone: "+371 20000009", commentDraft: "Vēsturē ir ieraksti, par kuriem vērts pajautāt pārdevējam.", commentDraftAt: ago(2), commentDraftBy: "asistents" }),
    peek(QE.remind, 10, 120, "VF1PARAUGS0000010", "renault/megane", { status: "completed", comment: answer, commentSentAt: ago(96) }),
  ];
  const index = path.join(ROOT, "listing-peeks", "index.json");
  if (fs.existsSync(index)) {
    const have = JSON.parse(fs.readFileSync(index, "utf8")) as { entries?: { id: string }[] };
    if ((have.entries ?? []).some((e) => !(Object.values(QE) as string[]).includes(e.id))) throw new Error("e2e: .data/listing-peeks satur citus datus, tos nepārraksta");
  }
  fs.mkdirSync(path.join(ROOT, "listing-peeks"), { recursive: true });
  fs.mkdirSync(path.join(ROOT, "quick-evals"), { recursive: true });
  fs.writeFileSync(index, JSON.stringify({ version: 1, updatedAt: iso(now), entries }));
  for (const d of docs) fs.writeFileSync(path.join(ROOT, "quick-evals", `${d.peekId}.json`), JSON.stringify(d));
}
