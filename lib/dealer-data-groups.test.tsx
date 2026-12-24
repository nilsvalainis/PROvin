import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type MakeYear = { make: string | null; year: number | null };
const resolveDealerMakeYear = vi.fn<(id: string, vin: string) => Promise<MakeYear>>(async () => ({ make: "Ford", year: 2015 }));
vi.mock("@/lib/dealer-coverage-store", () => ({ resolveDealerMakeYear: (id: string, vin: string) => resolveDealerMakeYear(id, vin) }));

import { AdminDealerDataGroupsCard } from "@/components/admin/AdminDealerDataGroupsCard";
import {
  buildDealerDataGroups,
  dealerDataGroupLabel,
  dealerOutcomeOfJob,
  parseDealerOutcomeIndex,
  topNoDataGroups,
  type DealerOutcome,
} from "@/lib/dealer-data-groups";
import { refreshDealerOutcomeIndex } from "@/lib/dealer-data-groups-load";
import { renderText } from "@/lib/test-render";

const NOW = Date.parse("2026-12-21T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const entry = (make: string | null, year: number | null, r: DealerOutcome, daysAgo = 10) => ({
  at: new Date(NOW - daysAgo * DAY).toISOString(),
  make,
  year,
  r,
});
const many = (n: number, ...a: Parameters<typeof entry>) => Array.from({ length: n }, () => entry(...a));

describe("buildDealerDataGroups", () => {
  it("skaita pa markai un gada posmam; nepabeigtos un vecākus par 90 dienām neskaita", () => {
    const groups = buildDealerDataGroups(
      [entry("BMW", 2014, "data"), entry("BMW", 2016, "none"), entry("BMW", 2018, "data"), entry("BMW", 2014, "open"), entry("BMW", 2014, "none", 91)],
      NOW,
    );
    expect(groups.map((g) => [dealerDataGroupLabel(g), g.withData, g.noData])).toEqual([
      ["BMW 2013-2016", 1, 1],
      ["BMW 2017-2019", 1, 0],
    ]);
  });

  it("iezīmē tikai 5+ gadījumus un virs 80 % (tieši 80 % vēl nav)", () => {
    const flagged = (none: number, data: number) =>
      buildDealerDataGroups([...many(none, "Ford", 2015, "none"), ...many(data, "Ford", 2015, "data")], NOW)[0]!.flagged;
    expect(flagged(4, 0)).toBe(false);
    expect(flagged(5, 0)).toBe(true);
    expect(flagged(4, 1)).toBe(false);
    expect(flagged(5, 1)).toBe(true);
  });

  it("nezināmu marku vai gadu neiezīmē un nerāda e-pasta trijniekā", () => {
    const groups = buildDealerDataGroups([...many(6, null, 2015, "none"), ...many(6, "Ford", null, "none"), entry("Kia", 2015, "none")], NOW);
    expect(groups.some((g) => g.flagged)).toBe(false);
    expect(topNoDataGroups(groups).map(dealerDataGroupLabel)).toEqual(["Kia 2013-2016"]);
  });

  it("tehniska kļūda un «Nav VIN» nav «datu nav»", () => {
    expect(dealerOutcomeOfJob({ status: "no_data" })).toBe("none");
    expect(dealerOutcomeOfJob({ status: "done" })).toBe("data");
    expect(dealerOutcomeOfJob({ status: "failed", error: "vin_decode:x" })).toBe("data");
    expect(dealerOutcomeOfJob({ status: "failed", error: "http_500" })).toBe("open");
    expect(dealerOutcomeOfJob({ status: "no_vin" })).toBe("open");
  });

  it("bojāts indekss = tukšs, nevis kļūda", () => {
    expect(parseDealerOutcomeIndex({ v: 1, entries: { a: { v: 1 }, b: null } }).entries).toEqual({});
    expect(parseDealerOutcomeIndex("x").entries).toEqual({});
  });
});

describe("AdminDealerDataGroupsCard", () => {
  it("rāda tabulu, iezīmi un cik darbu vēl nav ieskaitīti", () => {
    const text = renderText(<AdminDealerDataGroupsCard groups={buildDealerDataGroups(many(5, "Ford", 2015, "none"), NOW)} pending={3} />);
    expect(text).toContain("Ford 2013-2016 Datu gandrīz nav 0 5 100 %");
    expect(text).toContain("Vēl nav ieskaitīti 3 darbi");
  });
  it("lasīšanas kļūda nav «darbu nav»", () => {
    expect(renderText(<AdminDealerDataGroupsCard groups={null} pending={0} />)).toContain("neizdevās nolasīt");
    expect(renderText(<AdminDealerDataGroupsCard groups={[]} pending={0} />)).toContain("darbu nav");
  });
});

describe("refreshDealerOutcomeIndex", () => {
  let dir: string;
  const writeJob = (id: string, status: string, extra: Record<string, unknown> = {}) =>
    fs.writeFile(
      path.join(dir, `${id}.json`),
      JSON.stringify({ sessionId: id, vin: "WF0AAAAAAAA000001", status, attempts: 1, createdAt: new Date().toISOString(), updatedAt: "", ...extra }),
    );

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "dealer-groups-"));
    vi.stubEnv("DEALER_DATA_JOB_DIR", dir);
    resolveDealerMakeYear.mockClear();
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("otrreiz lasa tikai mainītos; marku nemeklē atkārtoti; VIN indeksā nav", async () => {
    await writeJob("cs_a", "done");
    await writeJob("cs_b", "running");
    const first = await refreshDealerOutcomeIndex();
    expect(first.entries.cs_a).toMatchObject({ make: "Ford", year: 2015, r: "data" });
    expect(first.entries.cs_b).toMatchObject({ r: "open" });
    expect(resolveDealerMakeYear).toHaveBeenCalledTimes(1);

    await refreshDealerOutcomeIndex();
    expect(resolveDealerMakeYear).toHaveBeenCalledTimes(1);

    await writeJob("cs_a", "no_data", { refund: { at: "2026-12-01T00:00:00Z", amountCents: 2499, stripeRefundId: "re_x", by: "t", reason: "no_data" } });
    const third = await refreshDealerOutcomeIndex();
    expect(third.entries.cs_a).toMatchObject({ make: "Ford", r: "none", refunded: true });
    expect(resolveDealerMakeYear).toHaveBeenCalledTimes(1);
    expect(await fs.readFile(path.join(dir, "_outcome-index.json"), "utf8")).not.toContain("WF0AAAAAAAA000001");
  });

  it("vienā reizē nolasa ne vairāk par limitu un pasaka, cik palicis", async () => {
    for (const id of ["cs_1", "cs_2", "cs_3"]) await writeJob(id, "done");
    expect((await refreshDealerOutcomeIndex(Date.now(), 2)).pending).toBe(1);
    const rest = await refreshDealerOutcomeIndex(Date.now(), 2);
    expect(rest.pending).toBe(0);
    expect(Object.keys(rest.entries)).toHaveLength(3);
  });
});
