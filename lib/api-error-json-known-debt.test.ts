import { describe, expect, it } from "vitest";
import {
  KNOWN_API_ERROR_JSON_DEBT,
  KNOWN_API_ERROR_JSON_DEBT_COUNT,
  scanAllApiRouteErrorDebts,
  unknownApiErrorDebts,
} from "@/lib/test-api-error-scan";

describe("API kļūdu JSON forma (known-debt)", () => {
  it("known-debt saraksts ir sinhronizēts ar skeneri", () => {
    const found = scanAllApiRouteErrorDebts();
    const unknown = unknownApiErrorDebts(found);
    expect(unknown, `Jauni API kļūdu formāta trūkumi:\n${unknown.join("\n")}`).toEqual([]);
    const foundSet = new Set(found);
    const stale = KNOWN_API_ERROR_JSON_DEBT.filter((id) => !foundSet.has(id));
    expect(stale, `Noņem no KNOWN_API_ERROR_JSON_DEBT:\n${stale.join("\n")}`).toEqual([]);
  });

  it("known-debt skaits nedrīkst pieaugt bez apzināta atjauninājuma", () => {
    expect(KNOWN_API_ERROR_JSON_DEBT.length).toBe(KNOWN_API_ERROR_JSON_DEBT_COUNT);
    expect(scanAllApiRouteErrorDebts().length).toBe(KNOWN_API_ERROR_JSON_DEBT_COUNT);
  });
});