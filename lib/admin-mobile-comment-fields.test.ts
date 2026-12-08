import { describe, expect, it, vi } from "vitest";
import {
  buildMobileSourceCommentFields,
  mobileCommentCounterLabel,
  mobileCommentCounts,
  mobileCommentFilled,
  MOBILE_COMMENT_VIEWS,
} from "@/lib/admin-mobile-comment-fields";
import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";

const base = () => mergeSourceBlocksWithDefaults(createDefaultSourceBlocks());

describe("Telefona komentāru skats - lauku saraksts (makets 6A)", () => {
  it("cilnes: Dati / Komentāri / Kopsavilkumi", () => {
    expect(MOBILE_COMMENT_VIEWS.map((v) => v.label)).toEqual(["Dati", "Komentāri", "Kopsavilkumi"]);
  });

  it("satur esošos avotus no avotu bloku saraksta", () => {
    const ids = buildMobileSourceCommentFields(base(), vi.fn()).map((f) => f.id);
    for (const id of [
      "csdd", "ltab", "autodna", "carvertical", "carfax", "auto_records",
      "auto_records:serviceHistoryNotes", "auto_records:oilChangeIntervalNotes",
      "tjekbil", "finnik", "mnt_ee", "lkf_ee", "carinfo", "traficom_fi", "cc_vin", "asv", "tirgus",
    ]) {
      expect(ids).toContain(id);
    }
  });

  it("lauka izmaiņa izsauc to pašu updateSourceBlock ar pārējo bloku nemainītu", () => {
    const blocks = base();
    const update = vi.fn();
    const fields = buildMobileSourceCommentFields(blocks, update);
    fields.find((f) => f.id === "csdd")!.setValue("<p>Jauns</p>");
    expect(update).toHaveBeenCalledWith("csdd", { ...blocks.csdd, comments: "<p>Jauns</p>" });
    fields.find((f) => f.id === "auto_records:serviceHistoryNotes")!.setValue("serviss");
    expect(update).toHaveBeenLastCalledWith("auto_records", { ...blocks.auto_records, serviceHistoryNotes: "serviss" });
    fields.find((f) => f.id === "auto_records:oilChangeIntervalNotes")!.setValue("eļļa");
    expect(update).toHaveBeenLastCalledWith("auto_records", { ...blocks.auto_records, oilChangeIntervalNotes: "eļļa" });
  });

  it("Citi avoti: katra sadaļa savs lauks, mainās tikai šī sadaļa", () => {
    const blocks = base();
    blocks.citi_avoti = {
      ...blocks.citi_avoti,
      sections: [
        { ...blocks.citi_avoti.sections[0]!, comments: "a" },
        { ...blocks.citi_avoti.sections[0]!, comments: "b" },
      ],
    };
    const update = vi.fn();
    const fields = buildMobileSourceCommentFields(blocks, update).filter((f) => f.id.startsWith("citi_avoti:"));
    expect(fields.map((f) => f.value)).toEqual(["a", "b"]);
    fields[1]!.setValue("c");
    const next = update.mock.calls[0]![1] as { sections: { comments: string }[] };
    expect(next.sections.map((s) => s.comments)).toEqual(["a", "c"]);
  });

  it("PDF slēdzis: bloka līmenis vai lauka atslēga kā esošajā blokā", () => {
    const f = Object.fromEntries(buildMobileSourceCommentFields(base(), vi.fn()).map((x) => [x.id, x.pdf]));
    expect(f.csdd).toEqual({ kind: "field", key: "csdd:comments" });
    expect(f.ltab).toEqual({ kind: "block", key: "ltab" });
    expect(f.mnt_ee).toEqual({ kind: "block", key: "mnt_ee" });
    expect(f["auto_records:oilChangeIntervalNotes"]).toEqual({ kind: "block", key: "autoRecordsOilInterval" });
  });

  it("skaitītājs un tukšuma noteikšana", () => {
    expect(mobileCommentFilled("")).toBe(false);
    expect(mobileCommentFilled("<p> </p>")).toBe(false);
    expect(mobileCommentFilled("<p>Teksts</p>")).toBe(true);
    const c = mobileCommentCounts([{ value: "x" }, { value: "" }, { value: "y" }]);
    expect(mobileCommentCounterLabel(c)).toBe("2 no 3 aizpildīti");
  });
});
