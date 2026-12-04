import { describe, expect, it } from "vitest";

/**
 * Zināmie trūkumi (netiek laboti šajā PR). Ja pievieno jaunu ierakstu, palielini skaitu - CI krīt.
 */
export const IMAGE_FILE_PROXY_KNOWN_DEBT_COUNT = 1;

type KnownDebt = { priority: "P1" | "P2"; summary: string };

export const IMAGE_FILE_PROXY_KNOWN_DEBT: readonly KnownDebt[] = [
  {
    priority: "P2",
    summary:
      "next/image remotePatterns ar **.suffix: Vercel Image Optimization izmaksas, ja lietotājs/ienešana piespiež daudz optimizāciju uz atļautā izsoļu sufiksa domēna.",
  },
];

for (const debt of IMAGE_FILE_PROXY_KNOWN_DEBT) {
  it.todo(`[${debt.priority}] ${debt.summary}`);
}

describe("known-debt reģistrs", () => {
  it("zināmo trūkumu skaits atbilst fiksētajam skaitam (jauni trūkumi jāieraksta šeit)", () => {
    expect(IMAGE_FILE_PROXY_KNOWN_DEBT).toHaveLength(IMAGE_FILE_PROXY_KNOWN_DEBT_COUNT);
    expect(IMAGE_FILE_PROXY_KNOWN_DEBT.filter((d) => d.priority === "P1").length).toBe(0);
  });
});