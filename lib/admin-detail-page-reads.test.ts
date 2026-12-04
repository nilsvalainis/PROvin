import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const counts = { order: 0, car: 0, pas: 0, scan: 0, pd: 0, fresh: 0 };

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    cache<T extends (...args: never[]) => unknown>(fn: T): T {
      const hits = new Map<string, unknown>();
      const wrapped = (...args: never[]): unknown => {
        const key = JSON.stringify(args);
        if (!hits.has(key)) hits.set(key, (fn as (...a: never[]) => unknown)(...args));
        return hits.get(key);
      };
      return wrapped as unknown as T;
    },
  };
});

vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(async (id: string) => {
    counts.order += 1;
    return { id };
  }),
}));

vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksV2Car: vi.fn(async (id: string) => {
    counts.car += 1;
    return { id };
  }),
}));

vi.mock("@/lib/iriss-pasutijumi-store", () => ({
  readIrissPasutijums: vi.fn(async (id: string) => {
    counts.pas += 1;
    return { id };
  }),
}));

vi.mock("@/lib/iriss-scan-store", () => ({
  readIrissScanWithRetry: vi.fn(async (id: string) => {
    counts.scan += 1;
    return { id };
  }),
}));

vi.mock("@/lib/iriss-piedavajumi-store", () => ({
  readIrissPd: vi.fn(async (id: string) => {
    counts.pd += 1;
    return { id };
  }),
  readIrissPdFresh: vi.fn(async (id: string) => {
    counts.fresh += 1;
    return { id };
  }),
}));

function metadataSource(src: string): string {
  const start = src.indexOf("export async function generateMetadata");
  const end = src.indexOf("\nexport ", start + 1);
  return src.slice(start, end === -1 ? undefined : end);
}

describe("admin detaļu lasīšana vienreiz pieprasījumā", () => {
  it("divi izsaukumi ar to pašu id lasa krātuvi vienreiz", async () => {
    const {
      readAutoparksV2CarForPage,
      readIrissPasutijumsForPage,
      readIrissPdForMetadata,
      readIrissScanForPage,
      readOrderDetailForPage,
    } = await import("@/lib/admin-detail-page-reads");
    await Promise.all([readOrderDetailForPage("cs_a"), readOrderDetailForPage("cs_a")]);
    await readOrderDetailForPage("cs_b");
    await Promise.all([readAutoparksV2CarForPage("car_a"), readAutoparksV2CarForPage("car_a")]);
    await Promise.all([readIrissPasutijumsForPage("ord_a"), readIrissPasutijumsForPage("ord_a")]);
    await Promise.all([readIrissScanForPage("scan_a"), readIrissScanForPage("scan_a")]);
    await Promise.all([readIrissPdForMetadata("pd_a"), readIrissPdForMetadata("pd_a")]);
    expect(counts).toEqual({ order: 2, car: 1, pas: 1, scan: 1, pd: 1, fresh: 0 });
  });

  it("piedāvājuma metadati neizsauc mutējošo readIrissPdFresh, lapa to sauc vienreiz", () => {
    const src = readFileSync(new URL("../app/admin/iriss/piedavajumi/[id]/page.tsx", import.meta.url), "utf8");
    const meta = metadataSource(src);
    expect(meta).not.toContain("readIrissPdFresh");
    expect(meta).toContain("readIrissPdForMetadata");
    const body = src.slice(src.indexOf("export default"));
    expect(body.match(/readIrissPdFresh\(/g)).toHaveLength(1);
  });
});
