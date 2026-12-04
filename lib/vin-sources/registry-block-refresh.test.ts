import { describe, expect, it } from "vitest";

import { deepSanitizeDraftStrings } from "@/lib/admin-draft-sanitize";
import { repairVinRegistryBlock, type VinRegistryBlockState } from "@/lib/admin-source-blocks";
import {
  refreshVinRegistryBlock,
  vinRegistryManuallyEditedFields,
  withVinRegistryAutoFingerprint,
} from "@/lib/vin-sources/registry-block-refresh";
import { vinSourceResultToBlock } from "@/lib/vin-sources/to-block";
import { emptyVinSourceResult, type VinSourceFetchResult } from "@/lib/vin-sources/types";

/** Viltots VIN un viltoti dati (nav īsts auto). */
const VIN = "TESTVIN0MNT000001";
const NOW = "2026-12-03T12:05:00.000Z";

function mntResult(km: string, notes: string[]): VinSourceFetchResult {
  return {
    ...emptyVinSourceResult("mnt_ee", VIN, "Atrasts Igaunijas reģistrā"),
    found: true,
    mileage: [{ date: "2024-05-10", odometer: km, country: "Igaunija", origin: "Transpordiamet (tehniskā apskate)" }],
    notes,
    raw: `Läbisõit ${km}`,
    ownersSummary: "Igaunijas reģ. nr. / modelis: 000AAA - TEST MODEL",
    fetchedAt: "2026-12-03T12:04:00.000Z",
  };
}

/** Tāpat kā melnraksta glabātuvē: sanitizē virknes un pārlasa bloku. */
function storageRoundTrip(block: VinRegistryBlockState): VinRegistryBlockState {
  return repairVinRegistryBlock(JSON.parse(JSON.stringify(deepSanitizeDraftStrings(block))) as VinRegistryBlockState);
}

describe("reģistra bloka atjaunošana pēc «Pārskenēt» (03.12)", () => {
  it("automātikas ielase saglabā nospiedumus; pēc glabātuves neviens lauks neskaitās labots", () => {
    const block = vinSourceResultToBlock(mntResult("123456", ["Vecā piezīme"]));
    expect(block.autoFingerprint?.mileage).toBeTruthy();
    expect(vinRegistryManuallyEditedFields(storageRoundTrip(block))).toEqual([]);
  });

  it("bez operatora labojumiem - visi automātikas lauki no jaunās ielases; komentārs un foto paliek", () => {
    const old = {
      ...storageRoundTrip(vinSourceResultToBlock(mntResult("9999999", ["Kļūdains nobraukums (OCTA polises nr.)"]))),
      comments: "Operatora komentārs",
      aiContextRaw: "AI konteksts",
    };
    const out = refreshVinRegistryBlock(old, vinSourceResultToBlock(mntResult("123456", [])), NOW, "Pārskenēts 14:05: ok");
    expect(out.kept).toEqual([]);
    expect(out.block.mileage[0]!.odometer).toBe("123456");
    expect(out.block.autoNotes).toBe("");
    expect(out.block.comments).toBe("Operatora komentārs");
    expect(out.block.aiContextRaw).toBe("AI konteksts");
    expect(out.block.refreshedAt).toBe(NOW);
    expect(out.block.fetchMessage).toBe("Pārskenēts 14:05: ok");
    expect(vinRegistryManuallyEditedFields(storageRoundTrip(out.block))).toEqual([]);
  });

  it("operatora labotās piezīmes paliek, nobraukums atjaunojas; labotais lauks paliek atzīmēts arī nākamreiz", () => {
    const auto = storageRoundTrip(vinSourceResultToBlock(mntResult("9999999", ["Automātiskā piezīme"])));
    const edited = storageRoundTrip({ ...auto, autoNotes: "Nils: nobraukums pārbaudīts manuāli" });
    expect(vinRegistryManuallyEditedFields(edited)).toEqual(["autoNotes"]);

    const out = refreshVinRegistryBlock(edited, vinSourceResultToBlock(mntResult("123456", ["Jaunā piezīme"])), NOW, "x");
    expect(out.kept).toEqual(["autoNotes"]);
    expect(out.replaced).toContain("mileage");
    expect(out.block.autoNotes).toBe("Nils: nobraukums pārbaudīts manuāli");
    expect(out.block.mileage[0]!.odometer).toBe("123456");
    expect(out.block.refreshKeptFields).toEqual(["autoNotes"]);

    const again = refreshVinRegistryBlock(storageRoundTrip(out.block), vinSourceResultToBlock(mntResult("123457", [])), NOW, "y");
    expect(again.kept).toEqual(["autoNotes"]);
    expect(again.block.autoNotes).toBe("Nils: nobraukums pārbaudīts manuāli");
    expect(again.block.mileage[0]!.odometer).toBe("123457");
  });

  it("manuāli labota nobraukuma rinda paliek", () => {
    const auto = storageRoundTrip(vinSourceResultToBlock(mntResult("9999999", [])));
    const edited = storageRoundTrip({ ...auto, mileage: [{ ...auto.mileage[0]!, odometer: "150000" }] });
    const out = refreshVinRegistryBlock(edited, vinSourceResultToBlock(mntResult("123456", [])), NOW, "x");
    expect(out.kept).toEqual(["mileage"]);
    expect(out.block.mileage[0]!.odometer).toBe("150000");
  });

  it("vecs bloks bez nospieduma (pirms 03.12) - atjauno visus automātikas laukus", () => {
    const legacy = repairVinRegistryBlock({
      ...vinSourceResultToBlock(mntResult("9999999", ["Veca piezīme"])),
      autoFingerprint: undefined,
      comments: "Paliek",
    });
    expect(legacy.autoFingerprint).toBeUndefined();
    const out = refreshVinRegistryBlock(legacy, vinSourceResultToBlock(mntResult("123456", [])), NOW, "x");
    expect(out.kept).toEqual([]);
    expect(out.block.mileage[0]!.odometer).toBe("123456");
    expect(out.block.autoNotes).toBe("");
    expect(out.block.comments).toBe("Paliek");
    expect(out.block.autoFingerprint?.autoNotes).toBeTruthy();
  });

  it("nospiedums nejūt atstarpju un rindu secības atšķirības", () => {
    const a = withVinRegistryAutoFingerprint(
      repairVinRegistryBlock({
        ...vinSourceResultToBlock(mntResult("1", [])),
        autoNotes: "A  b\r\nc",
        mileage: [
          { date: "2024-01-01", odometer: "1", country: "Igaunija", origin: "" },
          { date: "2023-01-01", odometer: "2", country: "Igaunija", origin: "" },
        ],
      }),
    );
    const b = repairVinRegistryBlock({ ...a, autoNotes: "A b c ", mileage: [...a.mileage].reverse() });
    expect(vinRegistryManuallyEditedFields(b)).toEqual([]);
  });
});
