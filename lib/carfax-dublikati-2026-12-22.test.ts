/** 22.12.2026: CARFAX Europe + ASV PDF no pasta dublēja bojājumus klienta PDF. Visi dati izdomāti. */
import { describe, expect, it } from "vitest";

import { carfaxBlockForClient, emptyCarfaxBlock, toPdfCarfaxBlock, type CarfaxBlockState } from "@/lib/admin-source-blocks";
import { mergeCarfaxDamageDetails, mergeCarfaxDamageTimeline, mergeCarfaxIncidentRows } from "@/lib/carfax-damage-merge";
import { applyCarfaxReportObject } from "@/lib/carfax-report";
import { emptyCarfaxReport, type CarfaxDamage, type CarfaxHistoryEvent, type CarfaxReport } from "@/lib/carfax-report-parse";

const damage = (x: Partial<CarfaxDamage>): CarfaxDamage => ({ date: "", country: "ASV", cause: "", areas: [], components: [], repairCost: "", severity: "", ...x });
const event = (x: Partial<CarfaxHistoryEvent>): CarfaxHistoryEvent => ({ date: "", odometerKm: "", event: "", eventLv: "Ziņots par bojājumu", country: "ASV", details: [], kind: "damage", ...x });
const report = (x: Partial<CarfaxReport>): CarfaxReport => ({ ...emptyCarfaxReport(), vin: "WBA00000000000001", ...x });

const EU = report({
  damages: [damage({ date: "03.2019", areas: ["Priekša kreisā"], repairCost: "1 000 - 2 000 €" })],
  history: [event({ date: "03.2019" }), event({ date: "05.2020", kind: "owner", eventLv: "Īpašnieka maiņa" })],
});
const US = report({
  market: "us",
  history: [event({ date: "12.03.2019", odometerKm: "48000", eventLv: "Ziņots par negadījumu; Iesaistīts cits transportlīdzeklis", details: ["Damage Report"] })],
});

const apply = (...rs: CarfaxReport[]): CarfaxBlockState => rs.reduce((b, r) => applyCarfaxReportObject(b, r).block, emptyCarfaxBlock());

describe("CARFAX: viens notikums - viena rinda", () => {
  it.each([
    ["EU, tad ASV", [EU, US]],
    ["ASV, tad EU", [US, EU]],
  ])("%s: bojājums klienta PDF vienreiz, ar datiem no abām atskaitēm", (_n, reports) => {
    const pdf = toPdfCarfaxBlock(apply(...reports))!;
    expect(pdf.incidentRows).toEqual([expect.objectContaining({ csngDate: "12.03.2019", lossAmount: "1 000 - 2 000 €", incidentNo: "ASV" })]);
    expect(pdf.damageDetails).toHaveLength(1);
    expect(pdf.damageDetails[0]!.damagedSides).toContain("Priekša kreisā");
    const damageRows = pdf.timeline.filter((r) => /negadījum|bojājum/i.test(r.description));
    expect(damageRows).toHaveLength(1);
    expect(damageRows[0]).toMatchObject({ date: "12.03.2019", odometer: "48000" });
    expect(damageRows[0]!.description).toContain("cits transportlīdzeklis");
    expect(pdf.timeline.some((r) => r.description === "Īpašnieka maiņa")).toBe(true);
  });

  it("jau saglabāts dublēts pasūtījums: PDF vienreiz, glabātais bloks nemainās", () => {
    const stored: CarfaxBlockState = {
      ...emptyCarfaxBlock(),
      incidents: [
        { csngDate: "03.2019", lossAmount: "Dati nav pieejami", incidentNo: "ASV" },
        { csngDate: "12.03.2019", lossAmount: "900 €", incidentNo: "" },
      ],
    };
    const before = JSON.stringify(stored);
    expect(toPdfCarfaxBlock(stored)!.incidentRows).toEqual([{ csngDate: "12.03.2019", lossAmount: "900 €", incidentNo: "ASV" }]);
    expect(JSON.stringify(stored)).toBe(before);
  });

  it("tā paša PDF atkārtota ielase: operatora labotā summa paliek, dublikāta nav", () => {
    const first = apply(EU);
    const edited = { ...first, incidents: first.incidents.map((r) => ({ ...r, lossAmount: "1 500 €" })) };
    const again = applyCarfaxReportObject(edited, EU).block;
    expect(again.incidents).toEqual(edited.incidents);
    expect(again.damageDetails).toEqual(first.damageDetails);
  });
});

describe("CARFAX: atšķirīgus notikumus neapvieno", () => {
  const inc = (csngDate: string, lossAmount = "", incidentNo = "ASV") => ({ csngDate, lossAmount, incidentNo });

  it("cita diena, cita valsts, cita summa - paliek abas", () => {
    for (const rows of [
      [inc("12.03.2019"), inc("20.03.2019")],
      [inc("12.03.2019", "", "ASV"), inc("12.03.2019", "", "Vācija")],
      [inc("12.03.2019", "500 €"), inc("12.03.2019", "900 €")],
    ]) expect(mergeCarfaxIncidentRows(rows)).toEqual(rows);
  });
  it("mēneša ieraksts ar divām iespējamām dienām - nav zināms, kurai pieder; paliek", () => {
    const rows = [inc("03.2019"), inc("12.03.2019"), inc("20.03.2019")];
    expect(mergeCarfaxIncidentRows(rows)).toEqual(rows);
  });
  it("cits tips, cits nobraukums un parastie ieraksti laikposmā paliek savā secībā", () => {
    const row = (date: string, description: string, odometer = "") => ({ date, country: "ASV", description, odometer, includeInPdf: true });
    const rows = [
      row("12.03.2019", "Ziņots par negadījumu", "48000"),
      row("12.03.2019", "Ziņots par pilnīgu bojāeju (total loss)", "48000"),
      row("12.03.2019", "Apkope: bojājumu pārbaude", "48000"),
      row("12.03.2019", "Ziņots par negadījumu", "91000"),
    ];
    expect(mergeCarfaxDamageTimeline(rows)).toEqual(rows);
  });
  it("zonas un detaļu grupas apvieno bez atkārtojumiem", () => {
    const d = (damagedSides: string, damageGroups: string) => ({ date: "12.03.2019", country: "ASV", lossAmount: "", damagedSides, damageGroups });
    expect(mergeCarfaxDamageDetails([d("Priekša", "Stikli"), d("priekša, Aizmugure", "Šasija")])).toEqual([d("Priekša, Aizmugure", "Stikli, Šasija")]);
  });
  it("no PDF izņemtas rindas teksts neparādās apvienotajā redzamajā rindā", () => {
    const row = (description: string, includeInPdf: boolean) => ({ date: "12.03.2019", country: "ASV", description, includeInPdf });
    const b = { ...emptyCarfaxBlock(), vehicleHistoryTimeline: [row("Ziņots par bojājumu: priekša", true), row("Ziņots par bojājumu: SLĒPTS", false)] };
    const out = carfaxBlockForClient(b as CarfaxBlockState).vehicleHistoryTimeline!;
    expect(out.filter((r) => r.includeInPdf !== false).map((r) => r.description)).toEqual(["Ziņots par bojājumu: priekša"]);
    expect(out).toHaveLength(2);
  });
});
