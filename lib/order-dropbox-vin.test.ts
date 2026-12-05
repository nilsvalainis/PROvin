import { describe, expect, it } from "vitest";

import { DropboxApiError, type DropboxClient, type DropboxEntry } from "@/lib/dropbox-client";
import { findOrderFolderByVin, folderNameHasVin, pickVinFolder, withVinFolderLock } from "@/lib/order-dropbox-vin";

const VIN = "WVGZZZCRZND003586";

function folder(p: string): DropboxEntry {
  return { tag: "folder", id: `id:${p}`, name: p.split("/").pop()!, pathLower: p.toLowerCase(), pathDisplay: p, rev: "", size: 0, contentHash: "", serverModified: "" };
}

/** Atmiņas Dropbox ar mapēm; neesoša mape -> 409 not_found kā īstajā API. */
function fakeList(paths: string[]) {
  const listed: string[] = [];
  const client = {
    async listAll(dir: string) {
      listed.push(dir);
      const kids = paths.filter((p) => p.toLowerCase().startsWith(`${dir.toLowerCase()}/`) && !p.slice(dir.length + 1).includes("/"));
      if (!kids.length && !paths.some((p) => p.toLowerCase() === dir.toLowerCase())) throw new DropboxApiError(409, "path/not_found/");
      return { entries: kids.map(folder), cursor: "" };
    },
  } as unknown as DropboxClient;
  return { client, listed };
}

describe("folderNameHasVin", () => {
  it("atrod pilnu VIN jebkurā nosaukuma formā", () => {
    expect(folderNameHasVin("VW TOUAREG 2022 WVGZZZCRZND003586", VIN)).toBe(true);
    expect(folderNameHasVin("VW TOUAREG_ZZ9963_WVGZZZCRZND003586_2026-12-01_BUSINESS", VIN)).toBe(true);
    expect(folderNameHasVin("wvgzzzcrznd003586_2026-12-01_DILERA DATI", VIN)).toBe(true);
    // Dropbox ir «BMW 540I XDRIVE VINWBAJB5101HWA75406» - salipis priedēklis «VIN»
    expect(folderNameHasVin("BMW 540I XDRIVE VINWBAJB5101HWA75406", "WBAJB5101HWA75406")).toBe(true);
    expect(folderNameHasVin("ŠKODA_TMBLN7NS7R8006152_2026-12-01_DILERA DATI", "TMBLN7NS7R8006152")).toBe(true);
  });

  it("nesajauc ar citu VIN, asti vai numuru", () => {
    expect(folderNameHasVin("VW TOUAREG 2022 WVGZZZCRZND003587", VIN)).toBe(false);
    expect(folderNameHasVin("VW Touareg 003586", VIN)).toBe(false);
    expect(folderNameHasVin("XWVGZZZCRZND003586", VIN)).toBe(false);
    expect(folderNameHasVin("anything", "ZZ9963")).toBe(false);
  });
});

describe("pickVinFolder", () => {
  const c = (dir: string, name: string) => ({ id: `id:${name}`, name, path: `${dir}/${name}`, dir });
  it("produktu virsmape pirms saknes, arhīvus (_) ignorē", () => {
    const hit = pickVinFolder(
      [
        c("/_PROv", `VW TOUAREG 2022 ${VIN}`),
        c("/_PROv", `_dubultmapes-arhivs ${VIN}`),
        c("/_PROv/BUSINESS", `VW TOUAREG_ZZ9963_${VIN}_2026-12-01_BUSINESS`),
      ],
      VIN,
      "/_PROv",
    );
    expect(hit?.path).toBe(`/_PROv/BUSINESS/VW TOUAREG_ZZ9963_${VIN}_2026-12-01_BUSINESS`);
  });
  it("nav trāpījuma - null", () => {
    expect(pickVinFolder([c("/_PROv", "Audi A3 Deivis")], VIN, "/_PROv")).toBeNull();
  });
  it("pabeigta mape arhīvā (_Arhīvs/<mape>) tiek atrasta, bet aktīvā mape pirms tās", () => {
    const arch = c("/_PROv/_Arhīvs", `BMW 320D ${VIN}`);
    expect(pickVinFolder([arch], VIN, "/_PROv")?.path).toBe(`/_PROv/_Arhīvs/BMW 320D ${VIN}`);
    const active = c("/_PROv/AUDITI", `BMW 320D ${VIN}`);
    expect(pickVinFolder([arch, active], VIN, "/_PROv")?.path).toBe(`/_PROv/AUDITI/BMW 320D ${VIN}`);
  });
});

describe("findOrderFolderByVin", () => {
  it("meklē saknē un visās produktu virsmapēs (MINI var nebūt)", async () => {
    const db = fakeList(["/_PROv/AUDITI", "/_PROv/BUSINESS", "/_PROv/DILERA DATI", `/_PROv/DILERA DATI/VW_${VIN}_2026-11-28_DILERA DATI`, "/_PROv/Audi A3 Deivis"]);
    const hit = await findOrderFolderByVin(db.client, VIN, {});
    expect(hit?.path).toBe(`/_PROv/DILERA DATI/VW_${VIN}_2026-11-28_DILERA DATI`);
    expect(db.listed.sort()).toEqual(["/_PROv", "/_PROv/AUDITI", "/_PROv/BUSINESS", "/_PROv/DILERA DATI", "/_PROv/MINI", "/_PROv/_Arhīvs"].sort());
  });
  it("vecā Nila mape saknē", async () => {
    const db = fakeList(["/_PROv/AUDITI", `/_PROv/VW TOUAREG 2022 ${VIN}`]);
    expect((await findOrderFolderByVin(db.client, VIN, {}))?.path).toBe(`/_PROv/VW TOUAREG 2022 ${VIN}`);
  });
  it("_Arhīvs apakšmape tiek atrasta pēc VIN, ja aktīvas nav", async () => {
    const db = fakeList([`/_PROv/_Arhīvs/BMW 320D ${VIN}`]);
    expect((await findOrderFolderByVin(db.client, VIN, {}))?.path).toBe(`/_PROv/_Arhīvs/BMW 320D ${VIN}`);
  });
  it("arhīvā (_dubultmapes-arhivs) neskatās; nederīgs VIN - nemeklē", async () => {
    const db = fakeList([`/_PROv/_dubultmapes-arhivs/Auto ${VIN}`]);
    expect(await findOrderFolderByVin(db.client, VIN, {})).toBeNull();
    expect(await findOrderFolderByVin(db.client, "ZZ9963", {})).toBeNull();
  });
});

describe("withVinFolderLock", () => {
  it("vienam VIN darbi notiek pēc kārtas, arī ja viens izmet kļūdu", async () => {
    const order: string[] = [];
    const slow = (tag: string, ms: number, fail = false) => async () => {
      order.push(`${tag}:start`);
      await new Promise((r) => setTimeout(r, ms));
      order.push(`${tag}:end`);
      if (fail) throw new Error("x");
      return tag;
    };
    const a = withVinFolderLock(VIN, slow("a", 20, true)).catch(() => "a-failed");
    const b = withVinFolderLock(VIN.toLowerCase(), slow("b", 1));
    expect(await Promise.all([a, b])).toEqual(["a-failed", "b"]);
    expect(order).toEqual(["a:start", "a:end", "b:start", "b:end"]);
  });
});
