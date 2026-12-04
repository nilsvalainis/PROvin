/**
 * Dīlera datu zināšanu bāze (Nila uzdevums 02.12.2026): «labākais pārklājums no X gada», tipiskie ieraksti,
 * klienta teksti bez procentiem un avotu nosaukumiem, mazs paraugs -> mazāk konkrēti.
 */
import { describe, expect, it } from "vitest";

import {
  DEALER_KB,
  dealerKbOlderVariant,
  buildDealerCoverageKb,
  buildDealerKbMake,
  dealerCoverageAdminSummary,
  dealerCoverageHint,
  dealerKbLevel,
  dealerKbResultOf,
  dealerKbTypesOfText,
  mergeDealerKbObservationLists,
  type DealerKbObservation,
  type DealerKbResult,
} from "@/lib/dealer-coverage-kb";
import { dealerKbObservationsFromDraft, dealerKbVinKey } from "@/lib/dealer-coverage-kb-observe";
import { dealerKbRecentDrops, dealerKbSummaryMarkdown } from "@/lib/dealer-coverage-kb-summary";

const NOW = new Date("2026-12-03T00:00:00Z");
let seq = 0;
function ob(make: string, year: number | null, res: DealerKbResult, extra: Partial<DealerKbObservation> = {}): DealerKbObservation {
  seq += 1;
  return {
    k: `k${seq}`,
    make,
    year,
    res,
    n: res === "none" ? 0 : 6,
    first: res === "none" || year == null ? null : year,
    types: res === "none" ? [] : res === "workshop" ? ["recall", "warranty"] : ["maintenance", "repair", "mileage"],
    d: "2026-10",
    ...extra,
  };
}
const many = (n: number, f: () => DealerKbObservation) => Array.from({ length: n }, f);

/** VW tips: 2010-2016 gandrīz nav, 2017+ vienmēr ir. */
const VW_LIKE = [
  ...many(4, () => ob("Volkswagen", 2012, "none")),
  ...many(3, () => ob("Volkswagen", 2014, "none")),
  ob("Volkswagen", 2015, "full"),
  ...many(3, () => ob("Volkswagen", 2016, "none")),
  ...many(6, () => ob("Volkswagen", 2018, "full")),
  ...many(6, () => ob("Volkswagen", 2021, "full")),
];
/** BMW tips: visi gadi, arī 10+ g. veci. */
const BMW_LIKE = [
  ...many(5, () => ob("BMW", 2004, "full")),
  ...many(5, () => ob("BMW", 2011, "full")),
  ob("BMW", 2012, "none"),
  ...many(5, () => ob("BMW", 2020, "full")),
];
const KIA_LIKE = [...many(4, () => ob("Kia", 2019, "workshop")), ob("Kia", 2020, "full"), ob("Kia", 2021, "none")];
const KB = buildDealerCoverageKb([...VW_LIKE, ...BMW_LIKE, ...KIA_LIKE, ob("Honda", 2015, "none"), ob("Isuzu", 2018, "none")], { now: NOW });

const FORBIDDEN = /%|OneAuto|CheckThisReg|auto-records|Outvin|CARFAX|AutoDNA|carVertical|—|–/i;

describe("buildDealerKbMake", () => {
  it("VW: «labākais no 2017» - pirmie gadi pēc Y arī jābūt labiem (2015 viens trāpījums neievelk 2014-2016)", () => {
    const m = buildDealerKbMake(VW_LIKE, NOW);
    expect(m.bestFromYear).toBe(2018);
    expect(m.allYears).toBe(false);
    expect(m.fromSet).toMatchObject({ n: 12, data: 12 });
    expect(m.olderSet).toMatchObject({ n: 11, data: 1 });
  });

  it("BMW: augsts arī 10+ gadus veciem auto -> allYears", () => {
    const m = buildDealerKbMake(BMW_LIKE, NOW);
    expect(m.allYears).toBe(true);
    expect(m.oldestModelYearWithData).toBe(2004);
    expect(m.fromNew).toEqual([15, 15]);
  });

  it("tikai garantija/kampaņas -> workshop līmenis; <3 VIN -> unknown", () => {
    expect(buildDealerKbMake(KIA_LIKE, NOW).level).toBe("workshop");
    expect(dealerKbLevel({ n: 2, data: 2, workshop: 0, svc: 2, medRecords: 3, types: {} })).toBe("unknown");
  });

  it("pēdējo 90 dienu kritums tiek pamanīts (avots apstājies)", () => {
    const obs = [
      ...many(6, () => ob("Volvo", 2018, "full", { d: "2026-05" })),
      ...many(4, () => ob("Volvo", 2018, "none", { d: "2026-11" })),
    ];
    const kb = buildDealerCoverageKb(obs, { now: NOW });
    expect(kb.makes.Volvo.recent).toEqual([0, 4]);
    expect(dealerKbRecentDrops(kb).join(" ")).toMatch(/Volvo/);
  });
});

describe("dealerCoverageHint", () => {
  it("BMW pēc VIN: arī vecākiem auto, tipiskie ieraksti", () => {
    const h = dealerCoverageHint({ vin: "WBA00000000000001", now: NOW }, KB);
    expect(h?.case).toBe("svcAll");
    expect(h?.text).toBe("Apkopju ieraksti parasti pieejami arī vecākiem auto (no 2004. gada modeļiem).");
  });

  it("VW: gads no VIN 10. zīmes - jaunam «no 2016», vecam «vecākiem bieži nav»", () => {
    const fresh = dealerCoverageHint({ vin: "WVWZZZ00ZKW000001", now: NOW }, KB); // K = 2019
    expect(fresh).toMatchObject({ case: "svcFrom", level: "high", year: 2019 });
    expect(fresh?.text).toBe("Apkopju ieraksti parasti pieejami auto no 2016. gada modeļiem.");
    const old = dealerCoverageHint({ vin: "WVWZZZ00ZCW000001", now: NOW }, KB); // C = 2012
    expect(old).toMatchObject({ case: "svcOlder", level: "low", year: 2012 });
    expect(old?.text).toBe("Apkopju ieraksti parasti pieejami auto no 2016. gada modeļiem; vecākiem auto ieraksti bieži netiek atrasti.");
  });

  it("CSDD gads uzvar VIN; marka no teksta", () => {
    expect(dealerCoverageHint({ make: "VW Golf", year: "2014-05-02", now: NOW }, KB)?.case).toBe("svcOlder");
    expect(dealerCoverageHint({ make: "Volkswagen", now: NOW }, KB)?.case).toBe("svcOlder");
  });

  it("Kia - tikai garantija/atsaukumi; Honda (1 VIN, piegādātājs sola) - maz pieredzes; Isuzu - vispārīgi", () => {
    expect(dealerCoverageHint({ vin: "U5Y00000000000001", now: NOW }, KB)?.case).toBe("workshop");
    expect(dealerCoverageHint({ make: "Honda", now: NOW }, KB)?.case).toBe("fewFull");
    expect(dealerCoverageHint({ make: "Isuzu", now: NOW }, KB)?.case).toBe("few");
  });

  it("Volvo (pašlaik bloķēts) - klientam nekas, adminam statistika", () => {
    expect(dealerCoverageHint({ vin: "YV1LCA4BCG1000001", now: NOW })).toBeNull();
    expect(dealerCoverageHint({ vin: "YV1LCA4BCG1000001", includeUnavailable: true, now: NOW })?.make).toBe("Volvo");
  });

  it("nezināma marka -> null", () => {
    expect(dealerCoverageHint({ vin: "ZZZ00000000000001", now: NOW }, KB)).toBeNull();
  });

  it("visās valodās un visām markām: bez procentiem, avotu nosaukumiem un garajām defisēm", () => {
    for (const kb of [KB, DEALER_KB]) {
      for (const make of Object.keys(kb.makes)) {
        for (const locale of ["lv", "en", "de", "ru"]) {
          for (const year of [null, 2005, 2014, 2022]) {
            const h = dealerCoverageHint({ make, year, locale, includeUnavailable: true, now: NOW }, kb);
            expect(h?.text ?? "").not.toMatch(FORBIDDEN);
          }
        }
      }
    }
  });

  it("adminam drīkst procentus un avotus", () => {
    const h = dealerCoverageHint({ make: "Volkswagen", now: NOW }, KB);
    expect(dealerCoverageAdminSummary(h!)).toMatch(/Volkswagen: 23 VIN, ar datiem 13 \(57%\).*labākais no 2018: 12\/12 \(100%\)/);
  });
});

describe("repo bāze (data/dealer-coverage-kb.json, izpēte 03.12)", () => {
  it("BMW un Mercedes - apkopes arī vecākiem auto; Audi no 2016, VW no 2017; Kia - tikai garantija", () => {
    expect(dealerCoverageHint({ make: "BMW" })?.case).toBe("svcAll");
    expect(dealerCoverageHint({ make: "Mercedes-Benz" })?.case).toBe("svcAll");
    expect(DEALER_KB.makes.Audi.svcFromYear).toBe(2016);
    expect(DEALER_KB.makes.Volkswagen.svcFromYear).toBe(2017);
    // vecākiem Audi ieraksti bieži netiek atrasti (nevis «tikai nobraukums»)
    expect(dealerCoverageHint({ make: "Audi", year: 2011, locale: "lv" })?.text).toMatch(/vecākiem auto .*ieraksti bieži netiek atrasti\.$/);
    expect(DEALER_KB.makes.Kia.level).toBe("workshop");
  });

  it("MINI skaitās kopā ar BMW", () => {
    expect(dealerCoverageHint({ vin: "WMW00000000000001" })?.make).toBe("BMW");
  });
});

describe("apkopju statistika (Nils 03.12: «no X. gada» = vecākais gads ar APKOPJU ierakstiem)", () => {
  const AUDI_LIKE = [
    // vecie: bieži nekā, 2015 viens izņēmums; 2016+ apkopes parasti
    ...many(6, () => ob("Audi", 2011, "none")),
    ob("Audi", 2012, "partial", { types: ["mileage"] }),
    ...many(4, () => ob("Audi", 2013, "none")),
    ob("Audi", 2015, "full"),
    ...many(4, () => ob("Audi", 2015, "none")),
    ...many(3, () => ob("Audi", 2016, "full")),
    ...many(2, () => ob("Audi", 2016, "none")),
    ...many(8, () => ob("Audi", 2018, "full")),
  ];

  it("slieksnis 60% + sākuma logs: viens vecs izņēmums (2015) neizvelk gadu atpakaļ", () => {
    const m = buildDealerKbMake(AUDI_LIKE, NOW);
    expect(m.svcFromYear).toBe(2016);
    expect(m.svcAllYears).toBe(false);
    expect(m.svcOlderSet).toMatchObject({ n: 16, svc: 1, data: 2 });
    expect(dealerKbOlderVariant(m.svcOlderSet)).toBe("none");
  });

  it("tikai nobraukums: variants «mil»; apkopes retāk: «rare»; maz: «few»", () => {
    expect(dealerKbOlderVariant({ n: 10, data: 8, workshop: 0, svc: 2, medRecords: 3, types: {} })).toBe("mil");
    expect(dealerKbOlderVariant({ n: 10, data: 8, workshop: 0, svc: 5, medRecords: 3, types: {} })).toBe("rare");
    expect(dealerKbOlderVariant({ n: 2, data: 0, workshop: 0, svc: 0, medRecords: null, types: {} })).toBe("few");
  });

  it("vecākiem auto ar tikai nobraukumu: «bieži ir tikai nobraukuma ieraksti» + vecākais gads, kur dati atrasti", () => {
    const obs = [
      ...many(4, () => ob("Audi", 2010, "partial", { types: ["mileage"] })),
      ...many(4, () => ob("Audi", 2011, "partial", { types: ["mileage"] })),
      ...many(6, () => ob("Audi", 2017, "full")),
      ...many(6, () => ob("Audi", 2019, "full")),
    ];
    const kb = buildDealerCoverageKb(obs, { now: NOW });
    const h = dealerCoverageHint({ make: "Audi", year: 2011, now: NOW }, kb);
    expect(h?.text).toBe("Apkopju ieraksti parasti pieejami auto no 2017. gada modeļiem; vecākiem auto (dati atrasti jau no 2010. gada) bieži ir tikai nobraukuma ieraksti.");
    expect(dealerCoverageHint({ make: "Audi", year: 2011, locale: "en", now: NOW }, kb)?.text).toBe(
      "Service records are usually available for cars from model year 2017; for older cars (records found as early as 2010) there are often only mileage records.",
    );
    expect(dealerCoverageHint({ make: "Audi", year: 2011, locale: "de", now: NOW }, kb)?.text).toMatch(/^Wartungseinträge sind meist ab Baujahr 2017 verfügbar; bei älteren Autos/);
    expect(dealerCoverageHint({ make: "Audi", year: 2011, locale: "ru", now: NOW }, kb)?.text).toMatch(/^Записи об обслуживании обычно есть для авто с 2017 года; у более старых авто/);
  });

  it("admin rinda rāda apkopju statistiku", () => {
    const h = dealerCoverageHint({ make: "Audi", now: NOW }, buildDealerCoverageKb(AUDI_LIKE, { now: NOW }));
    const sum = dealerCoverageAdminSummary(h!);
    expect(sum).toMatch(/apkopes 12\/29 \(41%\), apkopju ieraksti parasti no 2016; vecākiem: apkopes 1\/16/);
    expect(sum).toMatch(/apkopes pa gadu grupām: .*2009-2012 0\/7/);
  });

  it("maz VIN (<8) - bez konkrēta gada; mazs gadu paraugs (<15) - tikai vispārīgi", () => {
    const few = buildDealerCoverageKb([...many(5, () => ob("Honda", 2019, "full"))], { now: NOW });
    expect(dealerCoverageHint({ make: "Honda", now: NOW }, few)?.case).toBe("fewFull");
    const mid = buildDealerCoverageKb([...many(5, () => ob("Opel", 2012, "none")), ...many(6, () => ob("Opel", 2019, "full"))], { now: NOW });
    expect(mid.makes.Opel.svcFromYear).toBeNull();
    expect(dealerCoverageHint({ make: "Opel", now: NOW }, mid)?.case).toBe("svcMedium");
  });
});

describe("ieraksti -> iznākums", () => {
  it("tipi no teksta (EN/DE/LV)", () => {
    expect(dealerKbTypesOfText("Oil service, brake fluid")).toContain("maintenance");
    expect(dealerKbTypesOfText("Type: Campaign/Recall.")).toContain("recall");
    expect(dealerKbTypesOfText("Garantijas remonts - nomainīts sūknis")).toEqual(expect.arrayContaining(["warranty", "repair"]));
    expect(dealerKbTypesOfText("Delivery inspection")).toContain("delivery");
  });

  it("apkope -> full; vizīte bez darbiem -> partial; tikai kampaņas -> workshop; nekas -> none", () => {
    expect(dealerKbResultOf([{ date: "2020-01-01", types: ["maintenance"], hasActions: true }])).toBe("full");
    expect(dealerKbResultOf([{ date: "2020-01-01", types: ["mileage"], hasActions: false }])).toBe("partial");
    expect(dealerKbResultOf([{ date: "2020-01-01", types: ["recall"], hasActions: true }])).toBe("workshop");
    expect(dealerKbResultOf([])).toBe("none");
  });
});

describe("pasūtījuma melnraksts -> novērojums", () => {
  const VIN = "WAUZZZ00ZKA000001";
  const draft = {
    updatedAt: "2026-11-20T10:00:00Z",
    orderEdits: { vin: VIN },
    workspace: {
      sourceBlocks: {
        csdd: { makeModel: "AUDI A6", firstRegistration: "2019-03-01" },
        auto_records: {
          oneautoIngest: {
            lastFetchedVin: VIN,
            fetchedAt: "2026-11-20",
            results: {
              oe_service_history: {
                ok: true,
                payload: {
                  result: {
                    service_events: [
                      { date_of_service_event: "2019-03-01", service_type: "delivery", service_actions: ["Delivery inspection"] },
                      { date_of_service_event: "2021-04-02", service_type: "service", service_actions: ["Oil change"] },
                    ],
                  },
                },
              },
            },
          },
          serviceWorks: [{ date: "02.04.2021", works: "Eļļas maiņa" }],
        },
      },
    },
  };

  it("viens anonīms novērojums (bez VIN): marka, gads, vecākais ieraksts, tipi", () => {
    const obs = dealerKbObservationsFromDraft(draft, NOW);
    expect(obs).toHaveLength(1);
    expect(obs[0]).toMatchObject({ k: dealerKbVinKey(VIN), make: "Audi", year: 2019, res: "full", first: 2019, d: "2026-11" });
    expect(obs[0].types).toEqual(expect.arrayContaining(["delivery", "maintenance"]));
    expect(obs[0].svc).toBe(true);
    expect(JSON.stringify(obs)).not.toContain(VIN);
  });

  it("OneAuto «datu nav» -> none; bez dīlera datiem -> nekas", () => {
    const nd = { ...draft, workspace: { sourceBlocks: { auto_records: { oneautoIngest: { lastFetchedVin: VIN, results: { oe_service_history: { ok: false, error: "no_data" } } } } } } };
    expect(dealerKbObservationsFromDraft(nd, NOW)[0]).toMatchObject({ res: "none", n: 0 });
    expect(dealerKbObservationsFromDraft({ orderEdits: { vin: VIN } }, NOW)).toEqual([]);
  });

  it("PDI, informatīvi ieraksti un tikai nobraukums NAV apkope; «Serviss» bez saraksta ir apkope", () => {
    const mk = (works: string) => ({
      ...draft,
      workspace: { sourceBlocks: { csdd: draft.workspace.sourceBlocks.csdd, auto_records: { serviceWorks: [{ date: "02.04.2021", works }] } } },
    });
    expect(dealerKbObservationsFromDraft(mk("Delivery inspection"), NOW)[0].svc).toBe(false);
    expect(dealerKbObservationsFromDraft(mk("Workshop remark"), NOW)[0].svc).toBe(false);
    expect(dealerKbObservationsFromDraft(mk(""), NOW)[0].svc).toBe(false);
    expect(dealerKbObservationsFromDraft(mk("Eļļas maiņa"), NOW)[0].svc).toBe(true);
    expect(dealerKbObservationsFromDraft(mk("Service"), NOW)[0].svc).toBe(true);
  });

  it("sapludināšana paņem labāko iznākumu un vecāko ierakstu", () => {
    const a = ob("Audi", 2019, "none", { k: "x" });
    const b = ob("Audi", 2019, "full", { k: "x", first: 2020 });
    const c = ob("Audi", 2019, "partial", { k: "x", first: 2019, n: 9 });
    const m = mergeDealerKbObservationLists([a], [b], [c]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ res: "full", first: 2019, n: 9 });
  });
});

describe("kopsavilkums", () => {
  it("tabula pa markām + izmaiņas pret iepriekšējo bāzi", () => {
    const prev = buildDealerCoverageKb(VW_LIKE.slice(0, 11), { now: NOW });
    const md = dealerKbSummaryMarkdown(KB, prev);
    expect(md).toMatch(/\| Volkswagen \| 23 \| 13 \(57%\)/);
    expect(md).toMatch(/Volkswagen: labākais pārklājums nav -> no 2018/);
    expect(md).toMatch(/## Klienta teksts/);
  });
});
