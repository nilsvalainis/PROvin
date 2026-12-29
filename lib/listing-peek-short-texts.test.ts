import { describe, expect, it } from "vitest";
import { listingPeekTopics } from "@/lib/listing-peek-comment-presets";
import { LISTING_PEEK_SHORT_CLOSER, LISTING_PEEK_SHORT_CTA, LISTING_PEEK_SHORT_PHRASES, LISTING_PEEK_SHORT_REMOVED } from "@/lib/listing-peek-short-texts";
import { quickEvalRawCommentIssues } from "@/lib/quick-eval-summary";

const long = listingPeekTopics(false).flatMap((t) => t.phrases);
const short = listingPeekTopics(true).flatMap((t) => t.phrases);
const extra = [LISTING_PEEK_SHORT_CLOSER, LISTING_PEEK_SHORT_REMOVED, ...Object.values(LISTING_PEEK_SHORT_CTA).flatMap((c) => [c.title, c.sub])];

describe("saīsinātie klienta teksti (gaida apstiprinājumu)", () => {
  it("katram teikumam ir īsāka versija, un neviena nav lieka", () => {
    expect(short.map((p) => p.id)).toEqual(long.map((p) => p.id));
    expect(Object.keys(LISTING_PEEK_SHORT_PHRASES).sort()).toEqual(long.map((p) => p.id).sort());
    for (const [i, p] of short.entries()) expect(p.text.length, p.id).toBeLessThanOrEqual(long[i]!.text.length);
  });

  it("garums līdz 115 zīmēm; izņēmums ir numuru salīdzināšanas skaidrojums", () => {
    expect([...short.map((p) => p.text), LISTING_PEEK_SHORT_REMOVED].filter((t) => t.length > 115)).toEqual([LISTING_PEEK_SHORT_PHRASES["odometer-ncsdd"]]);
    expect(LISTING_PEEK_SHORT_CLOSER.length).toBeLessThanOrEqual(120);
  });

  it("bez km, datumiem, termiņiem, avotu firmām, verdikta un garajām defisēm", () => {
    for (const t of [...short.map((p) => p.text), ...extra]) {
      // EUCARIS ir valstu reģistru sistēma, ne firma; Nils to atstāja iekavās.
      expect(quickEvalRawCommentIssues(t.replace("(EUCARIS)", "")), t).toEqual([]);
      expect(t).not.toMatch(/[\u2013\u2014]/);
    }
    expect(short.filter((p) => /padziļināt/i.test(p.text))).toEqual([]);
  });

  it("atrunas paliek: OCTA robežas un dīlera datu atmaksa", () => {
    expect(LISTING_PEEK_SHORT_PHRASES["incidents-octa"]).toMatch(/OCTA.*KASKO.*ārvalstu/);
    expect(LISTING_PEEK_SHORT_PHRASES["recommendation-dilera-dati"]).toMatch(/pilnu naudas atmaksu/);
  });
});
