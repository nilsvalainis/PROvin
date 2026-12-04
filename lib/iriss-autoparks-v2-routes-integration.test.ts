/**
 * IRISS Autoparks v2 API maršrutu integrācija (viss mock: Dropbox, Blob, CSDD, kabinets).
 *
 * Esošie testi (nedublē):
 * - PDF augšupielāde MIME/%PDF: `iriss-autoparks-v2-iegade-faili-route.test.ts`
 * - Galvenā bilde / bildes-izsole/1: `iriss-autoparks-v2-photo.test.ts`, `iriss-autoparks-v2-photo-pick.test.ts`
 * - Pamatdati PATCH lauki: `iriss-autoparks-v2-pamatdati-route.test.ts`
 * - Tiesību matrica (lib): `iriss-autoparks-v2-perms.test.ts`
 * - CSDD reģistrs / efektīvais VIN: `iriss-autoparks-registry-apply.test.ts`, `iriss-autoparks-effective.test.ts`
 * - Pārdots / arhīvs / krātuve: `iriss-autoparks-pardots-arhivs.test.ts`, `iriss-autoparks-v2-store.test.ts`
 * - info.txt / STOCK: `iriss-autoparks-info-txt.test.ts`, `iriss-autoparks-dropbox-sync.test.ts`
 * - Nopirkts -> Autoparks: `iriss-logistics-nopirkts-autoparks.test.ts`
 * - Izsoles karte -> piedāvājums: `iriss-auction-detail.test.ts`
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fillAutoparksFromStock } from "@/lib/iriss-autoparks-info-txt";
import { emptyAutoparksRegistry, registryStatusInTrade } from "@/lib/iriss-autoparks-registry";
import { v2RegistryStatus } from "@/lib/iriss-autoparks-v2";
import { irissCarIsSold } from "@/lib/iriss-public-availability";

const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n%mock\n");

const FOLDER = "/STOCK/Volvo XC60 2019 – 234567 – AB";
const IZSOLE = `${FOLDER}/bildes-izsole`;

type Entry = { tag: "file" | "folder"; id: string; name: string };

const hoisted = vi.hoisted(() => ({
  useRealStack: false,
  gate: {
    ok: true as const,
    actor: { kind: "admin" as const, name: "Tests" },
    perms: {} as Record<string, unknown>,
    actorId: "admin1",
    actorName: "Tests",
  },
  car: {
    id: "car-client-order",
    orderId: "ord-co-1",
    status: "reserved",
    dropboxFolderPath: "/STOCK/Demo",
  } as Record<string, unknown>,
  v2Fields: { clientOrder: "1" } as Record<string, string>,
  upsertCalls: [] as unknown[],
  mainPhotoCalls: [] as string[],
  staff: null as null | { kind: "admin"; name: string } | { kind: "staff"; user: { id: string; name: string; email: string; sections: string[] } },
  rootEntries: [] as Entry[],
  subfolders: {} as Record<string, Entry[]>,
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () =>
    hoisted.staff ?? { kind: "admin" as const, name: "Tests" },
}));

vi.mock("@/lib/dropbox-client", async (orig) => ({
  ...(await orig<typeof import("@/lib/dropbox-client")>()),
  getDropboxClient: () => ({
    getMetadata: async (ref: string) => {
      if (ref === "folder1") return { tag: "folder" as const, pathDisplay: FOLDER };
      if (ref in hoisted.subfolders) return { tag: "folder" as const, pathDisplay: ref };
      return null;
    },
    listAll: async (p: string) => ({
      entries: p === FOLDER ? hoisted.rootEntries : hoisted.subfolders[p] ?? [],
      cursor: "c1",
    }),
    download: async (id: string) => {
      const sharp = (await import("sharp")).default;
      const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#abc" } }).jpeg().toBuffer();
      const all = [...hoisted.rootEntries, ...Object.values(hoisted.subfolders).flat()];
      return { bytes, entry: all.find((e) => e.id === id) ?? null };
    },
  }),
}));

vi.mock("@/lib/csdd-tech-data", () => ({ fetchCsddTechData: async () => null }));

vi.mock("@/lib/iriss-autoparks-v2-access", async (orig) => {
  const real = await orig<typeof import("@/lib/iriss-autoparks-v2-access")>();
  return {
    ...real,
    requireAutoparksV2Api: async (category: Parameters<typeof real.requireAutoparksV2Api>[0]) =>
      hoisted.useRealStack ? real.requireAutoparksV2Api(category) : hoisted.gate,
  };
});

vi.mock("@/lib/iriss-autoparks-v2-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/iriss-autoparks-v2-store")>();
  return {
    ...real,
    readAutoparksV2Car: async (id: string) => {
      if (hoisted.useRealStack) {
        const mod = await importOriginal<typeof import("@/lib/iriss-autoparks-v2-store")>();
        return mod.readAutoparksV2Car(id);
      }
      if (id !== hoisted.car.id) return null;
      return {
        car: hoisted.car,
        v2: {
          fields: { ...hoisted.v2Fields },
          mainPhoto: null,
          tech: {},
          sources: {},
          purchase: { auction: "", auctionNo: "", purchaseDate: "", purchasePriceEur: null, transportEur: null, vat: { mode: "", source: "", at: "" } },
          service: { problems: [], invoices: [] },
        },
      };
    },
    refreshAutoparksV2Tech: async (_c: unknown, v2: unknown) => v2,
    updateCarV2: async (...args: Parameters<typeof real.updateCarV2>) => {
      if (hoisted.useRealStack) {
        const mod = await importOriginal<typeof import("@/lib/iriss-autoparks-v2-store")>();
        return mod.updateCarV2(...args);
      }
      return null;
    },
  };
});

vi.mock("@/lib/iriss-logistics-cabinet-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/iriss-logistics-cabinet-store")>();
  return {
    ...real,
    upsertCabinetDocument: async (input: Parameters<typeof real.upsertCabinetDocument>[0]) => {
      if (hoisted.useRealStack) {
        const mod = await importOriginal<typeof import("@/lib/iriss-logistics-cabinet-store")>();
        return mod.upsertCabinetDocument(input);
      }
      hoisted.upsertCalls.push(input);
      return { document: { id: "doc1", title: "Dokuments" }, duplicate: false };
    },
    setCabinetDocumentDropboxPath: async (...args: Parameters<typeof real.setCabinetDocumentDropboxPath>) => {
      if (hoisted.useRealStack) {
        const mod = await importOriginal<typeof import("@/lib/iriss-logistics-cabinet-store")>();
        return mod.setCabinetDocumentDropboxPath(...args);
      }
      return null;
    },
  };
});

vi.mock("@/lib/iriss-autoparks-v2-iegade-dropbox", () => ({
  iegadeStockDocFolder: () => null,
  iegadeDocDropboxFileName: (title: string) => `${title}.pdf`,
  uploadIegadeDocumentToStock: async () => null,
}));

vi.mock("@/lib/iriss-autoparks-v2-iegade", () => ({
  autoparksV2IegadeView: async () => ({ files: [] }),
}));

vi.mock("@/lib/iriss-autoparks-v2-photo", async (orig) => {
  const real = await orig<typeof import("@/lib/iriss-autoparks-v2-photo")>();
  return {
    ...real,
    autoparksV2MainPhoto: async (...args: Parameters<typeof real.autoparksV2MainPhoto>) =>
      hoisted.useRealStack ? real.autoparksV2MainPhoto(...args) : Buffer.from([0xff, 0xd8, 0xff]),
    setAutoparksV2MainPhoto: async (...args: Parameters<typeof real.setAutoparksV2MainPhoto>) => {
      if (hoisted.useRealStack) return real.setAutoparksV2MainPhoto(...args);
      hoisted.mainPhotoCalls.push(String(args[1]));
      return { ok: true as const };
    },
    autoparksV2StockPhotoCandidates: async (...args: Parameters<typeof real.autoparksV2StockPhotoCandidates>) =>
      hoisted.useRealStack ? real.autoparksV2StockPhotoCandidates(...args) : [{ id: "id:iz01", name: "1.jpg" }],
  };
});

let dir = "";

async function resetAppModules() {
  vi.resetModules();
}

describe("Pasūtījums (clientOrder): tie paši maršruti kā citos posmos", () => {
  beforeEach(() => {
    hoisted.useRealStack = false;
    hoisted.staff = null;
    hoisted.upsertCalls = [];
    hoisted.mainPhotoCalls = [];
    hoisted.v2Fields.clientOrder = "1";
    hoisted.car.status = "reserved";
    hoisted.car.id = "car-client-order";
    hoisted.gate = {
      ok: true,
      actor: { kind: "admin", name: "Tests" },
      perms: {},
      actorId: "admin1",
      actorName: "Tests",
    };
  });

  it("Iegādes PDF POST pie «Pasūtījums» - 201, kabinets saņem carId", async () => {
    await resetAppModules();
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const file = new File([PDF_BYTES], "Auto1_Order_Confirmation.pdf", { type: "" });
    const form = new FormData();
    form.append("file", file);
    const res = await POST(new Request("http://x/iegade/car-client-order/faili", { method: "POST", body: form }), {
      params: Promise.resolve({ id: "car-client-order" }),
    });
    expect(res.status).toBe(201);
    expect(hoisted.upsertCalls).toHaveLength(1);
  });

  it("Galvenās STOCK bildes POST pie «Pasūtījums» - 200, setAutoparksV2MainPhoto izsaukts", async () => {
    await resetAppModules();
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/route");
    const res = await POST(
      new Request("http://x/foto", { method: "POST", body: JSON.stringify({ dropboxId: "id:iz01" }) }),
      { params: Promise.resolve({ id: "car-client-order" }) },
    );
    expect(res.status).toBe(200);
    expect(hoisted.mainPhotoCalls).toEqual(["id:iz01"]);
  });

  it("salīdzinājumam: for_sale bez clientOrder - PDF POST arī 201", async () => {
    hoisted.v2Fields.clientOrder = "0";
    hoisted.car.status = "for_sale";
    await resetAppModules();
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const file = new File([PDF_BYTES], "scan.pdf", { type: "application/pdf" });
    const form = new FormData();
    form.append("file", file);
    const res = await POST(new Request("http://x/iegade/car-client-order/faili", { method: "POST", body: form }), {
      params: Promise.resolve({ id: "car-client-order" }),
    });
    expect(res.status).toBe(201);
  });
});

describe("Izsoles STOCK -> Pamatdati (tukši lauki); CSDD roku dati netiek pārrakstīti", () => {
  const baseCar = {
    vin: "WVWZZZ3CZKE012345",
    make: "Audi",
    model: "",
    year: "",
    color: "",
    mileageKm: null as number | null,
  };

  it("Auto1/Openlane info.txt aizpilda tukšos laukus (modelis, gads, nobraukums)", () => {
    const infoTxt = "VIN: WVWZZZ3CZKE012345\nBuild year: 2019\nOdometer: 145 000 km\nColour: Black";
    const patch = fillAutoparksFromStock(baseCar, "Audi A4 2019 melns – 012345 – A1", infoTxt);
    expect(patch).toMatchObject({ model: "A4", year: "2019", color: "melns", mileageKm: 145_000 });
    expect(patch.make).toBeUndefined();
  });

  it("ja marka/modelis jau ievadīti (CSDD/roku), izsoles info.txt tos nepārraksta", () => {
    const filled = { ...baseCar, model: "A6 Avant", year: "2018", color: "Balta" };
    const infoTxt = "Build year: 2020\nColour: Red\nOdometer: 99 000 km";
    expect(fillAutoparksFromStock(filled, "BMW X5 2021 – X – A1", infoTxt)).toEqual({ mileageKm: 99_000 });
  });
});

describe("Pārdots / īpašuma apliecība / arhīvs", () => {
  it("Autoparka statuss «Pārdots» un sold-arhīvs - irissCarIsSold", () => {
    expect(irissCarIsSold({ status: "sold" })).toBe(true);
    expect(irissCarIsSold({ status: "for_sale", archivedAt: "2026-11-20", archiveReason: "sold" })).toBe(true);
    expect(irissCarIsSold({ status: "reserved" })).toBe(false);
  });

  it("reģistra «Pārdots» - nav tirdzniecībā", () => {
    expect(registryStatusInTrade("Pārdots")).toBe(false);
    const reg = { ...emptyAutoparksRegistry(), tradeActNo: "TA-1", status: "Pārdots" };
    expect(v2RegistryStatus({ registry: reg })).toBe("removed");
  });

  it("CSDD statuss «Īpašuma apliecība izsniegta» - nav tirdzniecībā", () => {
    expect(registryStatusInTrade("Īpašuma apliecība izsniegta")).toBe(false);
    const reg = { ...emptyAutoparksRegistry(), tradeActNo: "TA-9", status: "Īpašuma apliecība izsniegta" };
    expect(v2RegistryStatus({ registry: reg })).toBe("removed");
  });

  it("registryStatusInTrade: tirdzniecībā, tukšs statuss un normalizācija", () => {
    expect(registryStatusInTrade("Tirdzniecībā")).toBe(true);
    expect(registryStatusInTrade("")).toBe(true);
    expect(registryStatusInTrade(null)).toBe(true);
    expect(registryStatusInTrade("ĪPAŠUMA  apliecība   izsniegta")).toBe(false);
    expect(registryStatusInTrade("Ipasuma aplieciba izsniegta (2026-04-01)")).toBe(false);
    expect(registryStatusInTrade("Gaida īpašuma apliecību")).toBe(true);
  });
});

describe("Arhivēšana un titulbilde (reāla krātuve + Dropbox mock)", () => {
  beforeEach(async () => {
    hoisted.useRealStack = true;
    hoisted.staff = null;
    hoisted.rootEntries = [];
    hoisted.subfolders = { [IZSOLE]: [{ tag: "file", id: "id:iz1", name: "1.jpg" }] };
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "ap2-route-int-"));
    vi.stubEnv("ADMIN_IRISS_LOGISTICS_DIR", dir);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("IRISS_AUTOPARKS_V2_STAFF", "1");
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await fs.rm(dir, { recursive: true, force: true });
  });

  async function loadStore() {
    await resetAppModules();
    return {
      v1: await import("@/lib/iriss-autoparks-store"),
      v2: await import("@/lib/iriss-autoparks-v2-store"),
      photo: await import("@/lib/iriss-autoparks-v2-photo"),
      statusRoute: await import("@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/statuss/route"),
      fotoRoute: await import("@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/route"),
    };
  }

  it("jaunam pirkumam titulbilde automātiski no bildes-izsole/1.jpg (GET foto)", async () => {
    const { v1, v2, photo, fotoRoute } = await loadStore();
    const actor = { id: "u1", name: "Tests" };
    const car = await v1.createAutoparksCar({ make: "Volvo", model: "XC60", vin: "YV1ZZZ8VDK7654321" }, actor);
    await v1.mutateAutoparksState((state) => {
      const idx = state.cars.findIndex((c) => c.id === car.id);
      state.cars[idx] = { ...state.cars[idx]!, dropboxFolderId: "folder1" };
      return { result: null };
    });
    const found = (await v2.readAutoparksV2Car(car.id))!;
    await photo.autoparksV2MainPhoto(found.car, found.v2);
    expect((await v2.readAutoparksV2Car(car.id))!.v2.mainPhoto?.dropboxId).toBe("id:iz1");

    const getRes = await fotoRoute.GET(new Request("http://x/foto"), { params: Promise.resolve({ id: car.id }) });
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("Content-Type")).toBe("image/jpeg");
  });

  it("uz «Pārdots» arhivē, bet autoparks.json un v2 ieraksts paliek ar tiem pašiem laukiem", async () => {
    const { v1, v2, statusRoute } = await loadStore();
    const actor = { id: "u1", name: "Tests" };
    const car = await v1.createAutoparksCar({ make: "Skoda", model: "Octavia", vin: "TMBZZZ1Z8J1234567", status: "for_sale" }, actor);
    await v2.updateCarV2(
      car.id,
      (c) => {
        c.fields.plate = "AB-9999";
        return { result: null, write: true };
      },
      actor,
    );
    const res = await statusRoute.POST(
      new Request("http://x/statuss", { method: "POST", body: JSON.stringify({ status: "sold" }) }),
      { params: Promise.resolve({ id: car.id }) },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { archived?: boolean };
    expect(body.archived).toBe(true);

    const v1raw = JSON.parse(await fs.readFile(path.join(dir, "autoparks.json"), "utf8")) as { cars: Array<Record<string, unknown>> };
    const saved = v1raw.cars.find((c) => c.id === car.id)!;
    expect(saved).toMatchObject({ make: "Skoda", model: "Octavia", vin: "TMBZZZ1Z8J1234567", status: "sold" });
    expect(saved.archivedAt).toBeTruthy();

    const v2raw = JSON.parse(await fs.readFile(path.join(dir, "autoparks-v2.json"), "utf8")) as {
      cars: Record<string, { fields: { plate: string } }>;
    };
    expect(v2raw.cars[car.id]?.fields.plate).toBe("AB-9999");
  });
});

describe("Tiesības: bez ap_* sadaļas API atgriež 403", () => {
  beforeEach(async () => {
    hoisted.useRealStack = true;
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "ap2-route-perm-"));
    vi.stubEnv("ADMIN_IRISS_LOGISTICS_DIR", dir);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("IRISS_AUTOPARKS_V2_STAFF", "1");
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("darbinieks tikai ar logistika -> forbidden", async () => {
    hoisted.staff = { kind: "staff", user: { id: "w1", name: "Worker", email: "w@example.com", sections: ["logistika"] } };
    await resetAppModules();
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const form = new FormData();
    form.append("file", new File([PDF_BYTES], "a.pdf", { type: "application/pdf" }));
    const res = await POST(new Request("http://x/iegade/x/faili", { method: "POST", body: form }), {
      params: Promise.resolve({ id: "x" }),
    });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error?: string }).error).toBe("forbidden");
  });

  it("darbinieks ar ap_iegade -> piekļuve, ja auto eksistē", async () => {
    hoisted.staff = { kind: "staff", user: { id: "w2", name: "Buyer", email: "b@example.com", sections: ["ap_iegade", "ap_pamatdati"] } };
    await resetAppModules();
    const v1 = await import("@/lib/iriss-autoparks-store");
    const car = await v1.createAutoparksCar({ make: "VW", model: "Golf" }, { id: "w2", name: "Buyer" });
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const form = new FormData();
    form.append("file", new File([PDF_BYTES], "a.pdf", { type: "application/pdf" }));
    const res = await POST(new Request(`http://x/iegade/${car.id}/faili`, { method: "POST", body: form }), {
      params: Promise.resolve({ id: car.id }),
    });
    expect(res.status).toBe(201);
  });
});