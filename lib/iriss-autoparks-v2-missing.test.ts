import { beforeEach, describe, expect, it, vi } from "vitest";

import { normalizeAutoparksCar } from "@/lib/iriss-autoparks";
import { normalizeAutoparksV2State } from "@/lib/iriss-autoparks-v2";
import { autoparksMissingReport } from "@/lib/iriss-autoparks-v2-missing";
import type { CabinetDocument } from "@/lib/iriss-logistics-cabinet";

const state = vi.hoisted(() => ({ actor: null as null | { kind: string }, cars: [] as unknown[], writes: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-auth", async (original) => {
  const { NextResponse } = await import("next/server");
  return {
    ...(await original<typeof import("@/lib/staff-auth")>()),
    requireAdminOnlyApi: async () =>
      state.actor?.kind === "admin"
        ? { ok: true, actor: state.actor }
        : { ok: false, response: NextResponse.json({}, { status: state.actor ? 403 : 401 }) },
  };
});
vi.mock("@/lib/iriss-logistics-store", async (original) => ({
  ...(await original<typeof import("@/lib/iriss-logistics-store")>()),
  readLogisticsJsonFile: async (name: string) => (/v2|cabinet|doc/i.test(name) ? null : { cars: state.cars, files: [] }),
  writeLogisticsJsonFile: async () => void (state.writes += 1),
  mutateLogisticsJsonFile: async () => void (state.writes += 1),
}));

const VIN = "WVWZZZ3CZKE012345";
const full = {
  id: "full",
  orderId: "ord-1",
  make: "Volkswagen",
  model: "Passat",
  vin: VIN,
  year: "2019",
  color: "Melna",
  mileageKm: 120000,
  owner: "DZA",
  status: "for_sale",
};
const bare = { id: "bare", make: "Audi", model: "A6", vin: "", status: "prep_waiting" };

const v2 = normalizeAutoparksV2State({
  version: 1,
  history: [],
  cars: {
    full: {
      tech: { firstRegDate: "2019-03-01", displacementCm3: 1968, powerKw: 110, gearbox: "Automāts", fuel: "Dīzelis" },
      mainPhoto: { dropboxId: "id:1", thumbBlobPath: "thumb/full.webp" },
    },
  },
});

const invoice = (carId: string, over: Partial<CabinetDocument> = {}) =>
  ({ id: `d-${carId}`, carId, section: "A", type: "car_invoice", title: "Car Invoice", blobPath: "x.pdf", source: "", createdAt: "2026-12-01", deletedAt: "", ...over }) as CabinetDocument;

const cars = (...raw: Record<string, unknown>[]) => raw.map((c) => normalizeAutoparksCar(c)!);
const report = (raw: Record<string, unknown>[], docs: CabinetDocument[] = [], st = v2) =>
  autoparksMissingReport({ cars: cars(...raw), files: [], v2: st, cabinetDocs: docs });

describe("Autoparks: kam kas trūkst", () => {
  it("pilnīgs auto sarakstā neparādās, tukšam redzams viss trūkstošais", () => {
    const r = report([full, bare], [invoice("ord-1")]);
    expect(r).toMatchObject({ checked: 2, complete: 1, totals: { photo: 1, tech: 1, docs: 1, owner: 1 } });
    expect(r.rows.map((x) => x.id)).toEqual(["bare"]);
    expect(r.rows[0]!.missing.tech).toEqual(expect.arrayContaining(["VIN", "Jauda", "Nobraukums", "Krāsa"]));
    expect(r.rows[0]!.missing.docs).toContain("Nav neviena dokumenta");
  });

  it("dzēsts vai cita auto rēķins neskaitās; fails bez rēķina - trūkst tikai rēķina", () => {
    expect(report([full], [invoice("ord-1", { deletedAt: "2026-12-02" })]).rows[0]!.missing.docs).toContain("Pirkuma rēķins");
    expect(report([full], [invoice("ord-2")]).totals.docs).toBe(1);
    expect(report([full], [invoice("ord-1", { type: "cmr", title: "CMR" })]).rows[0]!.missing.docs).toEqual(["Pirkuma rēķins"]);
  });

  it("pārdots un arhivēts auto netiek pārbaudīts", () => {
    expect(report([{ ...bare, status: "sold" }, { ...bare, id: "b2", archivedAt: "2026-10-01" }]).checked).toBe(0);
  });

  it("elektroauto neprasa darba tilpumu, hibrīdam prasa", () => {
    const st = (fuel: string) => normalizeAutoparksV2State({ version: 1, history: [], cars: { full: { tech: { fuel } } } });
    expect(report([full], [], st("Elektrība")).rows[0]!.missing.tech).not.toContain("Tilpums");
    expect(report([full], [], st("Benzīns/elektrība")).rows[0]!.missing.tech).toContain("Tilpums");
  });
});

describe("GET /api/admin/iriss-autoparks-v2/trukst", () => {
  beforeEach(() => {
    state.actor = null;
    state.cars = [full, bare];
    state.writes = 0;
  });
  const get = async (q = "") => {
    const { GET } = await import("@/app/api/admin/iriss-autoparks-v2/trukst/route");
    return GET(new Request(`https://x.test/api/admin/iriss-autoparks-v2/trukst${q}`));
  };

  it("bez sesijas 401, darbiniekam 403", async () => {
    expect((await get()).status).toBe(401);
    state.actor = { kind: "staff" };
    expect((await get()).status).toBe(403);
  }, 30_000);

  it("adminam atdod pārskatu, filtrē pēc grupas un neko neraksta", async () => {
    state.actor = { kind: "admin" };
    const all = await (await get()).json();
    expect(all).toMatchObject({ ok: true, checked: 2 });
    expect(all.rows.map((r: { id: string }) => r.id)).toEqual(["bare", "full"]);
    const owner = await (await get("?grupa=owner")).json();
    expect(owner.rows.map((r: { id: string }) => r.id)).toEqual(["bare"]);
    expect(state.writes).toBe(0);
  }, 30_000);
});
