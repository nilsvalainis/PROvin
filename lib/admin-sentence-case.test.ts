import { describe, expect, it } from "vitest";
import { adminSentenceCase } from "@/lib/admin-sentence-case";

describe("adminSentenceCase", () => {
  it("lielie burti -> teikuma reģistrs, saīsinājumi paliek", () => {
    expect(adminSentenceCase("DĪLERA DATI")).toBe("Dīlera dati");
    expect(adminSentenceCase("MNT.EE IGAUNIJA")).toBe("MNT.EE Igaunija");
    expect(adminSentenceCase("LKF.EE OCTA")).toBe("LKF.EE OCTA");
    expect(adminSentenceCase("NOBRAUKUMA VĒSTURE")).toBe("Nobraukuma vēsture");
    expect(adminSentenceCase("CITI AVOTI")).toBe("Citi avoti");
    expect(adminSentenceCase("CSDD")).toBe("CSDD");
  });
  it("jaukts teksts netiek aiztikts", () => {
    expect(adminSentenceCase("Dīlera dati - servisa vēsture")).toBe("Dīlera dati - servisa vēsture");
    expect(adminSentenceCase("Izsoļu portālu arhīvs")).toBe("Izsoļu portālu arhīvs");
  });
});
