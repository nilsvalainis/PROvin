/**
 * 23.12.2026: klienta PDF CSDD kartīte «Reģistrācija» rādīja «Uzskaitē» auto, kam e.csdd statuss «nav reģistrēts»
 * (numuru salīdzināšana veikta). Nolieguma klasifikācija visās vietās, kur statusu lasa.
 */
import { describe, expect, it } from "vitest";
import { emptyCsddFields } from "@/lib/admin-source-blocks";
import { buildCsddBloki, csddBlokiT } from "@/lib/csdd-bloki";
import { buildCsddKpis } from "@/lib/csdd-bloki-pdf-html";
import { CSDD_STATUS_NOT_REGISTERED_NUMBERS_COMPARED } from "@/lib/csdd-registry-signals";
import { resolveLtabQueryTarget } from "@/lib/ltab-query-target";
import { ecsddRegisteredLv } from "@/lib/vin-scan/ecsdd-facts";

const RAW_NAV = "Tehniskie dati\nReģistrācijas statuss:\tnav reģistrēts\nMarka, modelis:\tOPEL VIVARO\nInformācija sagatavota elektroniski 17.12.2026 11:24:24\n";
const RAW_REMOVED =
  "Reģistrācijas statuss:\tnoņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 01.01.2099\nInformācija sagatavota elektroniski 17.12.2026 11:24:24\n";
const NOW = Date.UTC(2026, 11, 17);

function form(status: string, raw: string) {
  return { ...emptyCsddFields(), registrationStatus: status, rawUnprocessedData: raw };
}

describe("CSDD kartīte «Reģistrācija»", () => {
  it("nav reģistrēts -> «Nav reģistrēts Latvijā», neitrāls tonis, nekad «Uzskaitē»", () => {
    const f = form(CSDD_STATUS_NOT_REGISTERED_NUMBERS_COMPARED, RAW_NAV);
    for (const b of [buildCsddBloki(f, "lv", NOW), null]) {
      const k = buildCsddKpis(f, b, "lv").find((x) => x.label === csddBlokiT("kpiRegistration", "lv"));
      expect(k?.bigHtml).toBe("Nav reģistrēts Latvijā");
      expect(k?.tone).toBe("neu");
    }
    for (const lang of ["en", "ru", "de"] as const) {
      const k = buildCsddKpis(f, null, lang)[0];
      expect(k.bigHtml).not.toBe(csddBlokiT("kpiRegistered", lang));
    }
  });

  it("statuss tikai «nav reģistrēts» (bez iekavām) arī nav «Uzskaitē»", () => {
    const k = buildCsddKpis(form("nav reģistrēts", RAW_NAV), null, "lv")[0];
    expect(k.bigHtml).toBe("Nav reģistrēts Latvijā");
  });

  it("noņemts no uzskaites paliek «Noņemts no uzskaites» (nav eksports)", () => {
    const f = form("noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 01.01.2099", RAW_REMOVED);
    const k = buildCsddKpis(f, buildCsddBloki(f, "lv", NOW), "lv")[0];
    expect(k.bigHtml).toBe("Noņemts no uzskaites");
    expect(k.tone).toBe("neu");
    expect(k.bigHtml).not.toMatch(/eksport|izvest/i);
  });

  it("uzskaitē paliek «Uzskaitē»", () => {
    const k = buildCsddKpis(form("Uzskaitē", "Reģistrācijas statuss:\tUzskaitē\n"), null, "lv")[0];
    expect(k.bigHtml).toBe("Uzskaitē");
    expect(k.tone).toBe("");
  });
});

describe("statusa klasifikācija: noliegums nav «reģistrēts»", () => {
  it("VIN SCAN e.csdd: nav reģistrēts -> false, uzskaitē -> true, noņemts -> false", () => {
    expect(ecsddRegisteredLv("nav reģistrēts")).toBe(false);
    expect(ecsddRegisteredLv(CSDD_STATUS_NOT_REGISTERED_NUMBERS_COMPARED)).toBe(false);
    expect(ecsddRegisteredLv("Uzskaitē")).toBe(true);
    expect(ecsddRegisteredLv("noņemts no uzskaites")).toBe(false);
  });

  it("LTAB mērķis: nav reģistrēts ar numuru netiek vaicāts kā reģistrēts", () => {
    const csdd = { ...emptyCsddFields(), registrationNumber: "AB1234", registrationStatus: "nav reģistrēts", registry: undefined };
    expect(resolveLtabQueryTarget(csdd)).toEqual({ kind: "skip", reason: "not_registered_lv" });
    const ok = { ...csdd, registrationStatus: "Uzskaitē" };
    expect(resolveLtabQueryTarget(ok).kind).toBe("plate");
  });
});
