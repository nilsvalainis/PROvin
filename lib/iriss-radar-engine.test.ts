import { describe, expect, it, vi } from "vitest";
import { emptyIrissCriteria, irissCriteriaValue } from "@/lib/iriss-criteria-types";
import { applyIrissRadarEngine, irissRadarSpecFromCriteria, mergeIrissRadarReads, type IrissRadarSpec, type IrissRadarVehicle } from "@/lib/iriss-radar-engine";
import { listingSpecCells } from "@/lib/iriss-listings-card";

const A: IrissRadarSpec = { kwRanges: [[100, 100], [110, 110], [120, 120], [130, 130]], ccFrom: 1982, ccTo: 1986 };
const B: IrissRadarSpec = { kwRanges: [[120, 120], [129, 129], [136, 136], [147, 149], [158, 158], [162, 162]], ccFrom: 2395, ccTo: 2405 };

type Row = { stock: string; title: string; reg: string; kw: number; euro: string; cc: number; expect: "A" | "B" | "out" };
// Auto1 auto lapas, 29.12.2026 (uzdevumi/VOLVO-RADARI-2026-12-29.md, 2. tabula)
const CARS: Row[] = [
  { stock: "MS58137", title: "V70 2.0 D3", reg: "2013-06", kw: 100, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "SW39305", title: "V60 2.0 D3", reg: "2013-06", kw: 100, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "EP15521", title: "V70 2.0 D3", reg: "2013-04", kw: 100, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "KV43259", title: "V40 Cross Country 2.0 D3", reg: "2014-03", kw: 110, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "DK49224", title: "V40 2.0 D3", reg: "2015-04", kw: 110, euro: "EURO6", cc: 1969, expect: "out" },
  { stock: "UD12411", title: "V40 CC 2.0 D3", reg: "2015-05", kw: 110, euro: "EURO6", cc: 1969, expect: "out" },
  { stock: "XL19796", title: "V60 2.0 D3", reg: "2015-06", kw: 110, euro: "EURO6", cc: 1969, expect: "out" },
  { stock: "WF43036", title: "XC60 2.0 D3", reg: "2016-12", kw: 110, euro: "EURO6", cc: 1969, expect: "out" },
  { stock: "LF78197", title: "V40 2.0 D3", reg: "2017-04", kw: 110, euro: "EURO6", cc: 1969, expect: "out" },
  { stock: "CH24243", title: "XC60 2.0 D3", reg: "2017-09", kw: 110, euro: "EURO6", cc: 1969, expect: "out" },
  { stock: "JN58698", title: "S60 2.0 D4", reg: "2011-09", kw: 120, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "ME68918", title: "XC60 2.0 D4", reg: "2012-11", kw: 120, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "US95791", title: "V70 2.0 D4", reg: "2014-07", kw: 120, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "FZ38067", title: "XC60 2.4 D4", reg: "2012-04", kw: 120, euro: "EURO5", cc: 2400, expect: "B" },
  { stock: "EG07403", title: "C70 2.0 D4", reg: "2013-07", kw: 130, euro: "EURO5", cc: 1984, expect: "A" },
  { stock: "RC84318", title: "XC90 2.4 D5", reg: "2011-03", kw: 147, euro: "EURO5", cc: 2400, expect: "B" },
  { stock: "LS12548", title: "XC60 2.4 D5", reg: "2015-03", kw: 158, euro: "EURO5", cc: 2400, expect: "B" },
  { stock: "SX27378", title: "XC60 2.4 D5", reg: "2012-03", kw: 158, euro: "EURO5", cc: 2400, expect: "B" },
  { stock: "AT04920", title: "XC60 2.4 D5", reg: "2015-07", kw: 162, euro: "EURO6", cc: 2400, expect: "B" },
];

type V = IrissRadarVehicle & { id: string; platform: string; externalId: string; stockNumber?: string; detailUrl: string };
const vehicle = (r: Row, withCc: boolean): V => ({
  id: r.stock,
  platform: "auto1",
  externalId: r.stock,
  stockNumber: r.stock,
  detailUrl: `https://www.auto1.com/en/app/merchant/car/${r.stock}`,
  manufacturer: "Volvo",
  title: r.title,
  fuel: "diesel",
  powerKw: String(r.kw),
  firstRegistration: `${r.reg}-01`,
  emissionStandard: r.euro,
  ...(withCc ? { engineCc: r.cc, engineCcSource: "detail" as const } : {}),
});

async function radarOf(r: Row, withCc: boolean, budget = 0) {
  const v = vehicle(r, withCc);
  const a = (await applyIrissRadarEngine([v], A, { budget: { left: budget } })).length > 0;
  const b = (await applyIrissRadarEngine([v], B, { budget: { left: budget } })).length > 0;
  return a ? "A" : b ? "B" : "out";
}

describe("Volvo radari A un B pret 19 Auto1 auto (tilpums zināms)", () => {
  for (const r of CARS) {
    it(`${r.stock} ${r.title} ${r.kw} kW -> ${r.expect}`, async () => {
      expect(await radarOf(r, true)).toBe(r.expect);
    });
  }
});

describe("bez tilpuma (pirmatlase pēc kW, Euro klases un virsraksta)", () => {
  it("110 kW ar Euro 6 un virsraksts «2.4» no A nonāk ārā, pārējie 19 nemaina radaru", async () => {
    for (const r of CARS) {
      const got = await radarOf(r, false);
      if (r.kw === 110) expect(got).toBe(r.euro === "EURO6" ? "out" : "A");
      else expect(got).toBe(r.expect);
    }
  });

  it("110 kW Euro 5 paliek ar atzīmi «jāpārbauda 110 kW», citi bez tilpuma ar sarkanu «nav zināms» tikai ja virsraksts nepasaka", async () => {
    const [kv] = await applyIrissRadarEngine([vehicle(CARS[3]!, false)], A, { budget: { left: 0 } });
    expect(kv?.engineCheck).toBe("check_110");
    const [ms] = await applyIrissRadarEngine([vehicle(CARS[0]!, false)], A, { budget: { left: 0 } });
    expect(ms?.engineCheck).toBeUndefined();
    const noTitle = { ...vehicle(CARS[10]!, false), title: "S60 D4" };
    const [x] = await applyIrissRadarEngine([noTitle], A, { budget: { left: 0 } });
    expect(x?.engineCheck).toBe("cc_unknown");
  });

  it("110 kW bez tilpuma, reģistrēts 2016. un vēlāk, vai bez gada, netiek rādīts", async () => {
    const late = { ...vehicle(CARS[3]!, false), emissionStandard: "", firstRegistration: "2016-02-01" };
    expect(await applyIrissRadarEngine([late], A, { budget: { left: 0 } })).toEqual([]);
    const noYear = { ...vehicle(CARS[3]!, false), emissionStandard: "", firstRegistration: "", year: "" };
    expect(await applyIrissRadarEngine([noYear], A, { budget: { left: 0 } })).toEqual([]);
  });

  it("Euro 6 teksts virsrakstā arī izslēdz 110 kW", async () => {
    const v = { ...vehicle(CARS[3]!, false), emissionStandard: "", title: "V40 2.0 D3 Euro 6d" };
    expect(await applyIrissRadarEngine([v], A, { budget: { left: 0 } })).toEqual([]);
  });

  it("100 kW ar reģistrāciju 2010-2011 iet ar atzīmi «jāpārbauda 100 kW»", async () => {
    const v = { ...vehicle(CARS[0]!, false), title: "V70 D3", firstRegistration: "2011-03-01" };
    const [got] = await applyIrissRadarEngine([v], A, { budget: { left: 0 } });
    expect(got?.engineCheck).toBe("check_100");
  });

  it("aizliegtie 133, 140 un 151 kW nekad neiekļūst radaros", async () => {
    for (const kw of [133, 140, 151]) {
      const v = { ...vehicle(CARS[10]!, true), powerKw: String(kw) };
      expect(await applyIrissRadarEngine([v], A, { budget: { left: 0 } })).toEqual([]);
      expect(await applyIrissRadarEngine([v], B, { budget: { left: 0 } })).toEqual([]);
    }
  });

  it("plug-in hibrīds V60 D6 netiek ņemts", async () => {
    const v = { ...vehicle(CARS[12]!, false), title: "V60 D6 Twin Engine", powerKw: "120" };
    expect(await applyIrissRadarEngine([v], A, { budget: { left: 0 } })).toEqual([]);
  });
});

describe("Autobid klase un eCarsTrade kartīte", () => {
  it("klase 2.4 izslēdz no A, klase 2.0 no B; 110 kW ar klasi 2.0 tomēr jāpārbauda", async () => {
    const base = { ...vehicle(CARS[10]!, false), platform: "autobid", emissionStandard: "" };
    expect(await applyIrissRadarEngine([{ ...base, title: "V60 D4", engineLiters: 24 }], A, { budget: { left: 0 } })).toEqual([]);
    expect(await applyIrissRadarEngine([{ ...base, title: "V60 D4", engineLiters: 20 }], B, { budget: { left: 0 } })).toEqual([]);
    const [ok] = await applyIrissRadarEngine([{ ...base, title: "V60 D4", engineLiters: 20 }], A, { budget: { left: 0 } });
    expect(ok?.engineCheck).toBeUndefined();
    const [c110] = await applyIrissRadarEngine([{ ...base, title: "V40 D3", powerKw: "110", firstRegistration: "2014-01-01", engineLiters: 20 }], A, { budget: { left: 0 } });
    expect(c110?.engineCheck).toBe("check_110");
  });

  it("eCarsTrade kartīte 1969 cm3 pie 110 kW tiek izmesta, 1984 paliek", async () => {
    const et = { ...vehicle(CARS[3]!, false), platform: "ecarstrade", emissionStandard: "" };
    expect(await applyIrissRadarEngine([{ ...et, engineCc: 1969, engineCcSource: "card" as const }], A, { budget: { left: 0 } })).toEqual([]);
    expect(await applyIrissRadarEngine([{ ...et, engineCc: 1984, engineCcSource: "card" as const }], A, { budget: { left: 0 } })).toHaveLength(1);
  });
});

describe("auto lapas nolasīšana neskaidriem kandidātiem", () => {
  it("lasa tikai Auto1/Openlane neskaidros, ievēro limitu un ieraksta tilpumu", async () => {
    const lookup = vi.fn(async (v: { id: string }) => ({ engineCc: v.id === "KV43259" ? 1984 : 1969, emissionStandard: "" }));
    const cars = [CARS[3]!, CARS[0]!, CARS[3]!].map((r, i) => ({ ...vehicle(r, false), id: i === 2 ? "KV43259b" : r.stock, emissionStandard: "" }));
    const budget = { left: 1 };
    const out = await applyIrissRadarEngine(cars, A, { budget, lookup });
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(budget.left).toBe(0);
    const kv = out.find((v) => v.id === "KV43259");
    expect(kv?.engineCc).toBe(1984);
    expect(kv?.engineCheck).toBeUndefined();
    // MS58137 (virsraksts 2.0, 100 kW) netika lasīts; trešais 110 kW bez limita paliek ar atzīmi
    expect(out.find((v) => v.id === "KV43259b")?.engineCheck).toBe("check_110");
  });

  it("lapā atrasts 1969 vai Euro 6 - auto pazūd", async () => {
    const lookup = async () => ({ engineCc: 1969, emissionStandard: "EURO6" });
    const v = { ...vehicle(CARS[3]!, false), emissionStandard: "" };
    expect(await applyIrissRadarEngine([v], A, { budget: { left: 5 }, lookup })).toEqual([]);
  });

  it("relejs neatbild - auto paliek ar atzīmi", async () => {
    const lookup = async () => null;
    const v = { ...vehicle(CARS[3]!, false), emissionStandard: "" };
    const [got] = await applyIrissRadarEngine([v], A, { budget: { left: 5 }, lookup });
    expect(got?.engineCheck).toBe("check_110");
  });
});

describe("radara kritērijs un kartīte", () => {
  it("kW saraksts un tilpuma diapazons no kritērija; parasts radars paliek null", () => {
    const c = emptyIrissCriteria();
    const f = c.filters[0]!;
    f.kwFrom = irissCriteriaValue(100, "form", "100, 110, 120, 130");
    f.kwTo = irissCriteriaValue(130, "form");
    f.ccFrom = irissCriteriaValue(1982, "form");
    f.ccTo = irissCriteriaValue(1986, "form");
    const spec = irissRadarSpecFromCriteria(c);
    expect(spec?.ccFrom).toBe(1982);
    expect(spec?.kwRanges).toHaveLength(4);
    const plain = emptyIrissCriteria();
    plain.filters[0]!.kwFrom = irissCriteriaValue(100, "form");
    expect(irissRadarSpecFromCriteria(plain)).toBeNull();
  });

  it("kartīte rāda tilpumu, klasi vai sarkanu «nav zināms»", () => {
    expect(listingSpecCells({ engineCc: 1984 }).find((c) => c.label === "Tilpums")?.value).toBe("1984 cm³");
    expect(listingSpecCells({ engineLiters: 24 }).find((c) => c.label === "Tilpums")?.value).toBe("2,4 l");
    const red = listingSpecCells({ engineCheck: "check_110" });
    expect(red.find((c) => c.label === "Tilpums")).toMatchObject({ value: "nav zināms", tone: "warn" });
    expect(red.find((c) => c.label === "Jāpārbauda")).toMatchObject({ value: "110 kW", tone: "warn" });
    expect(listingSpecCells({}).some((c) => c.label === "Tilpums")).toBe(false);
  });
});

describe("nolasīto auto lapu atmiņa", () => {
  const now = Date.parse("2027-01-10T12:00:00Z");
  const read = (id: string, engineCc: number | null, at: string) => ({ id, engineCc, emissionStandard: "", at });

  it("jau lasītu lapu nelasa un limitu netērē", async () => {
    const lookup = vi.fn(async () => ({ engineCc: 1969, emissionStandard: "" }));
    const v = { ...vehicle(CARS[0]!, false), powerKw: "110", emissionStandard: "EURO5" };
    const ctx = { lookup, budget: { left: 5 }, alreadyRead: () => true };
    await applyIrissRadarEngine([v], A, ctx);
    expect(lookup).not.toHaveBeenCalled();
    expect(ctx.budget.left).toBe(5);
  });

  it("zināmu tilpumu atceras 30 dienas, tukšu nolasījumu pēc 3 dienām mēģina vēlreiz", () => {
    const merged = mergeIrissRadarReads(
      [read("vecs", 1984, "2026-12-01T12:00:00Z"), read("zinams", 1969, "2027-01-01T12:00:00Z"), read("tukss", null, "2027-01-05T12:00:00Z")],
      [read("jauns", null, "2027-01-10T11:00:00Z"), read("zinams", 1984, "2027-01-10T11:30:00Z")],
      now,
    );
    expect(merged.map((r) => [r.id, r.engineCc])).toEqual([["zinams", 1984], ["jauns", null]]);
  });
});
