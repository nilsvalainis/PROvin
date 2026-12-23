/**
 * Tīra e2e vide: NEKAD nepārņem process.env (mākoņa vidē ir īstas Dropbox/Stripe/Blob atslēgas).
 * Tikai PATH/HOME + starpniekserveris npm/Next vajadzībām (bez atslēgām) + izdomātas vērtības.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const APP_PORT = Number(process.env.E2E_APP_PORT || 4600);
export const FAKE_HTTP_PORT = Number(process.env.E2E_FAKE_HTTP_PORT || 4510);
export const FAKE_SMTP_PORT = Number(process.env.E2E_FAKE_SMTP_PORT || 4525);
export const ADMIN_USER = "e2e-admin";
export const ADMIN_PASS = "e2e-fake-password-1";
export const BLOCKED_LOG = "/tmp/provin-e2e-blocked.log";

export function cleanEnv(extra = {}) {
  const env = {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: "/tmp/e2e-home",
    NEXT_TELEMETRY_DISABLED: "1",
    CI: "1",
    // Izdomātas vērtības (nekāda saistība ar īstām sistēmām).
    ADMIN_SECRET: "e2e-fake-admin-secret-0123456789",
    ADMIN_USERNAME: ADMIN_USER,
    ADMIN_PASSWORD: ADMIN_PASS,
    B2B_PARTNER_SESSION_SECRET: "e2e-fake-partner-secret-0123456789",
    THANKS_SESSION_SECRET: "e2e-fake-thanks-secret-0123456789",
    STRIPE_SECRET_KEY: "sk_test_e2e_fake_0000000000",
    STRIPE_WEBHOOK_SECRET: "whsec_e2e_fake",
    NEXT_PUBLIC_SITE_URL: `http://localhost:${APP_PORT}`,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(FAKE_SMTP_PORT),
    SMTP_USER: "e2e@example.test",
    SMTP_PASS: "e2e-fake",
    SMTP_FROM: "PROVIN.LV <e2e@example.test>",
    ADMIN_NOTIFY_EMAIL: "e2e-notify@example.test",
    NEXT_PUBLIC_COMPANY_LEGAL_NAME: "E2E Test SIA",
    NEXT_PUBLIC_COMPANY_REG_NO: "40000000000",
    NEXT_PUBLIC_COMPANY_LEGAL_ADDRESS: "Testa iela 1, Riga, LV-1000",
    E2E_FAKE_HTTP_PORT: String(FAKE_HTTP_PORT),
    E2E_BLOCKED_LOG: BLOCKED_LOG,
    NODE_OPTIONS: `--require ${path.join(ROOT, "e2e/support/preload.cjs")}`,
    ...extra,
  };
  return env;
}
