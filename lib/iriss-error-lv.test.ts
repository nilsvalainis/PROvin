import { describe, expect, it } from "vitest";
import { IRISS_NO_CONNECTION_LV, irissErrorLv } from "./iriss-error-lv";

describe("irissErrorLv", () => {
  it("pārlūka tīkla kļūdu nerāda angliski", () => {
    expect(irissErrorLv(new TypeError("Failed to fetch"), "Neizdevās.")).toBe(IRISS_NO_CONNECTION_LV);
    expect(irissErrorLv(new TypeError("Load failed"), "Neizdevās.")).toBe(IRISS_NO_CONNECTION_LV);
  });
  it("JSON lasīšanas kļūda -> latviskais rezerves teksts", () => {
    expect(irissErrorLv(new SyntaxError("Unexpected token <"), "Neizdevās.")).toBe("Neizdevās.");
    expect(irissErrorLv("x", "Neizdevās.")).toBe("Neizdevās.");
  });
  it("servera latvisko ziņu nemaina", () => {
    expect(irissErrorLv(new Error("Šo piedāvājumu vairs nevar labot."), "Neizdevās.")).toBe("Šo piedāvājumu vairs nevar labot.");
  });
});
