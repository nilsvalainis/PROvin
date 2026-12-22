import { afterEach, describe, expect, it, vi } from "vitest";

const file = vi.hoisted(() => ({ contentType: "text/html" }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/iriss-autoparks-v2-access", () => ({
  requireAutoparksV2Api: async () => ({ ok: true, actor: { kind: "admin" } }),
  autoparksV2Json: (body: unknown, status = 200) => Response.json(body, { status }),
}));
vi.mock("@/lib/iriss-autoparks-v2-serviss-store", () => ({
  readAutoparksV2ServissFile: async () => ({ bytes: Buffer.from("<script>1</script>"), contentType: file.contentType, name: "Tāme" }),
}));
vi.mock("@/lib/iriss-offer-source", () => ({ readOfferSourcePhoto: async () => null }));

import { GET } from "@/app/api/admin/iriss-autoparks-v2/serviss/[id]/faili/[fileId]/route";
import { loadIrissPdPhoto } from "@/lib/iriss-piedavajumi-photo";
import type { IrissPiedavajums } from "@/lib/iriss-piedavajumi-types";

const open = (qs = "") =>
  GET(new Request(`http://localhost/x${qs}`), { params: Promise.resolve({ id: "a", fileId: "f" }) });

describe("augšupielādēts fails mūsu domēnā", () => {
  it("HTML tikai lejupielādē, PDF atver", async () => {
    file.contentType = "text/html";
    const html = await open();
    expect(html.headers.get("content-type")).toBe("application/octet-stream");
    expect(html.headers.get("content-disposition")).toMatch(/^attachment/);
    file.contentType = "application/pdf";
    const pdf = await open();
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toMatch(/^inline/);
    expect((await open("?dl=1")).headers.get("content-disposition")).toMatch(/^attachment/);
  });
});

describe("piedāvājuma ārējā bilde", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pāradresāciju uz iekšēju adresi neielādē", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      seen.push(String(u));
      return String(u).startsWith("https://img.example/")
        ? new Response(null, { status: 302, headers: { location: "https://10.0.0.5/x.png" } })
        : new Response(Buffer.alloc(64, 1), { status: 200, headers: { "content-type": "image/png" } });
    });
    const rec = { photos: [{ kind: "url", url: "https://img.example/1.png" }] } as unknown as IrissPiedavajums;
    expect(await loadIrissPdPhoto(rec, 0, "thumb")).toBeNull();
    expect(seen).toEqual(["https://img.example/1.png"]);
  });
});
