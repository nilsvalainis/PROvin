import { describe, expect, it } from "vitest";

import { ctrRowsNotCovered } from "@/lib/checkthisreg-ingest-logic";
import { combineCtrDocs, ctrAiContext, ctrServiceHistoryNotes, ctrServiceWorkRows, parseCtrPdfItems, type CtrPdfTextItem } from "@/lib/checkthisreg-pdf-parse";
import { ctrFilesAutoAttach, isSafeCtrFileName } from "@/lib/ctr-order-files-logic";

const VIN = "WAUTEST0000000005";
const rows = (def: Array<[number, Array<[number, string]>]>): CtrPdfTextItem[] =>
  def.flatMap(([y, cells]) => cells.map(([x, str]) => ({ page: 1, x, y, w: str.length * 2.5, str })));

/** Audi izdruka: «Your» un «Audi» atsevišķi, «Service Center» + «Address» kolonnas (izdomāti dati). */
const overview = () =>
  rows([
    [558, [[28, "Your"], [70, "Audi"]]],
    [525, [[28, "Service history overview"]]],
    [498, [[28, "Vehicle data"]]],
    [483, [[31, "Vehicle identification number"], [172, VIN], [424, "Year"], [565, "2018"]]],
    [472, [[31, "Type designation"], [172, "RS TEST"], [424, "Engine code"], [565, "ABCD"]]],
    [461, [[31, "Date of delivery"], [172, "2017-11-13"]]],
    [413, [[30, "Date"], [109, "Mileage"], [180, "Type of Service"], [300, "Additional Work"], [435, "Mobility Guarantee"], [510, "Service Center"], [600, "Address"], [770, "Order Number"]]],
    [402, [[31, "25/05/2023"], [109, "127491 km"], [180, "Inspection with Oil change (flexible)"], [300, "✓ Spark plug"], [435, "Yes"], [510, "Autohaus Test"], [600, "Testweg 7, 50374 Teststadt, Germany"], [770, "44452"]]],
    [394, [[510, "Gmb H"]]],
  ]);

describe("Audi servisa grāmatas izdruka (RS5 01.01.2027)", () => {
  const c = combineCtrDocs([parseCtrPdfItems("AUDI - x.pdf", overview())]);

  it("nolasa vizīti, dīleri un pilsētu no atsevišķām kolonnām", () => {
    expect(c.unknownDocs).toEqual([]);
    expect(ctrServiceWorkRows(c, "Audi dīleris")).toEqual([
      { date: "25.05.2023", odometer: "127491", location: "Autohaus Test GmbH, Teststadt, Germany", works: "Inspection with Oil change (flexible)\nSpark plug" },
    ]);
  });

  it("piegādes datums un modeļa gads nonāk atskaitē", () => {
    expect(ctrServiceHistoryNotes(c)).toContain("Piegādāts klientam 13.11.2017 · modeļa gads 2018.");
  });

  it("jau esošu vizīti nedublē, jaunu pievieno", () => {
    const inc = ctrServiceWorkRows(c, "");
    const have = [{ date: "25.05.2023", odometer: "127491", location: "Autohaus Test", works: "Inspekcija ar eļļas maiņu (elastīgais intervāls)\nAizdedzes sveces" }];
    expect(ctrRowsNotCovered(have, inc)).toEqual([]);
    expect(ctrRowsNotCovered([], inc)).toHaveLength(1);
    expect(ctrRowsNotCovered([{ ...have[0], date: "01.01.2022", odometer: "5" }], inc)).toHaveLength(1);
  });

  it("nenolasīta izdruka nav «ierakstu nav»", () => {
    const u = combineCtrDocs([parseCtrPdfItems("x.pdf", rows([[500, [[28, "Vehicle data"]]], [480, [[28, VIN]]], [460, [[28, "Nezināms formāts"]]]]))]);
    expect(u.vehicleLine).toBe("");
    const t = ctrAiContext(u, { make: "Audi", receivedDmy: "01.01.2027" });
    expect(t).not.toContain("nav servisa vai remonta vizīšu");
    expect(t).toContain("neko neapgalvot");
  });
});

it("pielikumi: pašas pievienojas tikai servisa grāmatas izdrukas, faila nosaukums bez ceļa", () => {
  expect(ctrFilesAutoAttach(["vag_service_record"])).toBe(true);
  expect(ctrFilesAutoAttach(["renault_operation", "vag_service_record"])).toBe(false);
  expect(ctrFilesAutoAttach([])).toBe(false);
  expect(isSafeCtrFileName("2023-05-25 (118048671).pdf")).toBe(true);
  for (const bad of ["../x.pdf", "a/b.pdf", "x.json", ""]) expect(isSafeCtrFileName(bad)).toBe(false);
});
