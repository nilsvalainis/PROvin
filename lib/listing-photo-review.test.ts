import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ stamps: vi.fn(), order: vi.fn(), jobs: vi.fn() }));
vi.mock("@/lib/ai-field-origin-store", () => ({ readFieldOriginStamps: m.stamps }));
vi.mock("@/lib/admin-stripe-cache", () => ({ getCachedCheckoutSessionDetail: m.order }));
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: vi.fn() }));
vi.mock("@/lib/admin-bg-jobs-store", () => ({ adminBgJobStore: {} }));
vi.mock("@/lib/admin-bg-jobs-core", () => ({ readBgJobDoc: m.jobs }));

import { parseAiOrderContextFromBody } from "@/lib/admin-ai-api-body";
import { LISTING_PHOTO_NO_DEFECTS_TEXT } from "@/lib/admin-listing-photo-comment-presets";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { criticFieldFindings } from "@/lib/ai-critic";
import { makeFieldOriginStamp } from "@/lib/ai-field-origin";
import { buildAllCommentsContext, buildCanonicalFactsSheet } from "@/lib/canonical-facts-sheet";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { dropUnseenPhotoClaims, findUnseenPhotoClaims, isReviewedPhotoText } from "@/lib/listing-photo-review";
import { readPhotoTextReviewed } from "@/lib/listing-photo-review-server";
import { checkOrderLawLint } from "@/lib/pre-pdf-ai-lint";

const AI_TEXT = "Attēlos redzams vienmērīgs virsbūves spīdums un simetriskas spraugas.";
const NEW = Date.parse("2026-12-24T10:00:00Z");
const OLD = Date.parse("2026-12-10T10:00:00Z");
const blocksWith = (photoAnalysis: string) => {
  const b = createDefaultSourceBlocks();
  b.listing_analysis = { ...b.listing_analysis, photoAnalysis };
  return b;
};

beforeEach(() => {
  m.stamps.mockReset().mockResolvedValue({});
  m.order.mockReset().mockResolvedValue({ created: NEW / 1000 });
  m.jobs.mockReset().mockResolvedValue({ jobs: [] });
});

describe("foto teksts ir fakts tikai, ja to apstiprinājis cilvēks", () => {
  it("nospiedums: neaiztikts AI teksts - nē, labots - jā, pogas teksts - jā", () => {
    const stamp = makeFieldOriginStamp(AI_TEXT);
    expect(isReviewedPhotoText(AI_TEXT, { stamp })).toBe(false);
    expect(isReviewedPhotoText(`<p>${AI_TEXT}</p>`, { stamp: makeFieldOriginStamp(AI_TEXT, "", { manualBase: true }) })).toBe(false);
    expect(isReviewedPhotoText(AI_TEXT, { stamp: makeFieldOriginStamp(AI_TEXT, "", { reviewed: true }) })).toBe(true);
    expect(isReviewedPhotoText("Labais spārns ir citā tonī.", { stamp })).toBe(true);
    expect(isReviewedPhotoText(LISTING_PHOTO_NO_DEFECTS_TEXT, { stamp: makeFieldOriginStamp(LISTING_PHOTO_NO_DEFECTS_TEXT) })).toBe(true);
    expect(isReviewedPhotoText("", { orderCreatedMs: NEW })).toBe(false);
  });

  it("bez nospieduma: jaunā pasūtījumā rakstījis cilvēks; vecā vai AI darba teksts - nē; kļūda - nē", async () => {
    expect(await readPhotoTextReviewed("cs_x", "Labais spārns ir citā tonī.")).toBe(true);
    m.jobs.mockResolvedValue({ jobs: [{ scope: "listing_photo", result: { text: AI_TEXT } }] });
    expect(await readPhotoTextReviewed("cs_x", AI_TEXT)).toBe(false);
    expect(await readPhotoTextReviewed("cs_x", "Labais spārns ir citā tonī.")).toBe(true);
    m.order.mockResolvedValue({ created: OLD / 1000 });
    expect(await readPhotoTextReviewed("cs_x", "Labais spārns ir citā tonī.")).toBe(false);
    m.order.mockRejectedValue(new Error("stripe"));
    expect(await readPhotoTextReviewed("cs_x", "Labais spārns ir citā tonī.")).toBe(false);
  });

  it("AI konteksts: neapstiprināts teksts izņemts no faktu lapas un komentāriem, oriģinālie bloki neskarti", () => {
    const blocks = blocksWith(AI_TEXT);
    const closed = parseAiOrderContextFromBody({ sessionId: "cs_x" }, blocks);
    expect(buildCanonicalFactsSheet(closed)).not.toContain("simetriskas");
    expect(buildCanonicalFactsSheet(closed)).toContain("Bildes nav apskatītas");
    expect(buildAllCommentsContext(closed)).not.toContain("simetriskas");
    expect(blocks.listing_analysis.photoAnalysis).toBe(AI_TEXT);
    const open = parseAiOrderContextFromBody({ sessionId: "cs_x" }, blocks, { photoTextReviewed: true });
    expect(buildCanonicalFactsSheet(open)).toContain("simetriskas");
    expect(buildCanonicalFactsSheet(open)).not.toContain("Bildes nav apskatītas");
    expect(buildCanonicalFactsSheet(parseAiOrderContextFromBody({}, blocksWith(LISTING_PHOTO_NO_DEFECTS_TEXT)))).toContain("Foto komentārs");
  });
});

describe("apgalvojumi par neredzētām bildēm", () => {
  it("atzīmē", () => {
    for (const s of [
      "Sludinājuma fotogrāfijās būtiski defekti nav redzami.",
      "Fotogrāfijās redzamās toņu atšķirības pārbaudiet ar krāsas biezuma mērītāju.",
      "Spriežot pēc sludinājuma bildēm, salons ir bez bojājumiem.",
      "Attēli liecina par rūpīgu kopšanu.",
      "Izsoles attēlos fiksētie bojājumi ir novērsti.",
    ]) expect(findUnseenPhotoClaims(s), s).toEqual([s]);
  });

  it("neatzīmē: skaits, datums, avota apraksts, «bildes nav apskatītas», darbība klātienē, teikums bez bildēm", () => {
    for (const s of [
      "Pie ieraksta ir 12 foto.",
      "Izsoles arhīvā ir 14 fotogrāfijas, datums 03.05.2024.",
      "Izsoles avots norāda bojājumu priekšpusē; pie ieraksta ir 8 attēli.",
      "Sludinājuma fotogrāfijas nav izvērtētas.",
      "Pēc bildēm nevar noteikt krāsas biezumu un bojājumus.",
      "Klātienē salīdziniet fotogrāfijās redzamo ar auto.",
      "Uz kreisā sliekšņa ir redzama rūsa.",
    ]) expect(findUnseenPhotoClaims(s), s).toEqual([]);
  });

  it("cilvēka novērojumu piezīmēs vai paša laukā neatzīmē", () => {
    const s = "Fotogrāfijās redzams skrāpējums labajās durvīs.";
    expect(findUnseenPhotoClaims(s, { humanText: "bildēs redzams skrāpējums durvīs" })).toEqual([]);
    expect(findUnseenPhotoClaims(s, { humanText: "raksti īsi" })).toHaveLength(1);
  });

  it("automātiski izņem tikai teikumu, kurā nav citu faktu, un tikai, ja rindkopa nepaliek tukša", () => {
    const pure = "Sludinājuma fotogrāfijās būtiski defekti nav redzami.";
    const mixed = "Fotogrāfijās defekti nav redzami, taču datos ir bojājums 2021. gadā.";
    expect(dropUnseenPhotoClaims(`Datos ir viens bojājums. ${pure}\n\n${mixed}`)).toBe(`Datos ir viens bojājums.\n\n${mixed}`);
    expect(dropUnseenPhotoClaims(pure)).toBe(pure);
    expect(dropUnseenPhotoClaims(`Datos ir viens bojājums. ${pure}`, { listingText: "Defekti redzami bildēs" })).toContain(pure);
  });

  it("pārbaudītājs un pārbaude pirms PDF brīdina; ar apstiprinātu foto tekstu - nē", () => {
    const text = "Dati ir pilnīgi. Fotogrāfijās defekti nav redzami, taču datos ir bojājums.";
    const base = { evidenceText: "", intermediary: false };
    const f = { id: "inspection", label: "Apskate", text };
    expect(criticFieldFindings(f, { ...base, unseenPhotos: {} })).toEqual([expect.objectContaining({ kind: "nepamatots", replace: expect.stringContaining("Fotogrāfijās") })]);
    expect(criticFieldFindings(f, base)).toEqual([]);
    expect(criticFieldFindings({ ...f, id: "listing_photo" }, { ...base, unseenPhotos: {} })).toEqual([]);
    const lint = (photo: string) =>
      checkOrderLawLint([{ label: "Kopsavilkums", text }], buildLawOrderContext({ sourceBlocks: blocksWith(photo), vin: null })).filter((x) => x.id === "law_unseen_photos");
    expect(lint("")).toHaveLength(1);
    expect(lint("Labais spārns ir citā tonī.")).toHaveLength(0);
  });
});
