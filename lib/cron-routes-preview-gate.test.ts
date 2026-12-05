import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const REPO = path.join(import.meta.dirname, "..");
const CRON_ROOT = path.join(REPO, "app/api/cron");
const AUTH = "Bearer test-cron-secret";

function listCronRouteDirs(): string[] {
  return readdirSync(CRON_ROOT)
    .filter((name) => statSync(path.join(CRON_ROOT, name)).isDirectory())
    .sort();
}

async function importCronRoute(slug: string) {
  return import(`@/app/api/cron/${slug}/route`);
}

describe("cron maršruti production vidē", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("review-ask: production ar derīgu Bearer neizlaiž skipped non-production", async () => {
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    vi.stubEnv("VERCEL_ENV", "production");
    const runReviewAskCron = vi.fn(async () => ({ ok: true, sent: 0 }));
    vi.doMock("@/lib/review-ask-cron", () => ({ runReviewAskCron }));
    const { GET } = await import("@/app/api/cron/review-ask/route");
    const res = await GET(
      new Request("http://localhost/api/cron/review-ask", {
        headers: { authorization: "Bearer test-cron-secret" },
      }),
    );
    const body = (await res.json()) as { skipped?: string };
    expect(body.skipped).not.toBe("non-production");
    expect(runReviewAskCron).toHaveBeenCalledOnce();
    vi.doUnmock("@/lib/review-ask-cron");
  });
});

describe("cron maršruti preview vidē", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  for (const slug of listCronRouteDirs()) {
    it(`${slug}: autentificēts preview atgriež skipped non-production`, async () => {
      vi.stubEnv("CRON_SECRET", "test-cron-secret");
      vi.stubEnv("ADMIN_DRAFT_BACKUP_CRON_SECRET", "backup-secret");
      vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "iriss-secret");
      vi.stubEnv("ADMIN_DEALER_DATA_CRON_SECRET", "dealer-secret");
      vi.stubEnv("VERCEL_ENV", "preview");

      const mod = await importCronRoute(slug);
      const handler = (mod.POST ?? mod.GET) as (req: Request) => Promise<Response>;
      const method = mod.POST ? "POST" : "GET";
      const res = await handler(
        new Request(`http://localhost/api/cron/${slug}`, {
          method,
          headers:
            method === "POST"
              ? { authorization: AUTH, "content-type": "application/json" }
              : { authorization: AUTH },
          body: method === "POST" ? "{}" : undefined,
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { skipped?: string };
      expect(body.skipped).toBe("non-production");
    });
  }
});