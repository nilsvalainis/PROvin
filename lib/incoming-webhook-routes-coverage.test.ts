import { describe, it } from "vitest";

/**
 * Reģistrs: repo nav atsevišķu ienākošo maršrutu (ārējā integrācija citur).
 * Ja maršruts parādās app/api, pievieno colocated route.test.ts.
 */
describe("ienākošo webhook/callback maršruti bez app/api implementācijas", () => {
  it.todo("P2: nav Meta/Facebook Lead Ads vai CAPI webhook maršruta (Meta notikumi iet caur Stripe + lib/meta-capi)", () => {});
  it.todo("P2: nav TikTok Ads webhook maršruta", () => {});
  it.todo("P2: nav Google Ads / GA4 Measurement Protocol ienākošā webhook maršruta", () => {});
  it.todo("P2: nav Resend vai SMTP inbound webhook maršruta (e-pasts: Google Apps Script -> pdf-inbox/login-code)", () => {});
});