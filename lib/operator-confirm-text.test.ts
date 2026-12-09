import { describe, expect, it } from "vitest";
import {
  irissPasutijumsTrashConfirmHeading,
  irissPdStatusActionConfirm,
  manualOrderDeleteConfirm,
  manualOrderDeleteConfirmLabel,
} from "@/lib/operator-confirm-text";

describe("operator-confirm-text", () => {
  it("irissPdStatusActionConfirm: iekļauj PD etiķeti", () => {
    expect(irissPdStatusActionConfirm("approve", "PD-0217")).toContain("PD-0217");
    expect(irissPdStatusActionConfirm("decline", "PD-0003")).toMatch(/noraidītu/);
    expect(irissPdStatusActionConfirm("reopen", "PD-0999")).toContain("PD-0999");
    for (const action of ["approve", "decline", "reopen"] as const) {
      expect(irissPdStatusActionConfirm(action, "PD-0001")).not.toMatch(/[–—]/);
    }
  });

  it("irissPasutijumsTrashConfirmHeading: auto un VIN", () => {
    expect(irissPasutijumsTrashConfirmHeading({ brandModel: "VW Golf", vin: "wvWZZZ1JZ3W386752" })).toBe(
      "Pārvietot uz Miskasti: VW Golf (WVWZZZ1JZ3W386752)? To var atjaunot sadaļā Miskaste.",
    );
    expect(irissPasutijumsTrashConfirmHeading({ brandModel: "", vin: "" })).toContain("pasūtījums");
  });

  it("manualOrderDeleteConfirm: VIN vai īss id", () => {
    const vin = manualOrderDeleteConfirmLabel({ vin: "WVWZZZ1JZ3W386752", id: "sess_abcdefghijklmnop" });
    expect(manualOrderDeleteConfirm(vin)).toBe(
      "Dzēst manuālo pasūtījumu WVWZZZ1JZ3W386752? Darbība nav atgriezeniska.",
    );
    const short = manualOrderDeleteConfirmLabel({ vin: "", id: "sess_abcdefghijklmnop" });
    expect(short).toBe("pasūtījums sess_abc…");
    expect(manualOrderDeleteConfirm(short)).toContain("Dzēst manuālo pasūtījumu");
  });

  it("window.confirm mock: teksts tiek nodots operatoram", () => {
    const seen: string[] = [];
    const confirm = (m: string) => {
      seen.push(m);
      return true;
    };
    const msg = irissPdStatusActionConfirm("approve", "PD-0042");
    expect(confirm(msg)).toBe(true);
    expect(seen).toEqual([msg]);
  });
});