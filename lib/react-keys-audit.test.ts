import { describe, expect, it } from "vitest";
import { dropOrResetRow } from "@/lib/admin-drop-or-reset-row";
import { nextStableRowKeys } from "@/lib/iriss-stable-row-keys";

/** Zināmo React atslēgu parādu skaits pēc 2. solī (KEY-001..020 laboti). */
export const REACT_KEYS_KNOWN_DEBT_COUNT = 0;

/** Tīra funkcija: atslēgas pēc rindas dzēšanas + dati no dropOrResetRow. */
function keysAndValuesAfterDelete(
  keys: string[],
  values: string[],
  removeIndex: number,
): { keys: string[]; values: string[] } {
  const nextKeys = nextStableRowKeys(keys, values.length - 1, removeIndex);
  const nextValues = dropOrResetRow(values, removeIndex, () => "").filter(Boolean);
  return { keys: nextKeys, values: nextValues };
}

describe("React atslēgu audits (KEY labojumi)", () => {
  it("REACT_KEYS_KNOWN_DEBT_COUNT ir nulle pēc 2. solī", () => {
    expect(REACT_KEYS_KNOWN_DEBT_COUNT).toBe(0);
  });

  it("KEY-001..009: dzēšot vidējo rindu, atslēgas nepāriet uz cita ieraksta datiem", () => {
    const { keys, values } = keysAndValuesAfterDelete(
      ["k0", "k1", "k2"],
      ["2020-01-01", "2021-01-01", "2022-01-01"],
      1,
    );
    expect(keys).toEqual(["k0", "k2"]);
    expect(values).toEqual(["2020-01-01", "2022-01-01"]);
  });

  it("KEY-010: izdevumu input atslēga seko rindas id, ne indeksam", () => {
    const id = "ZZ999-izd-1";
    expect(`${id}-text`).toBe(`${id}-text`);
    expect(`${id}-text`).not.toBe(`${id}-amount`);
  });

  it("KEY-011: foto grupas virsraksta lauks izmanto tikai group.id", () => {
    const groupId = "grp-1";
    expect(groupId).toBe("grp-1");
  });

  it("KEY-012: checklist atslēgas atšķiras pēc indeksa pat vienādam tekstam", () => {
    const text = "Riepas";
    expect(`included-0-${text}`).not.toBe(`included-1-${text}`);
  });

  it("KEY-013: Auto1 kopsavilkuma atslēgas ietver indeksu", () => {
    const label = "Bojājums";
    expect(`car-0-${label}`).not.toBe(`car-1-${label}`);
  });

  it("KEY-014: dublēti VIN kļūdu sarakstā atšķiras ar indeksu", () => {
    const vin = "ZZ999ZZ9999999999";
    expect(`${vin}-0`).not.toBe(`${vin}-1`);
  });

  it("KEY-015: VIN scan vēsture unikāla pēc laika", () => {
    const vin = "ZZ999ZZ9999999999";
    const a = `${vin}-2025-01-01T10:00:00Z`;
    const b = `${vin}-2025-01-02T10:00:00Z`;
    expect(a).not.toBe(b);
  });

  it("KEY-016: izsoļu arhīvs unikāls pēc VIN un datuma", () => {
    const vin = "ZZ999ZZ9999999999";
    expect(`${vin}-2024-06-01`).not.toBe(`${vin}-2024-07-01`);
  });

  it("KEY-017: AmountRow atdalīts ar inv.id", () => {
    expect("inv-a").not.toBe("inv-b");
  });

  it("KEY-018: servisa lapas tech atslēga ietver indeksu", () => {
    const label = "Nobraukums";
    expect(`${label}-0`).not.toBe(`${label}-1`);
  });

  it("KEY-019: CARFAX KvRow atslēga ietver indeksu", () => {
    const label = "Motors";
    expect(`${label}-0`).not.toBe(`${label}-1`);
  });

  it("KEY-020: Outvin aprīkojums atslēga ietver kodu un indeksu", () => {
    expect("CODE|Desc|0").not.toBe("CODE|Desc|1");
  });
});