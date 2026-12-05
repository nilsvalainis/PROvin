import { describe, expect, it } from "vitest";

/**
 * Zināmie trūkumi (netiek laboti šajā PR). Ja pievieno jaunu ierakstu, palielini skaitu - CI krīt.
 */
export const IMAGE_FILE_PROXY_KNOWN_DEBT_COUNT = 4;

type KnownDebt = { priority: "P1" | "P2"; summary: string };

export const IMAGE_FILE_PROXY_KNOWN_DEBT: readonly KnownDebt[] = [
  {
    priority: "P1",
    summary:
      "IRISS piedāvājuma loadIrissPdPhoto: isFetchableIrissPdPhotoUrl atļauj jebkuru publisku HTTPS hostu (ne tikai izsoļu CDN) - servera līmeņa starpniekserveris un Vercel egress izmaksas.",
  },
  {
    priority: "P1",
    summary:
      "iriss-pasutijumi-store fetchRemoteOfferImage: jebkurš https blobUrl bez hostu allowlist; Content-Type, kas nav image/*, tiek saglabāts kā image/jpeg (iespējams HTML ar nepareizu virkni).",
  },
  {
    priority: "P2",
    summary:
      "TheCarApi uzticamās saites (isSafeThecarapiImageUrl): jebkurš publisks HTTPS hosts bez izsoļu allowlist, ja URL nāk no auction-images atbildes.",
  },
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
    expect(IMAGE_FILE_PROXY_KNOWN_DEBT.filter((d) => d.priority === "P1").length).toBe(2);
  });
});