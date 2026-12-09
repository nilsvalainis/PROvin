import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import {
  EE_REGISTRY_CONTRADICTION_NOTE,
  applyEstoniaRegistryContradiction,
  hasEstoniaRegistryContradiction,
} from "@/lib/estonia-registry-contradiction";
import { LKF_IN_TRAFFIC_REGISTRY_NOTE } from "@/lib/vin-sources/estonia-parse";

function blocks(mntMsg: string, lkfRaw: string, lkfNotes: string) {
  const b = createDefaultSourceBlocks();
  return {
    ...b,
    mnt_ee: { ...b.mnt_ee, fetchMessage: mntMsg },
    lkf_ee: { ...b.lkf_ee, rawUnprocessedData: lkfRaw, autoNotes: lkfNotes },
  };
}
const LKF_RAW = "Sõiduk HONDA CR-V (XXXXXXXXXXXXXXXXX) on liiklusregistris registreeritud";

describe("Igaunijas reģistru pretruna lkf.ee vs mnt.ee", () => {
  it("lkf atpazīst, mnt nav atrasts -> pretruna un piezīme aizstāta", () => {
    const b = blocks("Auto ielase: VIN nav Igaunijas transportlīdzekļu reģistrā", LKF_RAW, LKF_IN_TRAFFIC_REGISTRY_NOTE);
    expect(hasEstoniaRegistryContradiction(b)).toBe(true);
    const out = applyEstoniaRegistryContradiction(b);
    expect(out.lkf_ee.autoNotes).toBe(EE_REGISTRY_CONTRADICTION_NOTE);
    expect(out.lkf_ee.autoNotes).not.toContain("auto ir Igaunijas satiksmes reģistrā");
    expect(applyEstoniaRegistryContradiction(out)).toBe(out);
  });
  it("mnt atrasts (nav ziņas par neatrašanu) -> bez izmaiņām", () => {
    const b = blocks("Atrasts", LKF_RAW, LKF_IN_TRAFFIC_REGISTRY_NOTE);
    expect(hasEstoniaRegistryContradiction(b)).toBe(false);
    expect(applyEstoniaRegistryContradiction(b)).toBe(b);
  });
  it("lkf bez apstiprinājuma -> bez pretrunas", () => {
    const b = blocks("VIN nav Igaunijas transportlīdzekļu reģistrā", "", "");
    expect(hasEstoniaRegistryContradiction(b)).toBe(false);
  });
});

import { applyNordicRegistryFetches } from "@/lib/admin-denmark-registry-seed-apply";
import { emptyVinSourceResult, type VinSourceFetchResult } from "@/lib/vin-sources/types";

describe("automātiskā ielase: lkf atpazīst, mnt nē", () => {
  it("lkf piezīmē ir pretruna", () => {
    const lkf: VinSourceFetchResult = {
      ...emptyVinSourceResult("lkf_ee", "TESTVIN0000000000", "OCTA atlīdzības gadījumi nav atrasti"),
      notes: [LKF_IN_TRAFFIC_REGISTRY_NOTE],
      raw: LKF_RAW,
    };
    const mnt = emptyVinSourceResult("mnt_ee", "TESTVIN0000000000", "VIN nav Igaunijas transportlīdzekļu reģistrā");
    const r = applyNordicRegistryFetches(createDefaultSourceBlocks(), { lkf_ee: lkf, mnt_ee: mnt });
    expect(r.blocks.lkf_ee.autoNotes).toContain("publiskajā transportlīdzekļu reģistra meklēšanā ieraksta nav");
    // Klienta tekstā nav avotu nosaukumu un vārda «PRETRUNA» (Nila likums)
    expect(r.blocks.lkf_ee.autoNotes).not.toMatch(/lkf\.ee|mnt\.ee|PRETRUNA/);
    expect(r.blocks.lkf_ee.autoNotes).not.toContain("auto ir Igaunijas satiksmes reģistrā");
  });
});
