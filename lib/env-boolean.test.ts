import { describe, expect, it } from "vitest";
import {
  ENV_BOOL_OFF_ALIASES,
  ENV_BOOL_ON_ALIASES,
  ENV_BOOL_ON_ALIASES_NO_ON,
  parseEnvBoolean,
  parseEnvBooleanOptInNoOn,
  parseEnvBooleanOptInOn,
  parseEnvBooleanOptOut,
  parseEnvBooleanWithDefault,
} from "@/lib/env-boolean";

describe("parseEnvBoolean primitives", () => {
  it("opt-in on aliases", () => {
    expect(parseEnvBooleanOptInOn("")).toBe(false);
    expect(parseEnvBooleanOptInOn("1")).toBe(true);
    expect(parseEnvBooleanOptInOn(" TRUE ")).toBe(true);
    expect(parseEnvBooleanOptInOn("on")).toBe(true);
    expect(parseEnvBooleanOptInOn("maybe")).toBe(false);
  });

  it("opt-in without on", () => {
    expect(parseEnvBooleanOptInNoOn("yes")).toBe(true);
    expect(parseEnvBooleanOptInNoOn("on")).toBe(false);
  });

  it("opt-out", () => {
    expect(parseEnvBooleanOptOut("")).toBe(true);
    expect(parseEnvBooleanOptOut("false")).toBe(false);
    expect(parseEnvBooleanOptOut(" NO ")).toBe(false);
    expect(parseEnvBooleanOptOut("true")).toBe(true);
    expect(parseEnvBooleanOptOut("random")).toBe(true);
  });

  it("parseEnvBooleanWithDefault", () => {
    expect(parseEnvBooleanWithDefault("", false)).toBe(false);
    expect(parseEnvBooleanWithDefault("1", false)).toBe(true);
    expect(parseEnvBooleanWithDefault("0", true)).toBe(false);
    expect(parseEnvBooleanWithDefault("weird", true)).toBe(true);
    expect(parseEnvBooleanWithDefault("weird", false)).toBe(false);
  });

  it("strict case-sensitive mode", () => {
    expect(
      parseEnvBoolean("True", {
        defaultWhenEmpty: false,
        trueValues: ["true"],
        caseInsensitive: false,
        defaultWhenUnknown: false,
      }),
    ).toBe(false);
    expect(
      parseEnvBoolean("true", {
        defaultWhenEmpty: false,
        trueValues: ["true"],
        caseInsensitive: false,
        defaultWhenUnknown: false,
      }),
    ).toBe(true);
  });
});

/** Regresijas matrica: ja mainās `env-boolean`, jāsaskan ar migrētajiem slēdžiem. */
describe("migrated flag parity matrices", () => {
  const optInOnSamples = ["", "1", "true", "TRUE", " yes ", "on", "maybe", "0"];
  const optInNoOnSamples = ["", "1", "true", "yes", "on", "0"];
  const optOutSamples = ["", "false", "0", "off", "NO", " False ", "true", "1", "x"];
  const strictTrueSamples = ["", "true", "True", "1", " yes "];
  const strictOneSamples = ["", "1", " true ", "01"];

  function legacyOptInOn(raw: string | undefined | null): boolean {
    const v = (raw ?? "").trim().toLowerCase();
    return v === "1" || v === "true" || v === "yes" || v === "on";
  }

  function legacyOptInNoOn(raw: string | undefined | null): boolean {
    const v = (raw ?? "").trim().toLowerCase();
    return /^(1|true|yes)$/i.test((raw ?? "").trim());
  }

  function legacyOptOut(raw: string | undefined | null): boolean {
    const set = new Set(ENV_BOOL_OFF_ALIASES);
    return !set.has((raw ?? "").trim().toLowerCase() as (typeof ENV_BOOL_OFF_ALIASES)[number]);
  }

  function legacyStrictTrue(raw: string | undefined | null): boolean {
    return String(raw ?? "").trim() === "true";
  }

  function legacyStrictOne(raw: string | undefined | null): boolean {
    return (raw ?? "").trim() === "1";
  }

  it("matches legacy opt-in on (promo / CSDD enabled)", () => {
    for (const sample of optInOnSamples) {
      expect(parseEnvBooleanOptInOn(sample), sample).toBe(legacyOptInOn(sample));
    }
  });

  it("matches legacy opt-in no-on (ecsdd / fixtures)", () => {
    for (const sample of optInNoOnSamples) {
      expect(parseEnvBooleanOptInNoOn(sample), sample).toBe(legacyOptInNoOn(sample));
    }
  });

  it("matches legacy opt-out (marketplace)", () => {
    for (const sample of optOutSamples) {
      expect(parseEnvBooleanOptOut(sample), sample).toBe(legacyOptOut(sample));
    }
  });

  it("matches legacy strict true (TheCarApi)", () => {
    for (const sample of strictTrueSamples) {
      expect(
        parseEnvBoolean(sample, {
          defaultWhenEmpty: false,
          trueValues: ["true"],
          caseInsensitive: false,
          defaultWhenUnknown: false,
        }),
        sample,
      ).toBe(legacyStrictTrue(sample));
    }
  });

  it("matches legacy strict 1 (Google admin login)", () => {
    for (const sample of strictOneSamples) {
      expect(
        parseEnvBoolean(sample, {
          defaultWhenEmpty: false,
          trueValues: ["1"],
          caseInsensitive: false,
          defaultWhenUnknown: false,
        }),
        sample,
      ).toBe(legacyStrictOne(sample));
    }
  });

  it("CSDD B2B opt-out matches legacy regex", () => {
    for (const sample of [...optOutSamples, "on", "yes"]) {
      const legacy = !/^(0|false|no|off)$/i.test((sample ?? "").trim());
      expect(parseEnvBooleanOptOut(sample), sample).toBe(legacy);
    }
  });
});