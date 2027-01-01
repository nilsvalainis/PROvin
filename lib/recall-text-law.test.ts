import { describe, expect, it } from "vitest";

import { findRecallSentences, stripRecallText } from "@/lib/recall-text-law";

const syn = (t: string, keep = "") => stripRecallText(t, "synthesis", keep);
const src = (t: string, keep = "") => stripRecallText(t, "third_party", keep);

describe("ražotāja atsaukumi tekstos (Nils 01.01.2027)", () => {
  it("LV / EN / DE / RU: teikums par atsaukumiem ārā, pārējais paliek", () => {
    const cases: [string, string][] = [
      ["Ķēdes stāvoklis ir svarīgs. Šim modelim ir 2 ražotāja atsaukumi par EGR vārstu. Eļļa mainīta regulāri.", "Ķēdes stāvoklis ir svarīgs. Eļļa mainīta regulāri."],
      ["The timing chain matters. This model has two open recalls for the EGR cooler. The oil was changed regularly.", "The timing chain matters. The oil was changed regularly."],
      ["Die Steuerkette ist wichtig. Für dieses Modell gibt es zwei Rückrufe. Das Öl wurde regelmäßig gewechselt.", "Die Steuerkette ist wichtig. Das Öl wurde regelmäßig gewechselt."],
      ["Состояние цепи важно. Для этой модели есть две отзывные кампании. Масло меняли регулярно.", "Состояние цепи важно. Масло меняли регулярно."],
    ];
    for (const [bad, good] of cases) {
      expect(syn(bad)).toBe(good);
      expect(src(bad)).toBe(good);
      expect(syn(good)).toBe(good);
    }
  });

  it("virsraksts, sadaļa un turpinājuma teikumi pazūd kopā - bez tukšiem virsrakstiem", () => {
    expect(syn("Sadales ķēde\nĶēde ir dzinēja aizmugurē.\n\nRažotāja atsaukumi\nPārbaudiet pie dīlera.\n\nTurbokompresors\nVar parādīties nodilums.")).toBe(
      "Sadales ķēde\nĶēde ir dzinēja aizmugurē.\n\nTurbokompresors\nVar parādīties nodilums.",
    );
    expect(syn("Ražotāja atsaukumi\n\nStatuss nav zināms.\n\nTurbokompresors\n\nVar parādīties nodilums.")).toBe("Turbokompresors\n\nVar parādīties nodilums.");
    expect(syn("EGR dzesētājs\nŠim dzinējam ir ražotāja kampaņa. To izpilde šim VIN nav zināma.")).toBe("");
    expect(syn("<strong>Atsaukumi</strong>\nIzpildi var noskaidrot pie dīlera.")).toBe("");
    expect(syn("- Atsaukumi: nav.\n- Zādzība: nav.")).toBe("- Zādzība: nav.");
  });

  it("jauktā teikumā paliek pārējais fakts, teikums nav aprauts", () => {
    expect(syn("Datos nav zādzību, norakstīšanas un atsaukumu.")).toBe("Datos nav zādzību un norakstīšanas.");
    expect(syn("Datos nav norakstīšanas un atsaukumu.")).toBe("Datos nav norakstīšanas.");
    expect(syn("Pārbaudīta zādzība, atsaukumi un ķīla.")).toBe("Pārbaudīta zādzība un ķīla.");
    expect(syn("Servisa vēsture ir pilnīga un sakārtota, un visi atsaukumi ir izpildīti.")).toBe("Servisa vēsture ir pilnīga un sakārtota.");
    expect(syn("Ja auto ir no ASV, tad jāpārbauda arī atsaukumi.")).toBe("");
    expect(syn("Garantija un atsaukumi\nGarantija beigusies 2020. gadā.")).toBe("Garantija\nGarantija beigusies 2020. gadā.");
  });

  it("uzskaitījums ar zādzību / negadījumu faktu: izņem tikai atsaukumus, teikums pilns (īstu atskaišu piemēri)", () => {
    const cases: [string, string][] = [
      ["Ierakstu par zādzību vai ražotāja atsaukumiem datubāzē nav.", "Ierakstu par zādzību datubāzē nav."],
      ["Zādzību, ķīlu un ražotāja atsaukumu ierakstu nav.", "Zādzību un ķīlu ierakstu nav."],
      ["Zagto transportlīdzekļu reģistros un atsaukumu datubāzēs ieraksti nav konstatēti.", "Zagto transportlīdzekļu reģistros ieraksti nav konstatēti."],
      ["Pārbaudītajās 14 zagtu automašīnu datubāzēs un ražotāja atsaukumu reģistrā ierakstu nav.", "Pārbaudītajās 14 zagtu automašīnu datubāzēs ierakstu nav."],
      ["Pārbaudot 14 zagto transportlīdzekļu reģistrus un atsaukumu datubāzes, ieraksti nav atrasti.", "Pārbaudot 14 zagto transportlīdzekļu reģistrus, ieraksti nav atrasti."],
      ["Ieraksti par ceļu satiksmes negadījumiem vai ražotāja atsaukumiem šajā avotā nav reģistrēti.", "Ieraksti par ceļu satiksmes negadījumiem šajā avotā nav reģistrēti."],
      ["Apskates izietas 2023. gada 26. oktobrī (157 822 km) un 2025. gadā; zādzību un atsaukumu reģistros ierakstu nav.", "Apskates izietas 2023. gada 26. oktobrī (157 822 km) un 2025. gadā; zādzību reģistros ierakstu nav."],
      ["Citi apdrošināšanas zaudējumu ieraksti, zādzības atzīmes vai ražotāja atsaukumu kampaņas autoDNA datubāzē nav fiksētas.", "Citi apdrošināšanas zaudējumu ieraksti vai zādzības atzīmes autoDNA datubāzē nav fiksētas."],
      ["Zādzību reģistros 14 pārbaudītajās valstīs, kā arī ieķīlājumu un atsaukumu sarakstos ieraksti nav atrasti.", "Zādzību reģistros 14 pārbaudītajās valstīs, kā arī ieķīlājumu sarakstos ieraksti nav atrasti."],
      ["14 pārbaudītajos reģistros nav fiksēts zādzības statuss, un nav fiksētas ražotāja atsaukumu kampaņas.", "14 pārbaudītajos reģistros nav fiksēts zādzības statuss."],
      ["Papildus fiksēta noņemšana no uzskaites 2026. gadā, savukārt reģistros zādzību vai atsaukumu ieraksti nav konstatēti.", "Papildus fiksēta noņemšana no uzskaites 2026. gadā, savukārt reģistros zādzību ieraksti nav konstatēti."],
    ];
    for (const [bad, good] of cases) {
      expect(src(bad)).toBe(good);
      expect(syn(bad)).toBe(good);
      expect(src(good)).toBe(good);
    }
  });

  it("ja droši pārveidot nevar, reģistra fakts paliek nemainīts un par to ir brīdinājums", () => {
    const t = "Fiksētais nelielais incidents un reģistrētais drošības atsaukums ir uzskatāmi par sekundāriem.";
    expect(src(t)).toBe(t);
    expect(findRecallSentences(t, "third_party")).toEqual([t]);
  });

  it("jaukts virsraksts tiek saīsināts, patstāvīgi fakti un nobraukums zem tā paliek", () => {
    const km = "Šis avots nodrošina jaunāko nobraukuma fiksējumu (140 242 km, 2026. gada jūlijs).";
    expect(src(`Nobraukuma dati un atsaukuma informācija\n${km} Atsaukumu nav.`)).toBe(`Nobraukuma dati\n${km}`);
    expect(src(`Ražotāja atsaukumi\n\nFiksēts viens atsaukums. Nav datu, vai šis darbs ir izpildīts. ${km}`)).toBe(km);
    const hw = "Automašīna ir aprīkota ar modernāku centrālo datoru, kam nav raksturīgas agrīno modeļu problēmas.";
    expect(syn(`Elektronika un ražotāja atsaukums\n\n${hw} Ir viens atsaukums. Izpildes statusu ieteicams noskaidrot pie oficiālā dīlera pēc VIN.`)).toBe(`Elektronika\n\n${hw}`);
    for (const [h, want] of [
      ["Dokumentu pārbaude un atsaukumu statuss", "Dokumentu pārbaude"],
      ["Elektroniskā diagnostika un atsaukumu statuss", "Elektroniskā diagnostika"],
      ["Administratīvais statuss un atsaukumi", "Administratīvais statuss"],
      ["Servisa dokumenti un atsaukumi", "Servisa dokumenti"],
      ["Ražotāja atsaukums un elektronika", "Elektronika"],
      ["EGR dzesētājs (atsaukuma kampaņa)", "EGR dzesētājs"],
    ]) expect(syn(`${h}\nDokumenti ir pieejami.`)).toBe(`${want}\nDokumenti ir pieejami.`);
  });

  it("zem atsaukumiem krīt tikai turpinājumi; apskates padoms tajā pašā teikumā paliek", () => {
    for (const f of ["Izpildes statusu ieteicams noskaidrot pie oficiālā dīlera pēc VIN.", "Šo darbu autorizētā servisā veic bez maksas.", "Tas nav apstiprinājums, ka visas rūpnīcas akcijas ir izpildītas."]) {
      expect(syn(`Eļļa mainīta. Ir viens atsaukums. ${f} Siksna ir nomainīta.`)).toBe("Eļļa mainīta. Siksna ir nomainīta.");
    }
    expect(syn("Apskatē ieteicams pārbaudīt dzesēšanas šķidruma līmeni, meklēt nosēdumus ap kolektoru un noskaidrot atsaukumu statusu pēc VIN.")).toBe(
      "Apskatē ieteicams pārbaudīt dzesēšanas šķidruma līmeni un meklēt nosēdumus ap kolektoru.",
    );
    expect(syn("Ir fiksēti divi nozīmīgi ražotāja atsaukumi, kas saistīti ar aizdedzes slēdzi.")).toBe("");
  });

  it("dīlera kampaņu citās audita sadaļās neatkārto", () => {
    expect(syn("Dīlera datos 02.08.2017 (13 659 km) izpildīta kampaņa 23V-456. Eļļa mainīta 5 reizes.")).toBe("Eļļa mainīta 5 reizes.");
  });

  it("trešās puses komentārs: veikts servisa darbs ar datumu / nobraukumu paliek, sludinātie atsaukumi ne", () => {
    const fact = "12.03.2021 pie 84 120 km veikts atsaukuma remonts (degvielas sūknis).";
    expect(src(`${fact} Ražotājs 2022. gadā izsludinājis atsaukumu. Atsaukumu nav.`)).toBe(fact);
    expect(src("Recall repair completed on 2021-03-12 at 84 120 km. No open recalls reported in 2023.")).toBe("Recall repair completed on 2021-03-12 at 84 120 km.");
  });

  it("operatora teikumi paliek; vecais koda teikums nav operatora teksts", () => {
    const manual = "Atsaukumu kampaņu pārbaudīju pats.";
    expect(syn(`${manual} Atsaukumi nav zināmi.`, manual)).toBe(manual);
    const old = "Rekomendējam pie oficiālā dīlera pēc VIN pārbaudīt, vai automašīnai nav neizpildītu atsaukumu kampaņu.";
    expect(syn(`Motora pārbaude.\n\n${old}`, `Motora pārbaude.\n\n${old}`)).toBe("Motora pārbaude.");
  });

  it("atsauksmes un parasti teksti netiek aiztikti", () => {
    for (const t of ["Klients atstāja atsauksmi.", "У продавца хорошие отзывы.", "Dzinējs\n\nDarbojas labi.  Viss kārtībā."]) expect(syn(t)).toBe(t);
    expect(findRecallSentences("Atsaukumi nav zināmi. Viss labi.", "synthesis")).toEqual(["Atsaukumi nav zināmi."]);
  });
});
