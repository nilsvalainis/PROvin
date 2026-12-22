import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { WaybillPapersView } from "@/components/admin/IrissWaybillPapers";
import {
  applyCompanyInfo,
  certificateLevel,
  daysLeft,
  dueWaybillAlertPushes,
  emptyWaybillPapers,
  expiryLevel,
  parseCompanyInfoReport,
  parseWaybillPapers,
  setPlateCsddUntil,
  setPlateOcta,
  waybillAlerts,
} from "@/lib/iriss-waybill-alerts";
import { openCsddAccountAlerts, parseCsddAccountAlert } from "@/lib/iriss-ttr-control";
import { renderText } from "@/lib/test-render";

const NOW = Date.parse("2026-12-22T12:00:00.000Z");
const report = (freeCertificates: number | null, readAt = "2026-12-22T10:00:00.000Z", plates: unknown[] = []) => parseCompanyInfoReport({ readAt, freeCertificates, plates })!;
const withFree = (n: number) => applyCompanyInfo(emptyWaybillPapers(), report(n));
const octa = (until: string) => setPlateOcta(emptyWaybillPapers(), "B193-7", until, "");

describe("robežas", () => {
  it("apliecības: 4 / 3 / 0 / nav zināms", () => {
    expect([4, 3, 1, 0, null].map(certificateLevel)).toEqual(["ok", "low", "low", "none", "unknown"]);
    expect(waybillAlerts(withFree(4), NOW)).toEqual([]);
    expect(waybillAlerts(withFree(3), NOW)).toMatchObject([{ severe: false, title: "Brīvas īpašumtiesību apliecības: 3", text: expect.stringContaining("Nolasīts 22.12.2026, 12:00") }]);
    expect(waybillAlerts(withFree(0), NOW)).toMatchObject([{ severe: true, title: "Nav brīvu īpašumtiesību apliecību" }]);
    expect(waybillAlerts(emptyWaybillPapers(), NOW)).toEqual([]);
  });

  it("dienas: 14 nebrīdina, 13 brīdina, 0 ir pēdējā diena, tad beidzies", () => {
    expect([14, 13, 0, -1, null].map(expiryLevel)).toEqual(["ok", "soon", "soon", "expired", "unknown"]);
    expect(waybillAlerts(octa("2027-01-05"), NOW)).toEqual([]);
    expect(waybillAlerts(octa("2027-01-04"), NOW)).toMatchObject([{ severe: false, title: "B193-7 OCTA drīz beidzas", text: "Līdz 04.01.2027, palikušas 13 dienas." }]);
    expect(waybillAlerts(octa("2026-12-22"), NOW)[0].text).toBe("Līdz 22.12.2026, šodien ir pēdējā diena.");
    expect(waybillAlerts(octa("2026-12-21"), NOW)).toMatchObject([{ severe: true, title: "B193-7 OCTA beidzies" }]);
  });

  it("diena mainās pusnaktī pēc Rīgas laika, arī pāri vasaras laika maiņai", () => {
    expect(daysLeft("2026-12-23", Date.parse("2026-12-22T21:59:00.000Z"))).toBe(1);
    expect(daysLeft("2026-12-23", Date.parse("2026-12-22T22:00:00.000Z"))).toBe(0);
    // 28.03.2027 Latvijā pāriet uz vasaras laiku.
    expect(daysLeft("2027-04-05", Date.parse("2027-03-22T10:00:00.000Z"))).toBe(14);
    expect(daysLeft("nav", NOW)).toBeNull();
    expect(daysLeft("2027-02-30", NOW)).toBeNull();
  });

  it("numurzīmes derīgums CSDD: tas pats slieksnis; stingrākie pirmie", () => {
    const doc = applyCompanyInfo(octa("2027-01-04"), report(2, undefined, [{ plate: "B762-7", validUntil: "2026-12-20" }]));
    expect(waybillAlerts(doc, NOW).map((a) => [a.severe, a.title])).toEqual([
      [true, "B762-7 derīgums CSDD beidzies"],
      [false, "Brīvas īpašumtiesību apliecības: 2"],
      [false, "B193-7 OCTA drīz beidzas"],
    ]);
  });
});

describe("nolasījums un krātuve", () => {
  it("neizdevies vai vecāks nolasījums iepriekšējo skaitu un tā laiku nemaina; OCTA paliek", () => {
    const doc = applyCompanyInfo(octa("2027-03-25"), report(5));
    const later = applyCompanyInfo(doc, report(null, "2026-12-23T10:00:00.000Z", [{ plate: "B193-7", validUntil: "2027-03-24" }]));
    expect(later.certificates).toEqual({ free: 5, readAt: "2026-12-22T10:00:00.000Z", lowSince: "" });
    expect(later.plates["B193-7"]).toMatchObject({ octaUntil: "2027-03-25", csddUntil: "2027-03-24", csddReadAt: "2026-12-23T10:00:00.000Z" });
    expect(applyCompanyInfo(doc, report(1, "2026-12-01T10:00:00.000Z")).certificates?.free).toBe(5);
    expect(parseWaybillPapers(JSON.parse(JSON.stringify(later)))).toEqual(later);
  });

  it("ar roku ievadīts derīgums: tie paši sliekšņi; jaunāks CSDD nolasījums ņem virsroku, vecāks nē", () => {
    const manual = (until: string) => setPlateCsddUntil(octa("2027-03-25"), "B192-7", until, NOW);
    expect(["2027-01-05", "2027-01-04", "2026-12-22", "2026-12-21"].map((d) => waybillAlerts(manual(d), NOW).map((a) => a.title))).toEqual([
      [],
      ["B192-7 derīgums CSDD drīz beidzas"],
      ["B192-7 derīgums CSDD drīz beidzas"],
      ["B192-7 derīgums CSDD beidzies"],
    ]);
    const doc = manual("2027-01-04");
    const read = (readAt: string) => applyCompanyInfo(doc, report(null, readAt, [{ plate: "B192-7", validUntil: "2027-05-01" }])).plates["B192-7"];
    expect(read("2026-12-22T11:59:59.000Z")).toMatchObject({ csddUntil: "2027-01-04", csddManual: true });
    expect(read("2026-12-22T12:00:01.000Z")).toEqual({ csddUntil: "2027-05-01", csddReadAt: "2026-12-22T12:00:01.000Z", octaUntil: "", octaPolicy: "" });
    // Saglabājot tikai OCTA, nolasītais datums paliek nolasīts.
    const fromCsdd = applyCompanyInfo(emptyWaybillPapers(), report(null, undefined, [{ plate: "B193-7", validUntil: "2027-03-24" }]));
    expect(setPlateCsddUntil(fromCsdd, "B193-7", "2027-03-24", NOW)).toBe(fromCsdd);
    expect(setPlateCsddUntil(doc, "B192-7", "", NOW + 1).plates["B192-7"]?.csddUntil).toBe("");
    expect(parseWaybillPapers(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it("ziņojums bez droši nolasīta satura nav derīgs", () => {
    for (const bad of [null, {}, { readAt: "x", freeCertificates: 3 }, { readAt: "2026-12-22T10:00:00.000Z", freeCertificates: null, plates: [] }, { readAt: "2026-12-22T10:00:00.000Z", freeCertificates: "3" }]) {
      expect(parseCompanyInfoReport(bad)).toBeNull();
    }
  });
});

describe("telefona paziņojums", () => {
  it("vienreiz uz slieksni; jaunai reizei un jaunam datumam - no jauna; naktī nesūta", () => {
    const sent: Record<string, string> = {};
    const push = (doc: ReturnType<typeof withFree>, at = NOW) => dueWaybillAlertPushes(doc, sent, at).map((d) => ((sent[d.key] = "x"), d.message.title));
    let doc = withFree(3);
    expect(push(doc, Date.parse("2026-12-22T22:30:00.000Z"))).toEqual([]);
    expect(push(doc)).toEqual(["Brīvas īpašumtiesību apliecības: 3"]);
    doc = applyCompanyInfo(doc, report(2, "2026-12-23T10:00:00.000Z"));
    expect(push(doc)).toEqual([]);
    doc = applyCompanyInfo(doc, report(0, "2026-12-24T10:00:00.000Z"));
    expect(push(doc)).toEqual(["Nav brīvu īpašumtiesību apliecību"]);
    doc = applyCompanyInfo(applyCompanyInfo(doc, report(20, "2026-12-25T10:00:00.000Z")), report(3, "2027-02-01T10:00:00.000Z"));
    expect(push(doc)).toEqual(["Brīvas īpašumtiesību apliecības: 3"]);
    expect(push(octa("2027-01-04"))).toEqual(["B193-7 OCTA drīz beidzas"]);
    expect(push(octa("2027-01-04"))).toEqual([]);
    expect(push(octa("2027-01-04"), Date.parse("2027-01-05T10:00:00.000Z"))).toEqual(["B193-7 OCTA beidzies"]);
  });
});

describe("lapā", () => {
  const text = (doc: ReturnType<typeof withFree>) => renderText(createElement(WaybillPapersView, { papers: doc, nowMs: NOW, onSaved: () => {} }));
  it("«Jārīkojas» tikai, ja ir ko darīt; nezināmais ir nosaukts", () => {
    const empty = text(emptyWaybillPapers());
    expect(empty).not.toContain("Jārīkojas");
    expect(empty).toContain("Brīvas īpašumtiesību apliecības: nav zināms");
    expect(empty).toMatch(/B192-7\s*OCTA: nav ievadīts/);
    expect(text(withFree(3))).toContain("Jārīkojas");
  });

  it("beigusies CSDD parole ir pirmā; pazūd, kad šīs firmas numuri atkal nolasīti", () => {
    const alert = parseCsddAccountAlert({ account: "IRISS", kind: "password_expired", at: "2026-12-22T10:00:00.000Z", text: "Beidzies" })!;
    const plate = (p: string, checkedAt: string) => ({ plate: p, ok: true, checkedAt });
    const open = openCsddAccountAlerts([alert], [plate("B193-7", "2026-12-22T09:00:00.000Z"), plate("B192-7", "2026-12-22T11:00:00.000Z")]);
    expect(open).toMatchObject([{ title: "Beigusies CSDD parole. Nomaini to my.csdd.gov.lv", text: expect.stringContaining("SIA ĪRISS") }]);
    expect(openCsddAccountAlerts([alert], [plate("B193-7", "2026-12-22T11:00:00.000Z")])).toEqual([]);
    const shown = renderText(createElement(WaybillPapersView, { papers: withFree(3), accounts: open, nowMs: NOW, onSaved: () => {} }));
    expect(shown.indexOf("Beigusies CSDD parole")).toBeLessThan(shown.indexOf("Brīvas īpašumtiesību apliecības: 3"));
    expect(shown).toContain("Jārīkojas");
  });
});
