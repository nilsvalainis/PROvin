import { describe, expect, it } from "vitest";
import { partnerLoginFailureResponse } from "@/lib/partner-login-response";

describe("partner login atbilde", () => {
  it("invalid un unverified abiem 401 un invalid_credentials", () => {
    const invalid = partnerLoginFailureResponse("invalid");
    const unverified = partnerLoginFailureResponse("unverified");
    expect(invalid.status).toBe(401);
    expect(unverified.status).toBe(401);
    expect(invalid.body.error).toBe("invalid_credentials");
    expect(unverified.body.error).toBe("invalid_credentials");
  });

  it("emailVerificationRequired tikai pareizai parolei, bet neverificētam kontam", () => {
    expect(partnerLoginFailureResponse("invalid").body.emailVerificationRequired).toBeUndefined();
    expect(partnerLoginFailureResponse("unverified").body.emailVerificationRequired).toBe(true);
  });
});