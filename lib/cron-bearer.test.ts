import { describe, expect, it } from "vitest";
import { bearerMatchesAnySecret, cronSecretGate } from "./cron-bearer";

describe("cronSecretGate", () => {
  it("returns 503 when no secrets configured", () => {
    expect(cronSecretGate("Bearer x", [])).toEqual({ ok: false, status: 503, error: "missing_cron_secret" });
    expect(cronSecretGate("Bearer x", ["", undefined])).toEqual({ ok: false, status: 503, error: "missing_cron_secret" });
  });
  it("returns 401 without Authorization header", () => {
    expect(cronSecretGate(null, ["cron-test-secret"])).toEqual({
      ok: false,
      status: 401,
      error: "missing_authorization",
    });
    expect(cronSecretGate("", ["cron-test-secret"])).toEqual({
      ok: false,
      status: 401,
      error: "missing_authorization",
    });
  });
  it("returns 403 on wrong bearer and ok on match", () => {
    expect(cronSecretGate("Bearer wrong", ["cron-test-secret"])).toEqual({ ok: false, status: 403, error: "forbidden" });
    expect(cronSecretGate("Bearer cron-test-secret", ["cron-test-secret"])).toEqual({ ok: true });
  });
});

describe("bearerMatchesAnySecret", () => {
  it("matches any configured secret", () => {
    expect(bearerMatchesAnySecret("Bearer s3cret-value", ["other", "s3cret-value"])).toBe(true);
  });
  it("rejects wrong, missing and empty secrets", () => {
    expect(bearerMatchesAnySecret("Bearer nope", ["s3cret-value"])).toBe(false);
    expect(bearerMatchesAnySecret(null, ["s3cret-value"])).toBe(false);
    expect(bearerMatchesAnySecret("Bearer ", ["", undefined])).toBe(false);
    expect(bearerMatchesAnySecret("Bearer", [""])).toBe(false);
    expect(bearerMatchesAnySecret("s3cret-value", ["s3cret-value"])).toBe(false);
  });
});
