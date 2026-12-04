import { describe, expect, it } from "vitest";
import { translateStoredTraficomText } from "@/lib/traficom-report-parse";

describe("saglabātais Traficom teksts angliski (04.12)", () => {
  it("vecais ieraksts ar angļu rindām un sadalītu iekavu", () => {
    const old = [
      "Statuss: noņemts no reģistra (Decommissioned).",
      "Nodokļu statuss: RestrictionsPeriodic inspection not performed/approved",
      "Nodokļu statuss: Vehicle decommissioning (Deregistrated due to a",
      "Nodokļu statuss: damage)",
      "Nodokļu statuss: Vehicle decommissioning (Reregistration abroad)",
      "Nodokļu statuss: There is unpaid vehicle tax on the vehicle (oriģināls)",
      "Ierobežojumi: There is a notification of transfer entry for the vehicle (oriģināls)",
    ].join("\n");
    const out = translateStoredTraficomText(old);
    expect(out).not.toMatch(/Vehicle|Periodic|There is|damage\)/);
    expect(out).toContain("Tehniskā apskate nav nokārtota / apstiprināta.");
    expect(out).toContain("Auto noņemts no reģistra bojājuma dēļ.");
    expect(out).toContain("Nodokļu statuss: ir nesamaksāts transportlīdzekļa nodoklis.");
    expect(out).toContain("Ierobežojumi: Reģistrā ir paziņojums par īpašuma maiņu.");
    expect(translateStoredTraficomText(out)).toBe(out);
  });

  it("angļu «Vehicle status: Decommissioned.» un latviskas rindas", () => {
    expect(translateStoredTraficomText("Vehicle status: Decommissioned.\nRestriction: Vehicle decommissioning (Deregistrated due to a damage).")).toBe(
      "Statuss: noņemts no reģistra.\nIerobežojumi: Auto noņemts no reģistra bojājuma dēļ.",
    );
    expect(translateStoredTraficomText("Numurs: ABC-123")).toBe("Numurs: ABC-123");
  });
});
