/**
 * Partnera login HTTP atbilde (tīra loģika, bez server-only).
 */

export type PartnerLoginAuthError = "invalid" | "unverified";

export type PartnerLoginJsonBody = {
  error: "invalid_credentials";
  emailVerificationRequired?: true;
};

export function partnerLoginFailureResponse(
  authError: PartnerLoginAuthError,
): { status: number; body: PartnerLoginJsonBody } {
  if (authError === "unverified") {
    return {
      status: 401,
      body: { error: "invalid_credentials", emailVerificationRequired: true },
    };
  }
  return { status: 401, body: { error: "invalid_credentials" } };
}