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
  it("fail closed bez konfigurēta noslēpuma", () => {
    expect(cronSecretGate("Bearer x", [undefined, ""])).toMatchObject({ ok: false, status: 503, error: "missing_cron_secret" });
  });
  it("prasa Authorization un pareizu Bearer", () => {
    expect(cronSecretGate(null, ["s3cret-value"])).toMatchObject({ ok: false, status: 401, error: "missing_authorization" });
    expect(cronSecretGate("Bearer nope", ["s3cret-value"])).toMatchObject({ ok: false, status: 403, error: "forbidden" });
    expect(cronSecretGate("Bearer s3cret-value", ["s3cret-value"])).toEqual({ ok: true });
  });
});
