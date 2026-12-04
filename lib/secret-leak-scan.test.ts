import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KNOWN_SECRET_LEAK_DEBT, KNOWN_SECRET_LEAK_DEBT_COUNT } from "@/lib/secret-leak-known-debt";
import {
  NEXT_PUBLIC_NAME_ALLOWLIST,
  collectSecretLeakFindings,
  isSecretEnvName,
  partitionFindings,
} from "@/lib/secret-leak-scan";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Viens pilns skens uz failu (CI bez 5s timeout). */
const FULL_REPO_FINDINGS = collectSecretLeakFindings(REPO_ROOT);

describe("isSecretEnvName", () => {
  it("atzīst servera noslēpumu nosaukumus, bet ne NEXT_PUBLIC_", () => {
    expect(isSecretEnvName("STRIPE_SECRET_KEY")).toBe(true);
    expect(isSecretEnvName("DROPBOX_ACCESS_TOKEN")).toBe(true);
    expect(isSecretEnvName("ADMIN_SECRET")).toBe(true);
    expect(isSecretEnvName("NEXT_PUBLIC_SITE_URL")).toBe(false);
    expect(isSecretEnvName("NODE_ENV")).toBe(false);
  });
});

describe("klienta robeža (fixtures)", () => {
  it("atklāj STRIPE_SECRET_KEY tranzitīvo importu no use client", () => {
    const findings = collectSecretLeakFindings(REPO_ROOT, {
      scanRoots: ["lib/__fixtures__/secret-leak-scan/client-env-leak"],
    });
    const hits = findings.filter((f) => f.rule === "client-boundary");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.detail.includes("STRIPE_SECRET_KEY") || h.detail.includes("env:STRIPE_SECRET_KEY"))).toBe(
      true,
    );
  });
});

describe("NEXT_PUBLIC allowlist", () => {
  it("pieļauj apzināti publiskās atslēgas ar KEY sufiksu", () => {
    expect(NEXT_PUBLIC_NAME_ALLOWLIST.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBeTruthy();
    expect(NEXT_PUBLIC_NAME_ALLOWLIST.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY).toBeTruthy();
    const bannedPublic = FULL_REPO_FINDINGS.filter((f) => f.rule === "next-public-name");
    for (const name of Object.keys(NEXT_PUBLIC_NAME_ALLOWLIST)) {
      expect(bannedPublic.some((f) => f.detail.startsWith(name))).toBe(false);
    }
  });
});

describe("servera noslēpumu noplūdes skeneris (PROVIN)", () => {
  const findings = FULL_REPO_FINDINGS;
  const { novel, stale } = partitionFindings(findings, KNOWN_SECRET_LEAK_DEBT);

  it("known-debt skaitlis atbilst sarakstam", () => {
    expect(KNOWN_SECRET_LEAK_DEBT_COUNT).toBe(KNOWN_SECRET_LEAK_DEBT.length);
  });

  it("nav jaunu trūkumu ārpus known-debt", () => {
    expect(novel, novel.map((f) => `${f.priority} ${f.file}: ${f.detail}`).join("\n")).toEqual([]);
  });

  it("known-debt ieraksti joprojām eksistē (izlabojot, jānoņem no saraksta)", () => {
    expect(stale, stale.map((f) => f.id).join("\n")).toEqual([]);
  });

  it("known-debt skaits nav mainījies negaidīti", () => {
    expect(findings.length).toBe(KNOWN_SECRET_LEAK_DEBT_COUNT);
  });
});

const SERVER_ONLY_DEBT_FILES = [
  "lib/admin-morning-summary-email.ts",
  "lib/cron-bearer.ts",
  "lib/marketplace/apify-client.ts",
  "lib/marketplace/providers/carapis.ts",
  "lib/meta-capi.ts",
  "lib/operator-order-auth.ts",
  "lib/pavadzimes-sync-secret.ts",
  "lib/stripe.ts",
  "lib/vin-sources/nummerplade.ts",
] as const;

describe("missing-server-only parāda (izlabots)", () => {
  const missingServerOnly = collectSecretLeakFindings(REPO_ROOT).filter((f) => f.rule === "missing-server-only");

  for (const file of SERVER_ONLY_DEBT_FILES) {
    it(`${file} nav skenera missing-server-only sarakstā`, () => {
      expect(missingServerOnly.filter((f) => f.file === file)).toEqual([]);
    });
  }
});