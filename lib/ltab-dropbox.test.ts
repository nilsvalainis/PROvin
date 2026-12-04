import { describe, expect, it } from "vitest";

import type { DropboxClient, DropboxEntry } from "@/lib/dropbox-client";
import { ltabPdfFileName, provOrderFolderName, saveLtabPdfToOrderFolder } from "@/lib/ltab-dropbox";

const VIN = "WBALW3C54CC890023";

function entry(tag: DropboxEntry["tag"], pathDisplay: string, size = 0): DropboxEntry {
  const name = pathDisplay.split("/").pop()!;
  return { tag, id: `id:${name}`, name, pathLower: pathDisplay.toLowerCase(), pathDisplay, rev: "1", size, contentHash: "", serverModified: "" };
}

/** Atmiņas Dropbox: tikai metodes, ko lieto saglabāšana. */
function fakeDropbox(existing: string[]) {
  const files = new Map<string, DropboxEntry>();
  const folders = new Set(existing);
  const client = {
    async listAll(root: string) {
      return {
        entries: [...folders].filter((f) => f.startsWith(`${root}/`) && !f.slice(root.length + 1).includes("/")).map((f) => entry("folder", f)),
        cursor: "",
      };
    },
    async ensureFolder(p: string) {
      folders.add(p);
      return entry("folder", p);
    },
    async upload(p: string, bytes: Uint8Array) {
      let target = p;
      for (let i = 1; files.has(target.toLowerCase()); i++) target = p.replace(/\.pdf$/, ` (${i}).pdf`);
      const e = entry("file", target, bytes.byteLength);
      files.set(target.toLowerCase(), e);
      return e;
    },
    async getMetadata(idOrPath: string) {
      return [...files.values()].find((f) => f.id === idOrPath || f.pathDisplay === idOrPath) ?? null;
    },
  };
  return { client: client as unknown as DropboxClient, files, folders };
}

const car = { vin: VIN, make: "BMW", model: "640I", year: "2012", plate: "AB1234" };
const pdf = new TextEncoder().encode("%PDF-1.4 ltab");
const NO_ENV = {} as unknown as NodeJS.ProcessEnv;

describe("LTAB PDF -> pasūtījuma Dropbox mape", () => {
  it("saves next to AutoDNA in the existing order folder found by VIN", async () => {
    const db = fakeDropbox(["/_PROv/BMW 640i 3.0 2012 WBALW3C54CC890023", "/_PROv/_Arhīvs", "/_PROv/Ford Ranger"]);
    const saved = await saveLtabPdfToOrderFolder(db.client, car, pdf, NO_ENV);
    expect(saved.path).toBe("/_PROv/BMW 640i 3.0 2012 WBALW3C54CC890023/LTAB - AB1234.pdf");
    expect(saved.folderCreated).toBe(false);
    expect(db.files.size).toBe(1);
  });

  it("creates a folder like Nils' ones when the order has none", async () => {
    const db = fakeDropbox(["/_PROv/Ford Ranger"]);
    const saved = await saveLtabPdfToOrderFolder(db.client, car, pdf, NO_ENV);
    expect(saved.folderCreated).toBe(true);
    expect(saved.path).toBe("/_PROv/BMW 640I 2012 WBALW3C54CC890023/LTAB - AB1234.pdf");
  });

  it("never overwrites an earlier LTAB PDF", async () => {
    const db = fakeDropbox(["/_PROv/BMW 640i 3.0 2012 WBALW3C54CC890023"]);
    await saveLtabPdfToOrderFolder(db.client, car, pdf, NO_ENV);
    const second = await saveLtabPdfToOrderFolder(db.client, car, pdf, NO_ENV);
    expect(second.path).toMatch(/LTAB - AB1234 \(1\)\.pdf$/);
    expect(db.files.size).toBe(2);
  });

  it("uses the PROV_ORDERS_DROPBOX_ROOT override", async () => {
    const db = fakeDropbox(["/Test/PROv/x WBALW3C54CC890023"]);
    const saved = await saveLtabPdfToOrderFolder(db.client, car, pdf, { PROV_ORDERS_DROPBOX_ROOT: "/Test/PROv/" } as unknown as NodeJS.ProcessEnv);
    expect(saved.path).toBe("/Test/PROv/x WBALW3C54CC890023/LTAB - AB1234.pdf");
  });

  it("names files and folders safely", () => {
    expect(ltabPdfFileName("ab1234")).toBe("LTAB - AB1234.pdf");
    expect(provOrderFolderName({ ...car, vin: "" })).toBe("BMW 640I 2012 AB1234");
    // Nils 27.11: bez markas - marka no VIN, nevis «Auto»
    expect(provOrderFolderName({ vin: "WAUZZZ4M4MD007799", make: "", model: "", year: "", plate: "" })).toBe("Audi WAUZZZ4M4MD007799");
  });
});

describe("LTAB - viens VIN = viena mape (Nils 02.12)", () => {
  it("mape jau ir BUSINESS/ - LTAB iet tur, saknē jaunu neveido", async () => {
    const db = fakeDropbox(["/_PROv/BUSINESS", `/_PROv/BUSINESS/BMW 640I_AB1234_${VIN}_2026-12-01_BUSINESS`, "/_PROv/Ford Ranger"]);
    const saved = await saveLtabPdfToOrderFolder(db.client, car, pdf, NO_ENV);
    expect(saved.folderCreated).toBe(false);
    expect(saved.path).toBe(`/_PROv/BUSINESS/BMW 640I_AB1234_${VIN}_2026-12-01_BUSINESS/LTAB - AB1234.pdf`);
  });

  it("atrod mapi ar salipušu «VIN» priedēkli", async () => {
    const db = fakeDropbox([`/_PROv/BMW 640I VIN${VIN}`]);
    const saved = await saveLtabPdfToOrderFolder(db.client, car, pdf, NO_ENV);
    expect(saved.folderCreated).toBe(false);
    expect(saved.path).toBe(`/_PROv/BMW 640I VIN${VIN}/LTAB - AB1234.pdf`);
  });
});
