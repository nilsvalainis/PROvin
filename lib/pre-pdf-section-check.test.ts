/** R8: 1. lapas kartītes pret tekstiem. Visi dati izdomāti. Katram noteikumam: īsta pretruna -> brīdina, likumīga atšķirība -> klusē. */
import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults, toPdfLtabManualBlock, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { checkCommentContradictions } from "@/lib/comment-contradiction-check";
import type { PdfSummaryInput } from "@/lib/pdf-report-summary";
import { checkPrePdfContradictions, type PrePdfContradictionInput } from "@/lib/pre-pdf-contradiction-check";
import { sectionSentences } from "@/lib/pre-pdf-section-check";
import { checkSourceConsistency } from "@/lib/source-consistency";

type Any = Record<string, unknown>;
const raw = (over: Any = {}) => {
  const b = mergeSourceBlocksWithDefaults({} as never) as unknown as Record<string, Any>;
  b.csdd = {
    ...b.csdd,
    registrationNumber: "AA1111",
    firstRegistration: "10.03.2015",
    firstRegistrationLatvia: "05.06.2020",
    previousRegistrationCountry: "Vācija",
    ownerCountLatvia: "2",
    mileageHistory: [
      { date: "01.06.2020", odometer: "120000", country: "Latvija" },
      { date: "02.06.2022", odometer: "150000", country: "Latvija" },
      { date: "03.06.2024", odometer: "180500", country: "Latvija" },
    ],
  };
  for (const [k, v] of Object.entries(over)) b[k] = { ...b[k], ...(v as Any) };
  return b as never as ReturnType<typeof mergeSourceBlocksWithDefaults>;
};
const summaryOf = (b: ReturnType<typeof raw>): PdfSummaryInput => ({
  csddForm: b.csdd,
  autoRecordsBlock: b.auto_records,
  oneautoBlock: b.oneauto,
  ccVinBlock: b.cc_vin,
  asvBlock: b.asv,
  manualVendorBlocks: toPdfManualVendorBlocks(b),
  manualLtabBlock: toPdfLtabManualBlock(b.ltab, { csdd: b.csdd }),
  citiAvoti: b.citi_avoti,
  tirgusForm: b.tirgus,
});
function check(text: string, o: { field?: string; blocks?: Any; extra?: Partial<PrePdfContradictionInput> } = {}) {
  const flags = checkPrePdfContradictions({
    summaryInput: summaryOf(raw(o.blocks)),
    clientTextFields: [{ field: o.field ?? "summary", label: "Kopsavilkums", text }],
    ...o.extra,
  }).filter((f) => f.id.startsWith("sec_"));
  for (const f of flags) expect(f.level).toBe("E");
  return flags;
}
const ids = (text: string, o?: Parameters<typeof check>[1]) => check(text, o).map((f) => f.id);
const silent = (texts: string[], o?: Parameters<typeof check>[1]) => {
  for (const t of texts) expect([t, check(t, o).map((f) => f.message)]).toEqual([t, []]);
};
const works = (n: number) => ({
  auto_records: {
    serviceWorks: Array.from({ length: n }, (_, i) => ({ date: `10.0${i + 1}.2018`, odometer: String(50000 + i * 1000), location: "", works: "Dzinēja eļļas maiņa" })),
    serviceHistory: Array.from({ length: n }, (_, i) => ({ date: `10.0${i + 1}.2018`, odometer: String(50000 + i * 1000), country: "Vācija" })),
  },
});
const incident = (csngDate: string) => ({ csngDate, incidentNo: "", lossAmount: "1500 €" });

describe("teikumi", () => {
  it("gadskaitlis un diena teikumu nepārdala", () => {
    expect(sectionSentences("Reģistrēta 2020. gada 14. jūlijā. Latvijā 2 īpašnieki.")).toHaveLength(2);
  });
});

describe("1. īpašnieku skaits", () => {
  it("cits skaits tekstā -> brīdina ar abām vērtībām un vietu", () => {
    const [f] = check("Kopumā fiksēti 5 reģistrēti īpašnieki.");
    expect(f!.id).toBe("sec_owner_count");
    expect(f!.message).toContain("Latvijā 2");
    expect(f!.message).toContain("tekstā 5");
    expect(f!.message).toContain("„Kopsavilkums”");
    expect(ids("Automašīnai bijuši pieci īpašnieki.")).toEqual(["sec_owner_count"]);
    expect(ids("Latvijā bijis viens reģistrēts īpašnieks.")).toEqual(["sec_owner_count"]);
    expect(ids("Tai bijuši vismaz četri īpašnieki.")).toEqual(["sec_owner_count"]);
  });
  it("likumīga atšķirība -> klusē", () => {
    silent([
      "Latvijā bijuši divi īpašnieki.",
      "Automašīnai bijuši vismaz viens reģistrēts īpašnieks.",
      "Tai bijuši ap pieci īpašnieki.",
      "Nav pieci īpašnieki, bet divi.",
      "Sludinājumā norādīts viens īpašnieks.",
      "Pārdevējs apgalvo, ka auto bijis viens īpašnieks.",
      "Iepriekšējā atskaitē bija norādīti pieci īpašnieki.",
      "Kopš 2022. gada viens īpašnieks.",
      "Vācijā bijis viens reģistrēts īpašnieks.",
      "Viens no īpašniekiem bija uzņēmums.",
      "Ja bijuši pieci īpašnieki, dokumentos tas būs redzams.",
      "Fiksētas trīs īpašnieku maiņas.",
    ]);
  });
  it("valsts skaits un kopskaits nav pretruna; cits valsts skaits - ir", () => {
    const dk = { blocks: { tjekbil: { ownersSummary: "Īpašnieku skaits: 2" } } };
    silent(["Dānijā bijuši divi īpašnieki, Latvijā divi īpašnieki.", "Kopā četri īpašnieki.", "Dānijā divi reģistrēti īpašnieki."], dk);
    expect(ids("Kopā seši īpašnieki Dānijā un Latvijā.", dk)).toEqual(["sec_owner_count"]);
  });
  it("kartītē skaita nav, tekstā ir", () => {
    const none = { blocks: { csdd: { registrationNumber: "", ownerCountLatvia: "", firstRegistrationLatvia: "", mileageHistory: [] } } };
    expect(ids("Kopumā fiksēti trīs īpašnieki.", none)).toEqual(["sec_owner_count"]);
    silent(["Īpašnieku skaits nav zināms.", "Sludinājumā norādīti 2 īpašnieki."], none);
  });
  it("kartītes skaits no maiņu ierakstiem: arī vienkāršs «5 īpašnieki» tiek pamanīts, un faktu lapa kartītes skaitu zina", () => {
    const changes = ["12.09.2011", "08.10.2012", "31.07.2013", "16.01.2019"].map((date) => ({ date, country: "Francija", description: "Īpašnieka maiņa", includeInPdf: true }));
    const blocks = {
      csdd: { registrationNumber: "", ownerCountLatvia: "", firstRegistrationLatvia: "", mileageHistory: [] },
      citi_avoti: { sections: [{ label: "", serviceHistory: [], incidents: [], comments: "", vehicleHistoryTimeline: changes }] },
    };
    const [f] = check("Automašīna lietota Francijā, kur reģistrēti 5 īpašnieki.", { blocks });
    expect(f!.message).toMatch(/ārvalstīs 4.*tekstā 5/);
    silent(["Francijā reģistrēti 4 īpašnieki.", "Pirmie divi īpašnieki auto lietoja īsu laiku."], { blocks });
    expect(buildCanonicalFacts({ sourceBlocks: raw(blocks), notes: "" }).sheet).toContain("Īpašnieki 1. lapas kartītē: ārvalstīs 4");
  });
  it("faktu lapas pārbaude: valsts daļa nav kļūda, nepareizs kopskaits ir", () => {
    const facts = buildCanonicalFacts({ sourceBlocks: raw({ csdd: { ownerCountLatvia: "1" }, tjekbil: { ownersSummary: "Īpašnieku skaits: 2" } }), notes: "" });
    expect(facts.owners.totalCount).toBe(3);
    const kinds = (text: string) => checkCommentContradictions({ text, field: "summary", facts }).map((f) => f.kind);
    expect(kinds("Dānijā bija 2 īpašnieki.")).not.toContain("owner_count");
    expect(kinds("Automašīnai bija 2 īpašnieki.")).toContain("owner_count");
  });
});

describe("2. pēdējais odometrs un pirmā reģistrācija", () => {
  it("cits pēdējais rādījums vai datums -> brīdina", () => {
    const [f] = check("Pēdējais fiksētais nobraukums ir 150 000 km.");
    expect(f!.id).toBe("sec_last_odometer");
    expect(f!.message).toMatch(/180 500 km \(03\.06\.2024\).*150 000 km/);
    expect(ids("Jaunākais odometra rādījums ir 180 500 km (01.2023).")).toEqual(["sec_last_odometer_date"]);
  });
  it("likumīga atšķirība -> klusē", () => {
    silent([
      "Pēdējais fiksētais nobraukums ir 180 500 km (06.2024).",
      "Pēdējais fiksētais nobraukums ir 181 000 km.",
      "Pēdējais nobraukums ir aptuveni 178 000 km.",
      "Pēdējais dīlera ieraksts ar nobraukumu 150 000 km.",
      "Pēdējais rādījums Vācijā ir 118 000 km.",
      "Pēdējais šajā avotā fiksētais nobraukuma rādījums ir 90 000 km.",
      "Sludinājumā pēdējais nobraukums ir 150 000 km.",
      "Pēdējā eļļas maiņa ar nobraukumu 150 000 km.",
    ]);
  });
  it("jauns auto ar 15 km: 1. lapā 15 km - klusē; 1. lapā nav datu, tekstā ir - brīdina", () => {
    const t = "Pēdējais fiksētais nobraukums 15 km (06.2026).";
    silent([t], { blocks: { csdd: { mileageHistory: [{ date: "18.06.2026", odometer: "15", country: "Latvija" }] } } });
    expect(ids(t, { blocks: { csdd: { mileageHistory: [] } } })).toEqual(["sec_odometer_none"]);
  });
  it("pirmās reģistrācijas datums un reģistrācija Latvijā", () => {
    const [f] = check("Pirmā reģistrācija Vācijā veikta 2017. gada maijā.");
    expect(f!.id).toBe("sec_first_registration");
    expect(f!.message).toMatch(/2015.*2017/);
    expect(ids("Automašīna Latvijā reģistrēta 2018. gada jūnijā.")).toEqual(["sec_lv_registration"]);
    silent([
      "Pirmā reģistrācija Vācijā veikta 2015. gada martā.",
      "Pirmā reģistrācija 2015. gadā.",
      "Kopš pirmās reģistrācijas 2015. gadā lietota Vācijā.",
      "Pirmā reģistrācija Latvijā 05.06.2020.",
      "Automašīna Latvijā reģistrēta 2020. gada jūnijā.",
      "Starp pirmo reģistrāciju un 2019. gadu ierakstu nav.",
      "Pirms pirmās reģistrācijas 2015. gadā auto ražots 2014. gadā.",
      "Sludinājumā pirmā reģistrācija 2017. gadā.",
    ]);
  });
});

describe("3. negadījumu un bojājumu ieraksti", () => {
  const two = { blocks: { autodna: { incidents: [incident("01.02.2016"), incident("10.09.2018")] } } };
  it("kartītē «Nav ierakstu», tekstā ieraksts -> brīdina", () => {
    expect(ids("Vācijā 2018. gadā fiksēts viens negadījums.")).toEqual(["sec_incidents_none"]);
    expect(ids("Reģistrēti 2 bojājumu ieraksti, summas nav norādītas.")).toEqual(["sec_incidents_none"]);
    expect(ids("Avotā reģistrēts negadījums ar priekšpuses bojājumiem.")).toEqual(["sec_incidents_none"]);
  });
  it("noliegumi, nulle un vispārīgi teikumi -> klusē", () => {
    silent([
      "Negadījumi nav fiksēti.",
      "Nav reģistrēts neviens negadījums vai bojājumu ieraksts.",
      "Datubāzē fiksēti 0 ceļu satiksmes negadījumi.",
      "Ja reģistrēts negadījums, tas būtu redzams.",
      "Sludinājumā norādīts viens negadījums.",
      "Pārbaudīta negadījumu vēsture.",
    ]);
  });
  it("mazāks skaits par visu auto -> brīdina; viena gada, valsts vai avota skaits - klusē", () => {
    expect(ids("Kopumā fiksēts viens bojājumu ieraksts.", two)).toEqual(["sec_incident_count"]);
    silent(["Kopumā fiksēti divi bojājumu ieraksti.", "2016. gadā fiksēts viens bojājumu ieraksts.", "Vācijā fiksēts viens bojājumu ieraksts.", "Viens bojājumu ieraksts ir neliels."], two);
    silent(["Avotā fiksēts viens bojājumu ieraksts."], { ...two, field: "carvertical" });
  });
});

describe("4. ievešanas valsts", () => {
  it("cita valsts nekā CSDD -> brīdina; tā pati, ķēde un minējums - klusē", () => {
    expect(ids("Automašīna ievesta no Francijas.")).toEqual(["sec_import_country"]);
    silent([
      "Automašīna ievesta no Vācijas.",
      "Auto varētu būt ievests no Lietuvas.",
      "Automašīna importēta no Francijas uz Vāciju.",
      "Automašīna nav ievesta no Francijas.",
    ]);
  });
});

describe("5. servisa ieraksti un eļļas maiņas", () => {
  it("tekstā vairāk nekā kartītē -> brīdina; mazāk (vizītes pret ierakstiem) - klusē", () => {
    expect(ids("Dīlera servisa vēsturē fiksētas 9 vizītes.", { blocks: works(5) })).toEqual(["sec_service_count"]);
    silent(["Dīlera vēsturē fiksētas četras servisa vizītes un 1 informatīvs ieraksts.", "Dīlera vēsturē fiksētas 5 vizītes.", "Dīlera vēsturē ap 9 vizītes."], { blocks: works(5) });
  });
  it("eļļas maiņu skaits vārdiem; daļa un kārbas eļļa - klusē", () => {
    const oil = (text: string) =>
      checkSourceConsistency({ sourceBlocks: raw(works(5)), texts: [{ label: "Kopsavilkums", text }] }).filter((i) => i.id === "ai_oil_count").length;
    expect(oil("Fiksētas trīs motoreļļas maiņas.")).toBe(1);
    expect(oil("Fiksētas 7 dzinēja eļļas maiņas.")).toBe(1);
    for (const t of ["Fiksētas piecas motoreļļas maiņas.", "Fiksētas vismaz trīs dzinēja eļļas maiņas.", "Pēdējās divas eļļas maiņas veiktas laikus.", "Pārnesumkārbai fiksētas divas eļļas maiņas.", "Kopš 2018. gada jūnija divas dzinēja eļļas maiņas."])
      expect([t, oil(t)]).toEqual([t, 0]);
  });
  it("faktu lapā ir kartītes servisa ierakstu skaits", () => {
    expect(buildCanonicalFacts({ sourceBlocks: raw(works(5)), notes: "" }).sheet).toContain("Dīlera servisa ieraksti 1. lapas kartītē: 5");
  });
});

describe("6. viens datums, divi nobraukumi", () => {
  it("starpība virs 1 000 km -> brīdina", () => {
    const [f] = check("Apskate 02.06.2022 (147 500 km) izieta.");
    expect(f!.id).toBe("sec_event_km");
    expect(f!.message).toMatch(/150 000 km.*147 500 km/);
    expect(ids("Apskatē 2022. gada 2. jūnijā ar nobraukumu 155 000 km defektu nebija.")).toEqual(["sec_event_km"]);
    expect(ids("Fiksēti 210 000 km 2022. gada jūnijā.")).toEqual(["sec_event_km"]);
  });
  it("sīka starpība, mēneša precizitāte, intervāli un starpības -> klusē", () => {
    silent([
      "Apskate 02.06.2022 (149 300 km) izieta.",
      "Fiksēti 151 500 km 2022. gada jūnijā.",
      "No 06.2020 līdz 06.2022 (30 000 km) ierakstu nav.",
      "Lielākais intervāls 02.06.2022 (30 100 km).",
      "Fiksēti ap 140 000 km 2022. gada jūnijā.",
      "Remonts 15.09.2021 (140 000 km).",
      "Sludinājumā 02.06.2022 (130 000 km).",
    ]);
  });
});

describe("kopīgi", () => {
  it("dīlera / ASV PDF kartīšu nav - nepārbauda; viens fakts vairākos laukos - viena rinda", () => {
    silent(["Kopumā fiksēti 5 reģistrēti īpašnieki."], { extra: { sections: false } });
    const text = "Kopumā fiksēti 5 reģistrēti īpašnieki.";
    const flags = check("", { extra: { clientTextFields: [{ field: "summary", label: "Kopsavilkums", text }, { field: "autodna", label: "AutoDNA", text }] } });
    expect(flags).toHaveLength(1);
    expect(flags[0]!.message).toContain("„Kopsavilkums”, „AutoDNA”");
  });
});
