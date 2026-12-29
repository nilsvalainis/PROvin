import { describe, expect, it } from "vitest";
import { suggestEmailFix } from "./email-typo";

describe("suggestEmailFix", () => {
  it.each([
    ["vards@inbox.iv", "vards@inbox.lv"],
    ["vards@gmail.con", "vards@gmail.com"],
    ["vards@gmial.com", "vards@gmail.com"],
    ["vards@gmai.com", "vards@gmail.com"],
    ["vards@inbox.lv.", "vards@inbox.lv"],
    ["  Vards@Gmail.COM,  ", "Vards@gmail.com"],
    ["vards@gnail.com", "vards@gmail.com"],
  ])("%s -> %s", (input, out) => {
    expect(suggestEmailFix(input)).toBe(out);
  });

  it.each(["vards@inbox.lv", "vards@gmail.com", "info@provin.lv", "vards@firma-sia.lv", "a@b.c", "bez-at.lv", "", "a@b@gmail.con"])(
    "nav ieteikuma: %s",
    (input) => {
      expect(suggestEmailFix(input)).toBeNull();
    },
  );
});
