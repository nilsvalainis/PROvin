import { readFileSync } from "fs";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CORS_KNOWN_DEBTS,
  CORS_KNOWN_DEBT_COUNT,
  assertKnownDebtCounts,
} from "@/lib/security-audit/known-debt";
import { CORS_TOUCHPOINTS, EVIL_ORIGIN } from "@/lib/security-audit/cors-inventory";
import { decideAdminApiGate, decidePartnerApiCsrf, isAdminApiWebhookOrCronPath } from "@/lib/admin-api-gate";

const REPO = join(__dirname, "../..");

describe("CORS known debt reģistrs", () => {
  it("CORS_KNOWN_DEBT_COUNT sakrīt ar reģistru", () => {
    assertKnownDebtCounts();
    expect(CORS_KNOWN_DEBTS.length).toBe(CORS_KNOWN_DEBT_COUNT);
  });
});

describe("CORS inventārs (statisks)", () => {
  it("touchpoint faili eksistē un nesatur Access-Control-Allow-Origin *", () => {
    const uniquePaths = [...new Set(CORS_TOUCHPOINTS.map((t) => t.path))];
    for (const rel of uniquePaths) {
      const abs = join(REPO, rel);
      const text = readFileSync(abs, "utf8");
      expect(text).not.toMatch(/Access-Control-Allow-Origin\s*[:=]\s*["']\*["']/i);
      expect(text).not.toMatch(/Access-Control-Allow-Credentials\s*[:=]\s*["']?true/i);
    }
  });

  it("nevienam touchpoint nav atzīmēts cross-origin ACAO režīms", () => {
    expect(CORS_TOUCHPOINTS.some((t) => t.allowsCrossOriginBrowser === true)).toBe(false);
  });
});

function gateRequest(opts: {
  path: string;
  method: string;
  origin?: string;
  secFetchSite?: string;
}) {
  const headers = new Headers({
    host: "www.provin.lv",
    "x-forwarded-proto": "https",
  });
  if (opts.origin) headers.set("origin", opts.origin);
  if (opts.secFetchSite) headers.set("sec-fetch-site", opts.secFetchSite);
  return {
    nextUrl: { pathname: opts.path },
    method: opts.method,
    headers,
    cookies: { get: () => undefined },
  };
}

describe("middleware CSRF / Origin (Request mock, ļaunprātīgs Origin)", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_SECRET", "test-admin-secret-0123456789");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("admin POST bez sesijas ar evil Origin -> unauthorized vai forbidden_origin", async () => {
    const decision = await decideAdminApiGate(
      gateRequest({ path: "/api/admin/badges", method: "POST", origin: EVIL_ORIGIN }),
    );
    expect(["unauthorized", "forbidden_origin"]).toContain(decision.action);
  });

  it("partner POST ar evil Origin -> forbidden_origin", () => {
    const headers = new Headers({ host: "www.provin.lv", origin: EVIL_ORIGIN });
    expect(decidePartnerApiCsrf({ method: "POST", headers })).toBe("forbidden_origin");
  });

  it("partner POST ar www.provin.lv Origin -> next", () => {
    const headers = new Headers({ host: "www.provin.lv", origin: "https://www.provin.lv" });
    expect(decidePartnerApiCsrf({ method: "POST", headers })).toBe("next");
  });

  it("OPTIONS ar evil Origin uz admin login -> forbidden_origin", async () => {
    const decision = await decideAdminApiGate(
      gateRequest({ path: "/api/admin/login", method: "OPTIONS", origin: EVIL_ORIGIN }),
    );
    expect(decision.action).toBe("forbidden_origin");
  });

  it("OPTIONS bez Origin uz admin login -> next", async () => {
    const decision = await decideAdminApiGate(
      gateRequest({ path: "/api/admin/login", method: "OPTIONS" }),
    );
    expect(decision.action).toBe("next");
  });

  it("rezerves webhook ar evil Origin -> forbidden_origin; bez Origin -> next", async () => {
    expect(isAdminApiWebhookOrCronPath("/api/admin/webhooks/stripe")).toBe(true);
    expect(
      (
        await decideAdminApiGate(
          gateRequest({ path: "/api/admin/webhooks/stripe", method: "POST", origin: EVIL_ORIGIN }),
        )
      ).action,
    ).toBe("forbidden_origin");
    expect(
      (await decideAdminApiGate(gateRequest({ path: "/api/admin/webhooks/stripe", method: "POST" }))).action,
    ).toBe("next");
  });
});

describe("CORS preflight / metodes (tīra loģika)", () => {
  it("ļaunprātīgs Origin netiek atspoguļots kā ACAO (kodā nav ACAO atbildes)", () => {
    const samples = CORS_TOUCHPOINTS.map((t) => readFileSync(join(REPO, t.path), "utf8")).join("\n");
    expect(samples).not.toMatch(/headers\.set\s*\(\s*["']Access-Control-Allow-Origin["']/i);
    expect(samples).not.toMatch(/["']Access-Control-Allow-Origin["']\s*:/i);
  });
});