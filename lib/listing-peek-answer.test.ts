import { describe, expect, it } from "vitest";
import { answerBody, answerHasOwnText, composeAnswer, insertAnswerSentence, removeAnswerSentence } from "@/lib/listing-peek-answer";
import { LISTING_PEEK_COMMENT_CLOSERS } from "@/lib/listing-peek-comment-presets";
import { buildListingPeekLibrary, libraryPhraseText } from "@/lib/listing-peek-library";
import { applyQuickEvalOffer } from "@/lib/quick-eval-summary";

const lib = buildListingPeekLibrary(null);
const S = "Pārdevējam ir laba reputācija.";

describe("atbilde un piedāvājums", () => {
  it("kopā ir tas pats teksts, kādu līdz šim saglabāja un sūtīja", () => {
    for (const offer of ["audits", "dealer", "none"] as const) {
      expect(composeAnswer("Mans teksts.", offer, lib)).toBe(applyQuickEvalOffer("Mans teksts.", offer));
    }
  });

  it("bez pašas atbildes vēstules nav: piedāvājumu vienu pašu nesaglabā un nesūta", () => {
    for (const offer of ["audits", "dealer", "none"] as const) expect(composeAnswer("  ", offer, lib)).toBe("");
    for (const only of [...LISTING_PEEK_COMMENT_CLOSERS, libraryPhraseText(lib, "recommendation-dilera-dati"), " \n"]) expect(answerHasOwnText(only, lib)).toBe(false);
    expect(answerHasOwnText(`Mans teksts.\n\n${LISTING_PEEK_COMMENT_CLOSERS[0]}`, lib)).toBe(true);
  });

  it("piedāvājums neparādās divreiz, arī ja teikums jau ielikts no «Teikumi»", () => {
    const dealer = libraryPhraseText(lib, "recommendation-dilera-dati");
    expect(composeAnswer(`Teksts. ${dealer}`, "dealer", lib)).toBe(`Teksts. ${dealer}`);
  });

  it("saglabātu tekstu atver bez beigu piedāvājuma, arī ar agrākiem noslēgumiem", () => {
    for (const closer of LISTING_PEEK_COMMENT_CLOSERS) expect(answerBody(`Teksts.\n\n${closer}`, "audits", lib)).toBe("Teksts.");
    expect(answerBody(composeAnswer("Teksts.", "dealer", lib), "dealer", lib)).toBe("Teksts.");
    expect(answerBody("Pirmā.\n\nOtrā.", "none", lib)).toBe("Pirmā.\n\nOtrā.");
  });
});

describe("teikuma ielikšana", () => {
  it("kursora vietā, ar atstarpēm abās pusēs", () => {
    const r = insertAnswerSentence("Pirmais. Otrais.", S, 8);
    expect(r.text).toBe(`Pirmais. ${S} Otrais.`);
    expect(r.text.slice(0, r.caret)).toBe(`Pirmais. ${S}`);
  });

  it("vārdu nesadala", () => {
    expect(insertAnswerSentence("Pirmais. Otrais.", S, 3).text).toBe(`Pirmais. ${S} Otrais.`);
  });

  it("bez kursora - beigās; tukšā laukā - viens pats; bez punkta beigās to pieliek", () => {
    expect(insertAnswerSentence("Teksts", S, null).text).toBe(`Teksts. ${S}`);
    expect(insertAnswerSentence("", S, null).text).toBe(S);
    expect(insertAnswerSentence("A.\n\n", S, null).text).toBe(`A.\n\n${S}`);
  });

  it("otrreiz to pašu neliek", () => {
    const once = insertAnswerSentence("A.", S, null).text;
    expect(insertAnswerSentence(once, S, 0).text).toBe(once);
  });

  it("izņemšana atjauno tekstu un saglabā rindkopas", () => {
    for (const [text, caret] of [["Pirmais. Otrais.", 8], ["Viena.\n\nDivas.", 6], ["Viena.\n\nDivas.", null]] as const) {
      expect(removeAnswerSentence(insertAnswerSentence(text, S, caret).text, S)).toBe(text);
    }
    expect(removeAnswerSentence("Cits teksts.", S)).toBe("Cits teksts.");
  });
});
