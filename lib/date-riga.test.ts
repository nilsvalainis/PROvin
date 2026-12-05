import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isValidCalendarYmd,
  normalizeCalendarDateForDateInput,
  rigaDatetimeLocalValueToUnixSec,
  rigaTodayYmd,
  rigaYmdFromInstant,
  unixSecToRigaDatetimeLocalValue,
} from "@/lib/date-riga";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";

describe("date-riga", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rigaTodayYmd ap 23:30 un 00:30 Rīgā (ziema)", () => {
    vi.setSystemTime(new Date("2026-12-04T21:30:00.000Z"));
    expect(rigaTodayYmd()).toBe("2026-12-04");

    vi.setSystemTime(new Date("2026-12-04T22:30:00.000Z"));
    expect(rigaTodayYmd()).toBe("2026-12-05");
  });

  it("rigaYmdFromInstant: UTC pusnakts tiek Rīgas dienai, nevis UTC slice", () => {
    expect(rigaYmdFromInstant("2026-10-17T21:00:00.000Z")).toBe("2026-10-18");
    expect(rigaYmdFromInstant("2026-10-17T20:59:59.999Z")).toBe("2026-10-17");
  });

  it("emptyIrissPasutijums orderDate izmanto Rīgas dienu", () => {
    vi.setSystemTime(new Date("2026-10-17T21:00:00.000Z"));
    const rec = emptyIrissPasutijums("tst-1", new Date().toISOString());
    expect(rec.orderDate).toBe("2026-10-18");
  });

  it("normalizeCalendarDateForDateInput: ISO un DD.MM.GGGG", () => {
    expect(normalizeCalendarDateForDateInput("2026-04-22")).toBe("2026-04-22");
    expect(normalizeCalendarDateForDateInput("22.04.2026")).toBe("2026-04-22");
    expect(normalizeCalendarDateForDateInput("31.02.2026")).toBe("");
    expect(normalizeCalendarDateForDateInput("")).toBe("");
  });

  it("isValidCalendarYmd noraida 31.02.", () => {
    expect(isValidCalendarYmd("2024-02-29")).toBe(true);
    expect(isValidCalendarYmd("2025-02-29")).toBe(false);
    expect(isValidCalendarYmd("2026-02-31")).toBe(false);
  });

  describe("datetime-local Rīgā (DAT-001)", () => {
    it("ziemā: apaļš ceļš caur Unix s", () => {
      const unix = Math.floor(new Date("2026-12-04T21:30:00.000Z").getTime() / 1000);
      const local = unixSecToRigaDatetimeLocalValue(unix);
      expect(local).toBe("2026-12-04T23:30");
      expect(rigaDatetimeLocalValueToUnixSec(local)).toBe(unix);
    });

    it("pavasara pāreja: neeksistējošs laiks atgriež null", () => {
      expect(rigaDatetimeLocalValueToUnixSec("2026-03-29T03:30")).toBeNull();
    });

    it("pavasara pāreja: eksistējošs laiks pēc pulksteņa uz priekšu", () => {
      const unix = rigaDatetimeLocalValueToUnixSec("2026-03-29T04:30");
      expect(unix).not.toBeNull();
      expect(unixSecToRigaDatetimeLocalValue(unix!)).toBe("2026-03-29T04:30");
    });

    it("rudens pāreja: divdomīgs laiks 03:30 (agrie ceļš)", () => {
      const unix = rigaDatetimeLocalValueToUnixSec("2026-10-25T03:30");
      expect(unix).not.toBeNull();
      expect(unixSecToRigaDatetimeLocalValue(unix!)).toBe("2026-10-25T03:30");
    });
  });
});