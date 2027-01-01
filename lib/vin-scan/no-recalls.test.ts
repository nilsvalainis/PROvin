import { describe, expect, it } from "vitest";

import { parseOrderVinScanRecord } from "@/lib/order-vin-scan";
import { vinScanEvidenceText } from "@/lib/vin-scan-evidence";
import { VIN_SCAN_CATALOG, VIN_SCAN_SOURCE_IDS } from "@/lib/vin-scan/catalog";
import { vinScanCanarySourceIds } from "@/lib/vin-scan/canary";
import { freeVinScanSourceIds } from "@/lib/vin-scan/free-sources";
import { vinScanManualLinks } from "@/lib/vin-scan/manual-links";
import { REMOVED_RECALL_SOURCE_IDS, isRecallFlagText, withoutVinScanRecalls } from "@/lib/vin-scan/no-recalls";

const RECALL_RE = /atsaukum|recall|safety.?gate|rapex|complaint/i;

/** Vecs saglabāts ieraksts (izdomāts VIN), kā to rakstīja līdz 01.01.2027. */
const OLD_RECORD = {
  at: "2026-12-20T10:00:00.000Z",
  vin: "WVWZZZ1KZ6W000001",
  status: "done",
  indicators: [
    { id: "eu_safety_gate", label: "ES Safety Gate", country: "EU", status: "found", summary: "3 atsaukumi", detail: "", recalls: [{ title: "Bremzes" }] },
    { id: "recall_vw", label: "VW Group atsaukumi", country: "OEM", status: "none", summary: "atsaukumu nav", detail: "" },
    { id: "carpass", label: "Car-Pass", country: "BE", status: "none", summary: "Atsaukumu nav", detail: "" },
    {
      id: "rdw",
      label: "RDW",
      country: "NL",
      status: "found",
      summary: "VOLKSWAGEN GOLF, 2012, NAP: loģisks, atvērts atsaukums",
      detail: "1. reģistrācija: 01.01.2012\nAtsaukums MGP000001 26.06.2026 [atvērts]: apraksts\nEksportēts no NL: nē",
      flags: { registrationCountry: "NL", recallCount: 1 },
      recalls: [{ title: "MGP000001" }],
    },
    {
      id: "tjekbil",
      label: "tjekbil.dk",
      country: "DK",
      status: "found",
      summary: "VW Golf",
      detail: "Reģistrēta ķīla (Bilbogen).\nRAPEX / atsaukumu ieraksti: 2.",
      mileage: [{ date: "2020-05-01", odometer: "150000", source: "tjekbil.dk" }],
      flags: { registrationCountry: "DK", lien: true },
    },
  ],
};

describe("VIN SCAN bez ražotāja atsaukumiem (Nils 01.01.2027)", () => {
  it("katalogā, skenēšanā, saitēs un uzraudzībā atsaukumu avotu nav", () => {
    for (const id of REMOVED_RECALL_SOURCE_IDS) expect(VIN_SCAN_SOURCE_IDS as readonly string[], id).not.toContain(id);
    for (const item of VIN_SCAN_CATALOG) expect(`${item.id} ${item.label} ${item.hint} ${item.openUrl("WBA5R1C0XLFH42873")}`, item.id).not.toMatch(RECALL_RE);
    for (const id of [...freeVinScanSourceIds(), ...vinScanCanarySourceIds()]) expect(id).not.toMatch(RECALL_RE);
    for (const vin of ["WBA5R1C0XLFH42873", "TMBJH9NP9N7043581", "5J8TB2H53CA000001"]) {
      expect(vinScanManualLinks(vin).map((l) => `${l.id} ${l.label} ${l.href}`).join("\n")).not.toMatch(RECALL_RE);
    }
  });

  it("vecs momentuzņēmums nelūzt: avoti un atsaukumu rindas pazūd, pārējie dati paliek", () => {
    const record = parseOrderVinScanRecord(OLD_RECORD)!;
    expect(record.indicators.map((i) => i.id)).toEqual(["rdw", "tjekbil"]);
    expect(JSON.stringify(record)).not.toMatch(RECALL_RE);
    const [rdw, tjekbil] = record.indicators;
    expect(rdw!.summary).toBe("VOLKSWAGEN GOLF, 2012, NAP: loģisks");
    expect(rdw!.detail).toBe("1. reģistrācija: 01.01.2012\nEksportēts no NL: nē");
    expect(tjekbil!.detail).toBe("Reģistrēta ķīla (Bilbogen).");
    expect(tjekbil!.flags).toEqual({ registrationCountry: "DK", lien: true });
    expect(tjekbil!.mileage).toHaveLength(1);
    const evidence = vinScanEvidenceText(OLD_RECORD as never);
    expect(evidence).toContain("150000");
    expect(evidence).not.toMatch(RECALL_RE);
  });

  it("nemainītu rindu atdod to pašu objektu; karoga teksta pazīme precīza", () => {
    const row = { id: "csdd", summary: "x", detail: "" };
    expect(withoutVinScanRecalls([row])[0]).toBe(row);
    expect(isRecallFlagText("NHTSA: atsaukumi 2")).toBe(true);
    expect(isRecallFlagText("CSDD: auto meklēšanā")).toBe(false);
  });
});
