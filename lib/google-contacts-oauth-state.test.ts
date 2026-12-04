import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  resolveGoogleContactsOauthStateSecret,
  signGoogleContactsOauthState,
  verifyGoogleContactsOauthState,
} from "@/lib/google-contacts-oauth-state";
import { testEnv } from "@/lib/test-process-env";

const SECRET = "admin-secret-16chars";

describe("google-contacts-oauth-state", () => {
  it("tukšs vai īss ADMIN_SECRET -> neparaksta un neverificē", () => {
    const prodEmpty = testEnv({ NODE_ENV: "production", ADMIN_SECRET: "" });
    expect(resolveGoogleContactsOauthStateSecret(prodEmpty)).toBe("");
    expect(signGoogleContactsOauthState("abc123", prodEmpty)).toBeNull();
    expect(verifyGoogleContactsOauthState("a.b", "a.b", prodEmpty)).toBe(false);

    const prodShort = testEnv({ NODE_ENV: "production", ADMIN_SECRET: "short" });
    expect(resolveGoogleContactsOauthStateSecret(prodShort)).toBe("");
    expect(signGoogleContactsOauthState("abc123", prodShort)).toBeNull();
  });

  it("derīgs paraksts tikai ar konfigurētu ADMIN_SECRET", () => {
    const env = testEnv({ NODE_ENV: "production", ADMIN_SECRET: SECRET });
    const nonce = "0123456789abcdef";
    const state = signGoogleContactsOauthState(nonce, env);
    expect(state).toBeTruthy();
    expect(verifyGoogleContactsOauthState(state!, state!, env)).toBe(true);
    expect(verifyGoogleContactsOauthState(state!, "other", env)).toBe(false);

    const forged = `${nonce}.${createHmac("sha256", "dev").update(nonce).digest("hex")}`;
    expect(verifyGoogleContactsOauthState(forged, forged, env)).toBe(false);
  });
});