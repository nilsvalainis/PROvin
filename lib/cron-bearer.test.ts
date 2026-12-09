import { describe, expect, it } from "vitest";
import { bearerMatchesAnySecret, cronSecretGate } from "./cron-bearer";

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

describe("cronSecretGate", () => {
  it("503 bez noslēpuma, 401 bez Authorization, 403 neatbilstība", () => {
    expect(cronSecretGate("Bearer x", ["", undefined])).toMatchObject({ ok: false, status: 503 });
    expect(cronSecretGate(null, ["cron-secret-16chars"])).toMatchObject({ ok: false, status: 401 });
    expect(cronSecretGate("Bearer nope", ["cron-secret-16chars"])).toMatchObject({ ok: false, status: 403 });
    expect(cronSecretGate("Bearer cron-secret-16chars", ["cron-secret-16chars"])).toEqual({ ok: true });
  });
});
