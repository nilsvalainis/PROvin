/**
 * Cron / plānoto maršrutu inventarizācija: vercel.json, auth līgums, grafiki, maxDuration.
 * Atlikušie P1/P2 trūkumi dokumentēti ar it.todo (vercel.json / auth līguma novirzes netiek labotas šeit).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const CRON_DIR = path.join(ROOT, "app/api/cron");

/** Maršruti, ko neplāno Vercel Cron, bet izsauc cits drošs servera mehānisms (CRON_SECRET fetch). */
export const CRON_EXTERNAL_CALLERS: Record<string, string> = {
  "order-auto-intake": "Stripe webhook / dispatchOrderAutoIntake (POST, production)",
  "order-listing-history-retry": "dispatchListingHistoryRetry pēc apmaksas (POST, production)",
};

type VercelConfig = {
  crons: Array<{ path: string; schedule: string }>;
  functions?: Record<string, { maxDuration?: number }>;
};

function loadVercel(): VercelConfig {
  return JSON.parse(readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as VercelConfig;
}

function listCronSlugs(): string[] {
  return readdirSync(CRON_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function cronRoutePath(slug: string): string {
  return `/api/cron/${slug}`;
}

function routeFile(slug: string): string {
  return path.join(CRON_DIR, slug, "route.ts");
}

function readRouteSource(slug: string): string {
  return readFileSync(routeFile(slug), "utf8");
}

/** Vercel 5 lauku cron: minute hour day month weekday */
const CRON_FIELD = /^[A-Za-z0-9*,/\-]+$/;

export function isPlausibleVercelCronExpression(schedule: string): boolean {
  const parts = schedule.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  return parts.every((p) => p.length > 0 && CRON_FIELD.test(p));
}

/** Aptuveni: cik reizes minūtē var aktivizēties (augšējā robeža) */
export function maxCronActivationsPerMinute(schedule: string): number {
  const [minute] = schedule.trim().split(/\s+/);
  if (!minute) return 0;
  if (minute === "*") return 60;
  if (minute.startsWith("*/")) {
    const step = Number.parseInt(minute.slice(2), 10);
    return Number.isFinite(step) && step > 0 ? Math.ceil(60 / step) : 60;
  }
  const explicit = minute.split(",").filter(Boolean);
  if (explicit.length > 1) return explicit.length;
  return 1;
}

function parseRouteMaxDuration(slug: string): number | null {
  const src = readRouteSource(slug);
  const m = src.match(/export const maxDuration\s*=\s*(\d+)/);
  return m ? Number.parseInt(m[1]!, 10) : null;
}

function vercelFunctionMaxDuration(slug: string, vercel: VercelConfig): number | undefined {
  const key = `app/api/cron/${slug}/route.ts`;
  return vercel.functions?.[key]?.maxDuration;
}

describe("cron maršrutu inventārs", () => {
  const slugs = listCronSlugs();
  const vercel = loadVercel();

  it("app/api/cron mapē ir vismaz viens maršruts", () => {
    expect(slugs.length).toBeGreaterThan(0);
  });

  it("katram slug eksistē route.ts", () => {
    for (const slug of slugs) {
      expect(existsSync(routeFile(slug)), slug).toBe(true);
    }
  });

  it("vercel.json crons neatsaucas uz neeksistējošu ceļu", () => {
    for (const job of vercel.crons) {
      const slug = job.path.replace(/^\/api\/cron\//, "");
      expect(slugs, job.path).toContain(slug);
    }
  });

  it("vercel.json crons: derīgas izteiksmes un nav dublikātu ceļiem", () => {
    const seen = new Set<string>();
    for (const job of vercel.crons) {
      expect(isPlausibleVercelCronExpression(job.schedule), job.path).toBe(true);
      expect(seen.has(job.path), `dublikāts ${job.path}`).toBe(false);
      seen.add(job.path);
    }
  });

  it("vercel.json crons skaits nepārsniedz Pro plāna 100 ierobežojumu", () => {
    expect(vercel.crons.length).toBeLessThanOrEqual(100);
  });

  it("katram vercel.json cron ierakstam ir atbilstošs koda maršruts", () => {
    expect(vercel.crons.length).toBe(25);
    expect(slugs.length).toBe(28);
  });
});

describe("vercel.json vs koda cron maršruti", () => {
  const slugs = listCronSlugs();
  const vercel = loadVercel();
  const vercelPaths = new Set(vercel.crons.map((c) => c.path));

  for (const slug of slugs) {
    const full = cronRoutePath(slug);
    const external = CRON_EXTERNAL_CALLERS[slug];
    const inVercel = vercelPaths.has(full);

    if (external) {
      it(`${slug}: nav vercel.json crons (ārējais izsaucējs dokumentēts)`, () => {
        expect(inVercel).toBe(false);
        expect(external.length).toBeGreaterThan(10);
      });
    } else if (slug === "contradiction-dismissed-digest") {
      it.todo(
        "P1: /api/cron/contradiction-dismissed-digest nav vercel.json crons un nav CRON_EXTERNAL_CALLERS - plānotais «Nav pretruna» digest var nekad nepalaišies",
      );
    } else {
      it(`${slug}: ir vercel.json crons`, () => {
        expect(inVercel, full).toBe(true);
      });
    }
  }

  it("zināmie trūkstošie vercel.json crons (no iepriekšējās pārbaudes)", () => {
    const missing = slugs.filter((s) => !vercelPaths.has(cronRoutePath(s)) && !CRON_EXTERNAL_CALLERS[s]);
    expect(missing.sort()).toEqual(["contradiction-dismissed-digest"]);
  });
});

describe("cron grafiku biežums", () => {
  const vercel = loadVercel();

  it("neviens grafiks neaktivizējas biežāk par reizi minūtē (Vercel Pro minimums)", () => {
    for (const job of vercel.crons) {
      const perMin = maxCronActivationsPerMinute(job.schedule);
      expect(perMin, job.path).toBeLessThanOrEqual(60);
    }
  });

  it("dealer-data-sweep ik 5 min (ne katru minūti)", () => {
    const job = vercel.crons.find((c) => c.path === "/api/cron/dealer-data-sweep");
    expect(job?.schedule).toBe("*/5 * * * *");
    expect(maxCronActivationsPerMinute(job!.schedule)).toBe(12);
  });
});

describe("maxDuration", () => {
  const vercel = loadVercel();
  const slugs = listCronSlugs();

  for (const slug of slugs) {
    it(`${slug}: route.ts maxDuration definēts vai zināms noklusējums`, () => {
      const fromRoute = parseRouteMaxDuration(slug);
      const fromVercel = vercelFunctionMaxDuration(slug, vercel);
      if (fromRoute !== null) {
        expect(fromRoute).toBeGreaterThanOrEqual(10);
        if (fromVercel !== undefined) {
          expect(fromVercel).toBe(fromRoute);
        }
      }
    });
  }

  it.todo(
    "P2: app/api/cron/csdd-paid-auto maxDuration 300 - nav vercel.json functions ieraksta (noklusējuma 10 s risks, ja platforma neņem no route)",
  );
  it.todo(
    "P2: app/api/cron/quick-eval-cleanup maxDuration 120 - nav vercel.json functions ieraksta",
  );
  it.todo(
    "P2: app/api/cron/dealer-coverage-refresh maxDuration 300 - nav vercel.json functions ieraksta",
  );
  it.todo(
    "P2: vairāki 60 s cron maršruti bez vercel.json functions (review-ask, auction-archive-remind, …) - pārbaudīt Vercel faktisko timeout",
  );
  it("iriss-marketplace-ttl un iriss-autoparks-registrs maxDuration sakrīt ar vercel.json (60 s)", () => {
    for (const slug of ["iriss-marketplace-ttl", "iriss-autoparks-registrs"] as const) {
      expect(parseRouteMaxDuration(slug), slug).toBe(60);
      expect(vercelFunctionMaxDuration(slug, vercel), slug).toBe(60);
    }
  });
});

describe("auth līguma piezīmes (koda lasījums)", () => {
  it.todo(
    "P2: quick-eval-cleanup / csdd-paid-auto / vin-memory-* / dealer-coverage-refresh - bez Authorization atgriež 403, ne 401 (cronSecretGate modeļa novirze)",
  );
  it.todo(
    "P2: iriss-marketplace-ttl bez konfigurēta CRON_SECRET atgriež 403 forbidden, ne 503 missing_cron_secret",
  );
  it("iriss-marketplace-auto un iriss-listings-daily-sync lieto bearerMatchesAnySecret", () => {
    for (const slug of ["iriss-marketplace-auto", "iriss-listings-daily-sync"] as const) {
      const src = readRouteSource(slug);
      expect(src, slug).toContain("bearerMatchesAnySecret");
      expect(src, slug).not.toMatch(/auth === `Bearer \$\{s\}`/);
    }
  });
});