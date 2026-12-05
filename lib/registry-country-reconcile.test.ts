import { describe, expect, it } from "vitest";
import type { VinRegistryBlockState } from "@/lib/admin-source-blocks";
import {
  registryImportStartIso,
  registryLatestForeignCountry,
} from "@/lib/registry-country-reconcile";

function block(partial: Partial<VinRegistryBlockState>): VinRegistryBlockState {
  return {
    statusRecords: "",
    autoNotes: "",
    timeline: [],
    mileageHistory: [],
    ...partial,
  } as VinRegistryBlockState;
}

describe("registryImportStartIso", () => {
  it("atrada agrāko importa dienu Zviedrijas blokā", () => {
    const b = block({
      timeline: [
        { date: "2016-10-27", event: "Importēts", country: "Zviedrija", odometer: "" },
        { date: "2010-12-01", event: "Pirmā reģistrācija", country: "Zviedrija", odometer: "" },
      ],
    });
    expect(registryImportStartIso(b, "Zviedrija")).toBe("2016-10-27");
  });

  it("ignorē eksportu un citas valstis", () => {
    const b = block({
      timeline: [{ date: "2015-01-01", event: "Eksportēts", country: "Zviedrija", odometer: "" }],
    });
    expect(registryImportStartIso(b, "Zviedrija")).toBe("");
  });
});

describe("registryLatestForeignCountry", () => {
  it("izvelk valsti no car.info pēdējā numura rindas", () => {
    const b = block({
      statusRecords: "Pēdējais zināmais reģistrācijas numurs: DK AB12345 (Dānija)",
    });
    expect(registryLatestForeignCountry(b)).toBe("Dānija");
  });

  it("tukšs, ja nav atbilstības", () => {
    expect(registryLatestForeignCountry(block({}))).toBe("");
  });
});