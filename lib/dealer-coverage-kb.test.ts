/**
 * Dīlera datu zināšanu bāze (Nila uzdevums 02.12.2026): «labākais pārklājums no X gada», tipiskie ieraksti,
 * klienta teksti bez procentiem un avotu nosaukumiem, mazs paraugs -> mazāk konkrēti.
 */
import { describe, expect, it } from "vitest";

import {
  DEALER_KB,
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
    expect(dealerKbLevel({ n: 2, data: 2, workshop: 0, medRecords: 3, types: {} })).toBe("unknown");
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
    expect(h?.case).toBe("all");
    expect(h?.text).toBe("Šim ražotājam dīlera ieraksti parasti pieejami arī vecākiem auto (jau no 2004. gada modeļiem): apkopes, remonti un nobraukums.");
  });

  it("VW: gads no VIN 10. zīmes - jaunam «no 2018», vecam «vecākiem bieži nav»", () => {
    const fresh = dealerCoverageHint({ vin: "WVWZZZ00ZKW000001", now: NOW }, KB); // K = 2019
    expect(fresh).toMatchObject({ case: "from", level: "high", year: 2019 });
    expect(fresh?.text).toMatch(/no 2018\. gada: apkopes, remonti un nobraukums\.$/);
    const old = dealerCoverageHint({ vin: "WVWZZZ00ZCW000001", now: NOW }, KB); // C = 2012
    expect(old).toMatchObject({ case: "older", level: "low", year: 2012 });
    expect(old?.text).toMatch(/vecākiem auto - bieži tikai daži ieraksti vai to nav/);
  });

  it("CSDD gads uzvar VIN; marka no teksta", () => {
    expect(dealerCoverageHint({ make: "VW Golf", year: "2014-05-02", now: NOW }, KB)?.case).toBe("older");
    expect(dealerCoverageHint({ make: "Volkswagen", now: NOW }, KB)?.case).toBe("fromUnknownYear");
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
  it("BMW un Mercedes - arī vecākiem auto; Audi/VW - no 2017; Kia - tikai garantija", () => {
    expect(dealerCoverageHint({ make: "BMW" })?.case).toBe("all");
    expect(dealerCoverageHint({ make: "Mercedes-Benz" })?.case).toBe("all");
    expect(DEALER_KB.makes.Audi.bestFromYear).toBe(2017);
    expect(DEALER_KB.makes.Volkswagen.bestFromYear).toBe(2017);
    expect(DEALER_KB.makes.Kia.level).toBe("workshop");
  });

  it("MINI skaitās kopā ar BMW", () => {
    expect(dealerCoverageHint({ vin: "WMW00000000000001" })?.make).toBe("BMW");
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
    expect(JSON.stringify(obs)).not.toContain(VIN);
  });

  it("OneAuto «datu nav» -> none; bez dīlera datiem -> nekas", () => {
    const nd = { ...draft, workspace: { sourceBlocks: { auto_records: { oneautoIngest: { lastFetchedVin: VIN, results: { oe_service_history: { ok: false, error: "no_data" } } } } } } };
    expect(dealerKbObservationsFromDraft(nd, NOW)[0]).toMatchObject({ res: "none", n: 0 });
    expect(dealerKbObservationsFromDraft({ orderEdits: { vin: VIN } }, NOW)).toEqual([]);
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
