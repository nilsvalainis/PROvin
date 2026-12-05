/**
 * AUDITS: ārējo integrāciju slēdži - esošās uzvedības regression (mock env).
 * Nav tīkla, nav īstu API izsaukumu.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { IntegrationEnv } from "@/lib/integration-env-gates";
import { aiAllowsOrder } from "@/lib/admin-ai-access";
import { isTechRiskV2Enabled } from "@/lib/admin-ai-tech-pipeline-config";
import { isDemoOrdersEnabled } from "@/lib/admin-orders";
import { isAutodnaApiConfigured } from "@/lib/autodna-config";
import { hasCaptchaSolverKey } from "@/lib/captcha-solver";
import {
  csddPaidAutoB2bEnabled,
  csddPaidAutoEnabled,
  csddPaidAutoIsDemo,
} from "@/lib/csdd-paid-auto-logic";
import { isDropboxEnvConfigured } from "@/lib/dropbox-client";
import { readEcsddRelayConfig } from "@/lib/ecsdd-auto";
import { isSmtpConfigured } from "@/lib/email/send-transactional";
import { autoparksDropboxEnabled } from "@/lib/iriss-autoparks-files";
import { readLtabRelayConfig } from "@/lib/ltab-auto";
import { MARKETPLACE_RADAR_LOADS_ENABLED } from "@/lib/marketplace/radar-pause";
import {
  marketplaceLoadsDisabledReason,
  marketplaceLoadsEnabled,
} from "@/lib/marketplace/cost-caps";
import { runMarketplaceApifyActor } from "@/lib/marketplace/apify-client";
import { getOneautoApiConfig } from "@/lib/oneauto-api";
import { getOutvinConfig } from "@/lib/outvin-api";
import { blackFridayEnabledFromEnv } from "@/lib/promo/black-friday-checkout";
import { speckrApiConfigured } from "@/lib/speckr-api";
import { isMntRelayConfigured } from "@/lib/vin-sources/mnt-relay";
import { jojApiConfigured } from "@/lib/vin-scan/joj-api";
import {
  thecarapiAdminEnabled,
  thecarapiCallsAllowed,
  thecarapiConfigured,
  thecarapiVinScanEnabled,
} from "@/lib/vin-scan/thecarapi-flags";

/** Jāatbilst `it.todo` skaitam zemāk (zināmais parāds, nav fix šajā PR). */
export const KILL_SWITCH_KNOWN_DEBT_COUNT = 3;

const ENV_KEYS = [
  "AUTODNA_API_URL",
  "AUTODNA_EMAIL",
  "AUTODNA_API_KEY",
  "APIFY_TOKEN",
  "MARKETPLACE_LOADS_ENABLED",
  "VERCEL_ENV",
  "THECARAPI_API_KEY",
  "THECARAPI_ADMIN_ENABLED",
  "THECARAPI_VIN_SCAN_ENABLED",
  "CSDD_PAID_AUTO_ENABLED",
  "CSDD_PAID_AUTO_B2B_ENABLED",
  "ECSDD_RELAY_URL",
  "ECSDD_RELAY_TOKEN",
  "ECSDD_AUTO_ENABLED",
  "LTAB_RELAY_URL",
  "LTAB_RELAY_TOKEN",
  "LTAB_AUTO_ENABLED",
  "AI_DEMO_ONLY",
  "TECH_RISK_V2",
  "ADMIN_DEMO_ORDERS",
  "PROMO_BF_ENABLED",
  "SMTP_USER",
  "SMTP_PASS",
  "DROPBOX_ACCESS_TOKEN",
  "AUTOPARKS_DROPBOX",
  "ONEAUTO_API_KEY",
  "ONEAUTO_ENABLED",
  "OUTVIN_EMAIL",
  "OUTVIN_PASSWORD",
  "OUTVIN_ENABLED",
  "SPECKR_API_KEY",
  "SPECKR_ENABLED",
  "JOJ_API_KEY",
  "CAPSOLVER_API_KEY",
  "MNT_RELAY_URL",
  "MNT_RELAY_TOKEN",
] as const;

function snapshotEnv(): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) out[k] = process.env[k];
  return out;
}

describe("kill switches audit", () => {
  const saved = snapshotEnv();

  afterEach(() => {
    for (const k of ENV_KEYS) {
      const v = saved[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it("CSDD maksas auto: noklusējums izslēgts", () => {
    expect(csddPaidAutoEnabled({})).toBe(false);
    expect(csddPaidAutoEnabled({ CSDD_PAID_AUTO_ENABLED: "1" })).toBe(true);
  });

  it("CSDD maksas B2B avārijas slēdzis: tikai eksplicīts 0 izslēdz", () => {
    expect(csddPaidAutoB2bEnabled({})).toBe(true);
    expect(csddPaidAutoB2bEnabled({ CSDD_PAID_AUTO_B2B_ENABLED: "0" })).toBe(false);
  });

  it("CSDD maksas auto: Stripe testa un demo pasūtījumi netiek uzskatīti par maksas auto mērķi", () => {
    expect(csddPaidAutoIsDemo("cs_test_abc", { livemode: false })).toBe(true);
    expect(csddPaidAutoIsDemo("demo_order_zz999")).toBe(true);
    expect(csddPaidAutoIsDemo("cs_live_abc", { livemode: true })).toBe(false);
  });

  it("Marketplace: production tukšs slēdzis = ieslēgts; preview = izslēgts", () => {
    const prod: IntegrationEnv = { VERCEL_ENV: "production" };
    const preview: IntegrationEnv = { VERCEL_ENV: "preview" };
    expect(marketplaceLoadsEnabled(prod)).toBe(true);
    expect(marketplaceLoadsEnabled(preview)).toBe(false);
    expect(marketplaceLoadsDisabledReason(preview)).toMatch(/šajā vidē/);
    expect(marketplaceLoadsEnabled({ ...preview, MARKETPLACE_LOADS_ENABLED: "true" })).toBe(true);
    expect(marketplaceLoadsEnabled({ ...prod, MARKETPLACE_LOADS_ENABLED: "false" })).toBe(false);
  });

  it("Apify: bez token un ar izslēgtu ielādi nav actor izsaukuma", async () => {
    process.env.MARKETPLACE_LOADS_ENABLED = "false";
    delete process.env.APIFY_TOKEN;
    const off = await runMarketplaceApifyActor({
      actorId: "test~actor",
      payload: {},
      maxItems: 1,
      maxUsd: 0.5,
    });
    expect(off).toMatchObject({ ok: false, error: "loads_disabled", chargedUsd: 0 });

    delete process.env.MARKETPLACE_LOADS_ENABLED;
    process.env.VERCEL_ENV = "preview";
    const previewOff = await runMarketplaceApifyActor({
      actorId: "test~actor",
      payload: {},
      maxItems: 1,
      maxUsd: 0.5,
    });
    expect(previewOff).toMatchObject({ ok: false, error: "loads_env_disabled", chargedUsd: 0 });

    process.env.MARKETPLACE_LOADS_ENABLED = "true";
    process.env.VERCEL_ENV = "production";
    const noToken = await runMarketplaceApifyActor({
      actorId: "test~actor",
      payload: {},
      maxItems: 1,
      maxUsd: 0.5,
    });
    expect(noToken).toMatchObject({ ok: false, error: "token_missing", chargedUsd: 0 });
  });

  it("TheCarApi: atslēga bez ADMIN/VIN_SCAN flagiem neļauj maksas ceļu", () => {
    const env = { THECARAPI_API_KEY: "k".repeat(24) };
    expect(thecarapiConfigured(env)).toBe(true);
    expect(thecarapiAdminEnabled(env)).toBe(false);
    expect(thecarapiVinScanEnabled(env)).toBe(false);
    expect(thecarapiCallsAllowed(env)).toBe(false);
  });

  it("TheCarApi: abi flagi true nepieciešami atsevišķi ceļi", () => {
    const env = {
      THECARAPI_API_KEY: "k".repeat(24),
      THECARAPI_ADMIN_ENABLED: "true",
      THECARAPI_VIN_SCAN_ENABLED: "true",
    };
    expect(thecarapiAdminEnabled(env)).toBe(true);
    expect(thecarapiVinScanEnabled(env)).toBe(true);
    expect(thecarapiCallsAllowed(env)).toBe(true);
  });

  it("autoDNA: trūkst viena no trim - nav konfigurēts", () => {
    vi.stubEnv("AUTODNA_API_URL", "");
    vi.stubEnv("AUTODNA_EMAIL", "");
    vi.stubEnv("AUTODNA_API_KEY", "");
    expect(isAutodnaApiConfigured()).toBe(false);
    vi.stubEnv("AUTODNA_API_URL", "https://api-sandbox.autodna.pl/api/");
    vi.stubEnv("AUTODNA_EMAIL", "ops@example.com");
    vi.stubEnv("AUTODNA_API_KEY", "key");
    expect(isAutodnaApiConfigured()).toBe(true);
  });

  it("e.csdd un LTAB: auto noklusējums izslēgts, relejs prasa https + token ≥16", () => {
    const relay = {
      ECSDD_RELAY_URL: "https://relay.example/ecsdd",
      ECSDD_RELAY_TOKEN: "x".repeat(32),
      LTAB_RELAY_URL: "https://relay.example/ltab",
      LTAB_RELAY_TOKEN: "y".repeat(32),
    };
    expect(readEcsddRelayConfig(relay)?.autoEnabled).toBe(false);
    expect(readLtabRelayConfig(relay)?.autoEnabled).toBe(false);
    expect(readEcsddRelayConfig({ ...relay, ECSDD_AUTO_ENABLED: "1" })?.autoEnabled).toBe(true);
    expect(readEcsddRelayConfig({ ECSDD_RELAY_URL: "http://insecure", ECSDD_RELAY_TOKEN: "x".repeat(32) })).toBeNull();
  });

  it("JoJ: bez atslēgas nav konfigurēts", () => {
    expect(jojApiConfigured({})).toBe(false);
    expect(jojApiConfigured({ JOJ_API_KEY: "jk_test" })).toBe(true);
  });

  it("Speckr un OneAuto: preview prasa *_ENABLED=1; production ar atslēgu = ieslēgts", () => {
    const previewKey: IntegrationEnv = { SPECKR_API_KEY: "spk_live_x", VERCEL_ENV: "preview" };
    expect(speckrApiConfigured(previewKey)).toBe(false);
    expect(speckrApiConfigured({ ...previewKey, SPECKR_ENABLED: "1" })).toBe(true);
    expect(speckrApiConfigured({ ...previewKey, VERCEL_ENV: "production" })).toBe(true);

    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ONEAUTO_API_KEY", "oa_test");
    vi.stubEnv("ONEAUTO_ENABLED", "");
    expect(getOneautoApiConfig()).toBeNull();
    vi.stubEnv("ONEAUTO_ENABLED", "1");
    expect(getOneautoApiConfig()?.apiKey).toBe("oa_test");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ONEAUTO_ENABLED", "");
    expect(getOneautoApiConfig()?.apiKey).toBe("oa_test");
  });

  it("Outvin: preview bez OUTVIN_ENABLED nav konfigurēts", () => {
    const creds: IntegrationEnv = {
      OUTVIN_EMAIL: "ops@example.com",
      OUTVIN_PASSWORD: "secret",
      VERCEL_ENV: "preview",
    };
    expect(getOutvinConfig(creds)).toBeNull();
    expect(getOutvinConfig({ ...creds, OUTVIN_ENABLED: "true" })?.email).toBe("ops@example.com");
    expect(getOutvinConfig({ ...creds, VERCEL_ENV: "production" })?.email).toBe("ops@example.com");
  });

  it("AI_DEMO_ONLY ierobežo tikai DEMO pasūtījumus", () => {
    expect(aiAllowsOrder(false)).toBe(true);
    vi.stubEnv("AI_DEMO_ONLY", "1");
    expect(aiAllowsOrder(false)).toBe(false);
    expect(aiAllowsOrder(true)).toBe(true);
  });

  it("TECH_RISK_V2 un BF akcija: opt-in slēdži", () => {
    const emptyEnv = {} as NodeJS.ProcessEnv;
    expect(isTechRiskV2Enabled(emptyEnv)).toBe(false);
    expect(isTechRiskV2Enabled({ ...emptyEnv, TECH_RISK_V2: "1" })).toBe(true);
    expect(blackFridayEnabledFromEnv({})).toBe(false);
    expect(blackFridayEnabledFromEnv({ PROMO_BF_ENABLED: "1" })).toBe(true);
  });

  it("SMTP, Dropbox, CapSolver, mnt relejs: tukšs = izslēgts", () => {
    const emptyEnv = {} as NodeJS.ProcessEnv;
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");
    expect(isSmtpConfigured()).toBe(false);
    expect(isDropboxEnvConfigured(emptyEnv)).toBe(false);
    vi.stubEnv("CAPSOLVER_API_KEY", "");
    expect(hasCaptchaSolverKey()).toBe(false);
    expect(isMntRelayConfigured(emptyEnv)).toBe(false);
    expect(
      isMntRelayConfigured({ ...emptyEnv, MNT_RELAY_URL: "https://r/mnt", MNT_RELAY_TOKEN: "t" }),
    ).toBe(true);
  });

  it("AUTOPARKS_DROPBOX=off: slēdzis pat ja Dropbox token būtu", () => {
    const emptyEnv = {} as NodeJS.ProcessEnv;
    const tokenEnv = {
      ...emptyEnv,
      DROPBOX_ACCESS_TOKEN: "dropbox_test_token",
      AUTOPARKS_DROPBOX: "off",
    };
    expect(autoparksDropboxEnabled(tokenEnv)).toBe(false);
  });

  it("ADMIN_DEMO_ORDERS noklusējums ieslēgts; marketplace radars kodā izslēgts", () => {
    delete process.env.ADMIN_DEMO_ORDERS;
    expect(isDemoOrdersEnabled()).toBe(true);
    process.env.ADMIN_DEMO_ORDERS = "0";
    expect(isDemoOrdersEnabled()).toBe(false);
    expect(MARKETPLACE_RADAR_LOADS_ENABLED).toBe(false);
  });

  it("KILL_SWITCH_KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    expect(KILL_SWITCH_KNOWN_DEBT_COUNT).toBe(3);
  });
});

describe("kill switches known debt (lēmums Claude/Nils)", () => {
  it.todo("Vai vajag vienotu AI_ENABLED master slēdzi (šobrīd tikai AI_DEMO_ONLY=1 ierobežo DEMO)");
  it.todo("Stripe: vai vajag STRIPE_DISABLED=1 bez atslēgas dzēšanas (šobrīd tikai trūkstošs STRIPE_SECRET_KEY)");
  it.todo(
    "Vercel Preview env: operacionāla politika - atdalīt maksas atslēgas no Production (papildus koda slēdžiem)",
  );
});