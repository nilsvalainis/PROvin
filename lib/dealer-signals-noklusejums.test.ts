import { describe, expect, it } from "vitest";
import {
  dealerSignalsActiveCount,
  dealerSignalsEffective,
  dealerSignalsPdfRows,
  dealerSignalsSectionOn,
  dealerSignalsTextsToTranslate,
  dealerSignalsWithKnown,
  removeDealerSignal,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import { parseDealerSignals } from "@/lib/dealer-signals-persist";

describe("Signāli pēc noklusējuma ieslēgti (Nils 29.11)", () => {
  it("nav saglabāta stāvokļa: slēdzis ieslēgts, atrastie tipi ķeksēti, PDF rindas un skaits", () => {
    const st = dealerSignalsEffective(undefined, ["mileage_mismatch", "incidents"]);
    expect(st.enabled).toBe(true);
    expect(st.items).toEqual([
      { kind: "mileage_mismatch", checked: true },
      { kind: "incidents", checked: true },
    ]);
    expect(dealerSignalsSectionOn(st)).toBe(true);
    expect(dealerSignalsPdfRows(st, "en").map((r) => r.kind)).toEqual(["mileage_mismatch", "incidents"]);
    expect(dealerSignalsActiveCount(st)).toBe(2);
  });

  it("nav atrastu signālu: sadaļas nav, skaits 0", () => {
    const st = dealerSignalsEffective(null, []);
    expect(st.enabled).toBe(true);
    expect(dealerSignalsSectionOn(st)).toBe(false);
    expect(dealerSignalsActiveCount(st)).toBe(0);
  });

  it("nesaglabāts seko datiem: jauns VIN SCAN / maksas priekšskats pievieno, pazudušais pazūd", () => {
    expect(dealerSignalsEffective(undefined, ["incidents"]).items.map((i) => i.kind)).toEqual(["incidents"]);
    expect(dealerSignalsEffective(undefined, ["incidents", "us_history"]).items.map((i) => i.kind)).toEqual([
      "incidents",
      "us_history",
    ]);
    expect(dealerSignalsEffective(undefined, ["us_history"]).items.map((i) => i.kind)).toEqual(["us_history"]);
  });

  it("admina izslēgtais slēdzis paliek izslēgts (arī ienākot jauniem datiem)", () => {
    const stored = dealerSignalsWithKnown({ enabled: false, items: [{ kind: "incidents", checked: true }] }, ["incidents"]);
    const st = dealerSignalsEffective(stored, ["incidents", "us_history"]);
    expect(st.enabled).toBe(false);
    expect(dealerSignalsSectionOn(st)).toBe(false);
    expect(dealerSignalsActiveCount(st)).toBe(0);
  });

  it("admina labojumi paliek: noņemts ķeksis, teksts, krāsa; jauns atrastais tips pievienojas ar ķeksi", () => {
    const edited: DealerSignalsState = {
      enabled: true,
      items: [
        { kind: "mileage_mismatch", checked: false },
        { kind: "incidents", checked: true, text: "Ieraksti liecina par virsbūves remontu", tone: "orange" },
      ],
    };
    const stored = dealerSignalsWithKnown(edited, ["mileage_mismatch", "incidents"]);
    expect(stored.known).toEqual(["mileage_mismatch", "incidents"]);
    // Tie paši dati -> tieši tas pats objekts (nekas netiek pārrakstīts).
    expect(dealerSignalsEffective(stored, ["mileage_mismatch", "incidents"])).toBe(stored);
    // Ienāk jauni dati ar ASV vēsturi.
    const st = dealerSignalsEffective(stored, ["mileage_mismatch", "incidents", "us_history"]);
    expect(st.items).toEqual([
      { kind: "mileage_mismatch", checked: false },
      { kind: "incidents", checked: true, text: "Ieraksti liecina par virsbūves remontu", tone: "orange" },
      { kind: "us_history", checked: true },
    ]);
    expect(dealerSignalsActiveCount(st)).toBe(2);
    expect(dealerSignalsTextsToTranslate(st)).toEqual({ incidents: "Ieraksti liecina par virsbūves remontu" });
    // Tips pazūd no datiem -> admina rinda paliek.
    expect(dealerSignalsEffective(stored, []).items).toHaveLength(2);
  });

  it("noņemts manuālais signāls, kas ir arī datos, neatgriežas", () => {
    const withManual: DealerSignalsState = { enabled: true, items: [{ kind: "us_history", checked: true, manual: true }] };
    const removed = dealerSignalsWithKnown(removeDealerSignal(withManual, "us_history"), ["us_history"]);
    expect(dealerSignalsEffective(removed, ["us_history"]).items).toEqual([]);
  });

  it("vecie saglabātie stāvokļi bez `known`: zināmi ir esošie tipi, jaunie pievienojas", () => {
    const legacy: DealerSignalsState = { enabled: false, items: [{ kind: "incidents", checked: false }] };
    const st = dealerSignalsEffective(legacy, ["incidents", "special_status"]);
    expect(st.enabled).toBe(false);
    expect(st.items).toEqual([
      { kind: "special_status", checked: true },
      { kind: "incidents", checked: false },
    ]);
  });

  it("`known` saglabājas un tiek attīrīts persistencē", () => {
    const parsed = parseDealerSignals({
      enabled: true,
      items: [{ kind: "incidents", checked: true }],
      known: ["us_history", "nezinams", "incidents"],
    });
    expect(parsed?.known).toEqual(["incidents", "us_history"]);
    expect(parseDealerSignals({ enabled: true, items: [] })).not.toHaveProperty("known");
  });
});
