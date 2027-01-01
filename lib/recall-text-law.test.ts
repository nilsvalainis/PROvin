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
