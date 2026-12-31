/** 31.12 (Audi A3 8P): tirdzniecības reģistra auto Latvijā un Nila labojumi pret FlashMax. */
import { describe, expect, it } from "vitest";

import { emptyCsddFields as emptyCsdd } from "@/lib/admin-source-blocks";
import { buildCsddWarningSummaryTiles } from "@/lib/csdd-bloki-pdf-html";
import { buildCsddRegistrySignalFactLines } from "@/lib/csdd-registry-signals";
import { computeProvinInfoBannersFromPayloadSlice } from "@/lib/provin-alert-banners";
import { applyClientWordingReplacements } from "@/lib/provin-client-wording";
import { trimDpfAfterGoodMeasurement } from "@/lib/tech-risk-text-postprocess";

const NOW = Date.UTC(2026, 11, 31, 12);
const STATUS = "Noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 06.10.2026";
const csdd = (trade: boolean) => ({
  ...emptyCsdd(),
  registrationStatus: STATUS,
  rawUnprocessedData: `Reģistrācijas statuss:\t${STATUS}\n${trade ? "CSDD Tirdzniecības reģistra statuss: Ir ievietots\n" : ""}`,
  ownerRegistrationEvents: [{ date: "01.10.2026", label: "Pirmā reģistrācija" }],
});

describe("tirdzniecības reģistrā esošs auto ir Latvijā", () => {
  it("kartīte skaita no 1. reģistrācijas līdz šodienai, ne līdz ceļu atļaujas beigām", () => {
    const b = computeProvinInfoBannersFromPayloadSlice({ csddForm: csdd(true) }, new Date(NOW), "lv")[0];
    expect(b).toMatchObject({ label: "Atrodas Latvijā", value: "2 mēn.", note: "Kopš 01.10.2026" });
    expect(b?.text).toContain("vismaz kopš 01.10.2026");
    expect(b?.text).not.toContain("06.10.2026");
  });
  it("bez tirdzniecības reģistra paliek augšējā robeža, bez «(0 mēnešu)»", () => {
    const b = computeProvinInfoBannersFromPayloadSlice({ csddForm: csdd(false) }, new Date(NOW), "lv")[0];
    expect(b).toMatchObject({ label: "Reģistrācija Latvijā", value: "≤ 5 dienas" });
    expect(b?.text).not.toContain("0 mēnešu");
  });
  it("reģistrācijas kartīte: «Noņemts no uzskaites · tirdzniecības reģistrā», nevis «Atļauja beigusies»", () => {
    const reg = (t: boolean) => buildCsddWarningSummaryTiles(csdd(t), "lv", NOW).find((x) => x.id === "csdd-registration");
    expect(reg(true)).toMatchObject({ value: "Noņemts no uzskaites", noteSegments: expect.arrayContaining(["Ievietots tirdzniecības reģistrā"]) });
    expect(reg(false)?.value).toBe("Atļauja beigusies 06.10.2026");
  });
  it("AI faktos nav atļaujas termiņa un pārreģistrācijas brīdinājuma", () => {
    const t = buildCsddRegistrySignalFactLines(csdd(true), NOW).join("\n");
    expect(t).toContain("tirdzniecības reģistrā");
    expect(t).not.toMatch(/BEIGUSIES|06\.10\.2026/);
  });
});

describe("statuss no e.csdd ielases (aiContextRaw)", () => {
  it("īstā ielase: rinda ir tikai aiContextRaw - signāls nepazūd", () => {
    const c = { ...csdd(false), aiContextRaw: "CSDD e-pakalpojums (28.12.2026):\nCSDD Tirdzniecības reģistra statuss: Ir ievietots\n" };
    expect(computeProvinInfoBannersFromPayloadSlice({ csddForm: c }, new Date(NOW), "lv")[0]?.label).toBe("Atrodas Latvijā");
  });
});

describe("Nila labojumi kodā", () => {
  it.each([
    ["Dzinējs jāiedarbina pilnībā atdzisušam. Starta brīdī klausieties.", "Dzinēju vēlams iedarbināt pilnībā aukstu. Starta brīdī klausieties."],
    ["Jāpārbauda visu 5 pārnesumu pārslēgšanās. Sinhronizatoriem jādarbojas bez pretestības un krakšķiem.", "Jāpārbauda visu pārnesumu pārslēgšanās."],
    ["Var parādīties raustīšanās slodzē. Tas ir galvenais šī dzinēja darbības risks.", "Var parādīties raustīšanās slodzē."],
  ])("%s", (src, out) => expect(applyClientWordingReplacements(src).trim()).toBe(out));

  it("labs daļiņu mērījums - bez normas un tīrīšanas; slikts paliek", () => {
    const tail = " Labā stāvoklī esošam daļiņu filtram daļiņu skaits parasti nepārsniedz 100 000 uz cm3. Filtru var nākties tīrīt vai mainīt.";
    const good = "CSDD apskatē 02.10.2026 cieto daļiņu mērījums bija 1 100 uz cm3, un trūkumi netika konstatēti.";
    expect(trimDpfAfterGoodMeasurement(good + tail)).toBe(good);
    const bad = "Cieto daļiņu mērījums bija 640 000 uz cm3." + tail;
    expect(trimDpfAfterGoodMeasurement(bad)).toBe(bad);
  });
});
