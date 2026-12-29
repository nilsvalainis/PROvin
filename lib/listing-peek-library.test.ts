import { describe, expect, it } from "vitest";
import { LISTING_PEEK_TOPICS, listingPeekPhraseById } from "@/lib/listing-peek-comment-presets";
import {
  buildListingPeekLibrary,
  libraryApprovedTexts,
  libraryPhraseText,
  listingPeekPhraseErrors,
  parseListingPeekCustomInput,
  searchListingPeekLibrary,
} from "@/lib/listing-peek-library";
import { listingPeekPhraseTemplateId } from "@/lib/messages/listing-peek-template-defs";
import { getMessageTemplateDef, listMessageTemplates } from "@/lib/messages/registry";
import { draftCommentBody, quickEvalCommentIssues } from "@/lib/quick-eval-summary";

const at = { updatedAt: "2026-12-23T10:00:00Z", updatedBy: "admin" };
const doc = {
  overrides: { [listingPeekPhraseTemplateId("odometer-kritisks")]: { body: "Nobraukuma ieraksti nesaskan.", ...at } },
  custom: {
    "peek.custom.abc12345": { topic: "seller", label: "Tirgotājs", body: "Pārdevējs ir auto tirgotājs.", ...at },
    "peek.custom.abc99999": { topic: "nav-tadas-temas", label: "X", body: "Kaut kas cits pavisam.", ...at },
  },
};

describe("teikumu bibliotēka", () => {
  it("bez labojumiem - visas tēmas un teikumi no koda, tādā pašā secībā", () => {
    const lib = buildListingPeekLibrary(null);
    expect(lib.topics.map((t) => t.id)).toEqual(LISTING_PEEK_TOPICS.map((t) => t.id));
    expect(lib.topics.flatMap((t) => t.phrases.map((p) => p.text))).toEqual(LISTING_PEEK_TOPICS.flatMap((t) => t.phrases.map((p) => p.text)));
  });

  it("katrs teikums un noslēgums ir labojams kopējā šablonu mehānismā", () => {
    const lib = buildListingPeekLibrary(null);
    for (const p of lib.topics.flatMap((t) => t.phrases)) expect(getMessageTemplateDef(p.templateId)?.body).toBe(p.text);
    expect(listMessageTemplates("peek").some((d) => d.id === "peek.closer")).toBe(true);
  });

  it("labojums un savs teikums nonāk savā tēmā un melnrakstā; nederīgu tēmu izlaiž", () => {
    const lib = buildListingPeekLibrary(doc);
    expect(libraryPhraseText(lib, "odometer-kritisks")).toBe("Nobraukuma ieraksti nesaskan.");
    expect(lib.topics.find((t) => t.id === "seller")!.phrases.at(-1)).toMatchObject({ label: "Tirgotājs", custom: true });
    expect(lib.topics.flatMap((t) => t.phrases).some((p) => p.label === "X")).toBe(false);
    const draft = draftCommentBody([{ id: "mileage_drop", title: "", text: "", source: "mileage", tag: "", checked: true }], (id) => libraryPhraseText(lib, id));
    expect(draft).toBe("Nobraukuma ieraksti nesaskan.");
  });

  it("meklē visās tēmās, arī bez garumzīmēm", () => {
    const lib = buildListingPeekLibrary(doc);
    expect(searchListingPeekLibrary(lib, "tirgotajs").flatMap((t) => t.phrases.map((p) => p.label))).toEqual(["Tirgotājs"]);
    expect(searchListingPeekLibrary(lib, "octa kasko").map((t) => t.id)).toEqual(["incidents"]);
    expect(searchListingPeekLibrary(lib, "xyzxyz")).toEqual([]);
    expect(searchListingPeekLibrary(lib, " ")).toHaveLength(lib.topics.length);
  });

  it("šablonā nedrīkst ielikt to, ko nedrīkst sūtīt; noklusējumā jau esošo atļauj", () => {
    expect(listingPeekPhraseErrors("Nobraukums ir 120 000 km.")).toHaveLength(1);
    expect(listingPeekPhraseErrors("Atbildēsim 24 h laikā par šo auto.")[0]).toContain("solīts termiņš");
    expect(listingPeekPhraseErrors("Sveiki, {{vards}}, kā iet?")).toHaveLength(1);
    const eucaris = listingPeekPhraseById("odometer-ncsdd");
    expect(listingPeekPhraseErrors(eucaris.replace("Latvijā", "Pie mums"), eucaris)).toEqual([]);
    expect(listingPeekPhraseErrors(`${eucaris} Pēc AutoDNA.`, eucaris.replace("(EUCARIS)", ""))).toHaveLength(1);
  });

  it("savam teikumam vajag tēmu, nosaukumu un tekstu", () => {
    expect(parseListingPeekCustomInput({ topic: "photos", label: " Tumšas ", body: "Bildes ir tumšas,\nredzams maz." }, at.updatedAt, "admin")).toEqual({
      ok: true,
      value: { topic: "photos", label: "Tumšas", body: "Bildes ir tumšas, redzams maz.", ...at },
    });
    expect(parseListingPeekCustomInput({ topic: "x", label: "", body: "" }, at.updatedAt, "admin")).toMatchObject({ ok: false });
  });

  it("saglabāts teikums sūtīšanu nebloķē, tas pats apgalvojums ar roku - bloķē", () => {
    const lib = buildListingPeekLibrary(null);
    const own = "Pēc CSDD datiem viss ir kārtībā.";
    expect(quickEvalCommentIssues(own)).toEqual(["source"]);
    expect(quickEvalCommentIssues(libraryPhraseText(lib, "odometer-ncsdd"), libraryApprovedTexts(lib))).toEqual([]);
    expect(quickEvalCommentIssues("Atbildēsim rītdien.", libraryApprovedTexts(lib))).toEqual(["deadline"]);
    expect(quickEvalCommentIssues("PROVIN MINI ar konsultāciju 3 minimālām prasībām.")).toEqual([]);
  });
});
