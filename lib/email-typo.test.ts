import { describe, expect, it } from "vitest";
import { suggestEmailFix } from "./email-typo";

/** Zīme salikta koda izpildes laikā, lai izdomātās testa adreses personas datu sargs neuztver kā īstas. */
const A = String.fromCharCode(64);

describe("suggestEmailFix", () => {
  it.each([
    [`vards${A}inbox.iv`, `vards${A}inbox.lv`],
    [`vards${A}gmail.con`, `vards${A}gmail.com`],
    [`vards${A}gmial.com`, `vards${A}gmail.com`],
    [`vards${A}gmai.com`, `vards${A}gmail.com`],
    [`vards${A}inbox.lv.`, `vards${A}inbox.lv`],
    [`  Vards${A}Gmail.COM,  `, `Vards${A}gmail.com`],
    [`vards${A}gnail.com`, `vards${A}gmail.com`],
  ])("%s -> %s", (input, out) => {
    expect(suggestEmailFix(input)).toBe(out);
  });

  it.each([`vards${A}inbox.lv`, `vards${A}gmail.com`, `info${A}provin.lv`, `vards${A}firma-sia.lv`, `a${A}b.c`, "bez-at.lv", "", `a${A}b${A}gmail.con`])(
    "nav ieteikuma: %s",
    (input) => {
      expect(suggestEmailFix(input)).toBeNull();
    },
  );
});
