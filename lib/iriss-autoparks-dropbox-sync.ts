import "server-only";

import { randomUUID } from "node:crypto";
import { DropboxApiError, getDropboxClient, type DropboxClient, type DropboxEntry } from "@/lib/dropbox-client";
import { autoparksOwner, type AutoparksCar, type AutoparksFile, type AutoparksFileKind, type AutoparksStage, type AutoparksState } from "@/lib/iriss-autoparks";
import {
  autoparksDropboxRoot,
  matchStockFolderByVin,
  STOCK_CAR_DATA_FILE,
  stockCarDataVin,
  stockFolderNameHasVinToken,
  vinTail,
  type AutoparksOwner,
} from "@/lib/iriss-autoparks-dropbox-path";
import { autoparksDropboxEnabled, resolveAutoparksCarFolder } from "@/lib/iriss-autoparks-files";
import { fillAutoparksFromStock, type AutoparksFillable } from "@/lib/iriss-autoparks-info-txt";
import { mutateAutoparksState, readAutoparksState } from "@/lib/iriss-autoparks-store";
import { carV2Of, type AutoparksV2State } from "@/lib/iriss-autoparks-v2";
import { effectiveAutoparksCar } from "@/lib/iriss-autoparks-effective";
import { readAutoparksV2State } from "@/lib/iriss-autoparks-v2-store";
import { mutateLogisticsJsonFile, readLogisticsJsonFile } from "@/lib/iriss-logistics-store";

const SYNC_FILE = "autoparks-dropbox-sync.json";
const OWNERS: AutoparksOwner[] = ["IRISS", "DZA"];
const SYNC_ACTOR = "Dropbox";

type SyncCursors = Record<string, { cursor: string; updatedAt: string }>;

export type AutoparksDropboxSyncResult = {
  ok: boolean;
  error?: string;
  roots: Array<{ root: string; entries: number; full: boolean; skipped?: string }>;
  linked: number;
  filesAdded: number;
  filesRemoved: number;
  fieldsFilled: number;
};

/** Mapes satura grupa: viena auto mape (pirmais līmenis zem saknes). */
type FolderGroup = { name: string; folder: DropboxEntry | null; files: DropboxEntry[]; deleted: DropboxEntry[] };

const IMAGE_RE = /\.(jpe?g|png|heic|heif|webp|gif)$/i;

export function isStockPhoto(name: string): boolean {
  return IMAGE_RE.test(name);
}

/**
 * J36: pēc IRISS 24.10 /STOCK pārkārtošanas katrā auto mapē ir `doc/` (dokumenti), `bildes-izsole/` un
 * `bildes-canon/` (bildes). Dokumenti tiek ņemti TIKAI no `doc/` vai mapes saknes (fallback vecajiem
 * ierakstiem) - citas apakšmapes (bildes) netiek skatītas, lai tajās nejauši nepaliek kāds ne-attēla fails.
 */
function isStockDocumentPath(folderPathLower: string, file: DropboxEntry): boolean {
  if (!folderPathLower) return true;
  const pl = (file.pathLower || file.pathDisplay || "").toLowerCase();
  if (!pl.startsWith(`${folderPathLower}/`)) return true;
  const rel = pl.slice(folderPathLower.length + 1).split("/");
  return rel.length === 1 || (rel.length === 2 && rel[0] === "doc");
}

/** Dokumenta posms un veids pēc nosaukuma (proforma/rēķins = iegādes rēķins, CMR = transports). */
export function classifyStockDocument(name: string): { stage: AutoparksStage; kind: AutoparksFileKind } {
  const n = name.toLowerCase();
  if (/cmr|transport|pārvad|parvad/.test(n)) return { stage: "transport", kind: "other" };
  if (/proforma|invoice|rechnung|r[eē]ķin|rekin/.test(n)) return { stage: "purchase", kind: "invoice" };
  if (/l[iī]gum|contract|vertrag/.test(n)) return { stage: "sale", kind: "contract" };
  return { stage: "purchase", kind: "other" };
}

function contentTypeFor(name: string): string {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    txt: "text/plain",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    edoc: "application/vnd.etsi.asic-e+zip",
  };
  return map[ext] ?? "application/octet-stream";
}

/** Sadala ierakstus pa auto mapēm (pirmais līmenis zem saknes). Saknes faili un "_" mapes netiek skatītas. */
export function groupStockEntries(entries: readonly DropboxEntry[], root: string): Map<string, FolderGroup> {
  const rootLower = root.toLowerCase().replace(/\/+$/, "");
  const groups = new Map<string, FolderGroup>();
  for (const e of entries) {
    const pl = e.pathLower || e.pathDisplay.toLowerCase();
    if (!pl.startsWith(`${rootLower}/`)) continue;
    const relDisplay = (e.pathDisplay || e.pathLower).slice(rootLower.length + 1);
    const segs = relDisplay.split("/");
    const top = segs[0] ?? "";
    if (!top || top.startsWith("_")) continue;
    const key = top.toLowerCase();
    const g = groups.get(key) ?? { name: top, folder: null, files: [], deleted: [] };
    if (segs.length === 1) {
      if (e.tag === "folder") g.folder = e;
      else if (e.tag === "deleted") g.deleted.push(e);
      else continue; // fails tieši saknē - nav auto mape
    } else if (e.tag === "file") g.files.push(e);
    else if (e.tag === "deleted") g.deleted.push(e);
    groups.set(key, g);
  }
  return groups;
}

function ownerOf(car: AutoparksCar): AutoparksOwner {
  return autoparksOwner(car);
}

/** Atrod auto mapei: pēc saistītā id, citādi pēc VIN (tikai nesaistītiem un tikai, ja viennozīmīgi). */
export function carForStockFolder(
  cars: readonly AutoparksCar[],
  owner: AutoparksOwner,
  name: string,
  folderId: string,
  /** v2 Pamatdati: saskaņo pēc efektīvā VIN/īpašnieka; atgriež oriģinālo v1 auto (to raksta). */
  v2?: Pick<AutoparksV2State, "cars"> | null,
): AutoparksCar | null {
  if (folderId) {
    const byId = cars.find((c) => c.dropboxFolderId === folderId);
    if (byId) return byId;
  }
  const candidates = cars.filter((c) => {
    const e = effectiveAutoparksCar(c, v2?.cars[c.id]);
    return !c.dropboxFolderId && ownerOf(e) === owner && e.vin && matchStockFolderByVin([name], e.vin).kind === "found";
  });
  return candidates.length === 1 ? candidates[0]! : null;
}

type PlannedCarChange = {
  carId: string;
  /** `replaces` - tukšās mapes id, ko drīkst aizstāt (tikai, ja auto joprojām piesaistīts tieši tai). */
  link: { id: string; path: string; replaces?: { id: string; path: string } } | null;
  fill: AutoparksFillable;
  addFiles: AutoparksFile[];
  removeDropboxIds: string[];
};

async function readInfoTxt(client: DropboxClient, files: DropboxEntry[]): Promise<string | null> {
  const info = files.find((f) => f.name.toLowerCase() === "info.txt");
  if (!info || info.size > 256 * 1024) return null;
  try {
    return (await client.download(info.id || info.pathLower)).bytes.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * DE iepirkumi (20.11): mapei bez VIN nosaukumā ("Volvo XC90 DE Iepirkums") auto atrod pēc `car-data.json` VIN -
 * tikai nesaistītam auto ar to pašu īpašnieku un tikai, ja viennozīmīgi (VIN var būt v1 vai v2 Pamatdati laukā).
 */
async function carForStockCarData(client: DropboxClient, state: AutoparksState, owner: AutoparksOwner, g: FolderGroup): Promise<AutoparksCar | null> {
  if (stockFolderNameHasVinToken(g.name)) return null;
  const folderLower = (g.folder?.pathLower || "").replace(/\/+$/, "");
  const dataFile = g.files.find(
    (f) => f.name.toLowerCase() === STOCK_CAR_DATA_FILE && (!folderLower || (f.pathLower || "").toLowerCase() === `${folderLower}/${STOCK_CAR_DATA_FILE}`),
  );
  if (!dataFile || dataFile.size > 512 * 1024) return null;
  let vin = "";
  try {
    vin = stockCarDataVin(JSON.parse((await client.download(dataFile.id || dataFile.pathLower)).bytes.toString("utf8")));
  } catch {
    return null;
  }
  if (!vin) return null;
  const v2 = await readAutoparksV2State();
  const hits = state.cars.filter(
    (c) => !c.dropboxFolderId && ownerOf(c) === owner && (c.vin.trim() || carV2Of(v2, c.id).fields.vin.trim()).toUpperCase() === vin,
  );
  return hits.length === 1 ? hits[0]! : null;
}

/** Plāno izmaiņas vienai mapei (tīkla lasīšana te, rakstīšana vēlāk vienā CAS solī). */
async function planGroup(
  client: DropboxClient,
  state: AutoparksState,
  owner: AutoparksOwner,
  g: FolderGroup,
  root = "",
  v2?: Pick<AutoparksV2State, "cars"> | null,
): Promise<PlannedCarChange | null> {
  let folder = g.folder;
  // Inkrementālās izmaiņās mapes ieraksta var nebūt (mainījās tikai faili) - id nolasām pēc ceļa.
  if (!folder && root) {
    const meta = await client.getMetadata(`${root.replace(/\/+$/, "")}/${g.name}`);
    if (meta?.tag === "folder") folder = meta;
  }
  const car0 = carForStockFolder(state.cars, owner, g.name, folder?.id ?? "", v2) ?? (await carForStockCarData(client, state, owner, g));
  if (!car0) return null;
  if (!folder || !folder.id) {
    const meta = car0.dropboxFolderId ? await client.getMetadata(car0.dropboxFolderId) : null;
    folder = meta?.tag === "folder" ? meta : null;
  }
  const link = folder && (car0.dropboxFolderId !== folder.id || car0.dropboxFolderPath !== folder.pathDisplay) ? { id: folder.id, path: folder.pathDisplay } : null;
  const infoTxt = await readInfoTxt(client, g.files);
  const fill = fillAutoparksFromStock(car0, folder?.name ?? g.name, infoTxt);
  const known = new Set(state.files.map((f) => f.dropboxId).filter(Boolean));
  const now = new Date().toISOString();
  const folderPathLower = (folder?.pathLower || folder?.pathDisplay || "").toLowerCase().replace(/\/+$/, "");
  const addFiles: AutoparksFile[] = g.files
    .filter((f) => f.id && !known.has(f.id) && !isStockPhoto(f.name) && f.name.toLowerCase() !== "info.txt" && !f.name.startsWith(".") && isStockDocumentPath(folderPathLower, f))
    .map((f) => {
      const cls = classifyStockDocument(f.name);
      return {
        id: `af-${randomUUID()}`,
        carId: car0.id,
        stage: cls.stage,
        kind: cls.kind,
        title: f.name.replace(/\.[a-z0-9]{2,5}$/i, "").slice(0, 160) || "Dokuments",
        fileName: f.name.slice(0, 200),
        contentType: contentTypeFor(f.name),
        size: f.size,
        blobPath: "",
        dropboxId: f.id,
        dropboxPath: f.pathDisplay,
        sha256: "",
        scanned: false,
        uploadedBy: "dropbox",
        uploadedByName: SYNC_ACTOR,
        createdAt: f.serverModified || now,
        deletedAt: "",
      };
    });
  // Dzēsti ieraksti nāk tikai ar ceļu. Atzīmējam tikai, ja fails pēc id tiešām vairs nav (pārvietošana id nemaina).
  const removeDropboxIds: string[] = [];
  const deletedPaths = new Set(g.deleted.map((d) => d.pathLower));
  for (const f of state.files) {
    if (f.carId !== car0.id || !f.dropboxId || f.deletedAt || !deletedPaths.has((f.dropboxPath ?? "").toLowerCase())) continue;
    if (!(await client.getMetadata(f.dropboxId))) removeDropboxIds.push(f.dropboxId);
  }
  if (!link && Object.keys(fill).length === 0 && addFiles.length === 0 && removeDropboxIds.length === 0) return null;
  return { carId: car0.id, link, fill, addFiles, removeDropboxIds };
}

/** Piemēro plānu: tikai tukšus laukus, bez dublikātiem; paralēli ievadītais paliek. */
export function applyPlannedChanges(state: AutoparksState, plans: readonly PlannedCarChange[]): { linked: number; filesAdded: number; filesRemoved: number; fieldsFilled: number } {
  const out = { linked: 0, filesAdded: 0, filesRemoved: 0, fieldsFilled: 0 };
  const now = new Date().toISOString();
  for (const p of plans) {
    const idx = state.cars.findIndex((c) => c.id === p.carId);
    if (idx < 0) continue;
    const car = { ...state.cars[idx]! };
    let changed = false;
    const relink = Boolean(p.link?.replaces && car.dropboxFolderId && car.dropboxFolderId === p.link.replaces.id && car.dropboxFolderId !== p.link.id);
    if (p.link && (!car.dropboxFolderId || car.dropboxFolderId === p.link.id || relink)) {
      if (!car.dropboxFolderId) {
        out.linked += 1;
        state.events.push({ id: `ae-${randomUUID()}`, carId: car.id, at: now, actorName: SYNC_ACTOR, text: `Sasaistīts ar Dropbox mapi "${p.link.path.split("/").pop()}"` });
      } else if (relink) {
        out.linked += 1;
        state.events.push({
          id: `ae-${randomUUID()}`,
          carId: car.id,
          at: now,
          actorName: SYNC_ACTOR,
          text: `Dropbox mape pārpiesaistīta: tukšā "${p.link.replaces!.path.split("/").pop()}" -> "${p.link.path.split("/").pop()}"`,
        });
      }
      car.dropboxFolderId = p.link.id;
      car.dropboxFolderPath = p.link.path;
      changed = true;
    }
    for (const [k, v] of Object.entries(p.fill) as Array<[keyof AutoparksFillable, string | number]>) {
      if (k === "mileageKm") {
        if (car.mileageKm == null && typeof v === "number") {
          car.mileageKm = v;
          out.fieldsFilled += 1;
          changed = true;
        }
      } else if (typeof v === "string" && !String(car[k] ?? "").trim()) {
        (car as Record<string, unknown>)[k] = k === "vin" ? v.toUpperCase() : v;
        out.fieldsFilled += 1;
        changed = true;
      }
    }
    if (changed) state.cars[idx] = { ...car, updatedAt: now };
    const known = new Set(state.files.filter((f) => f.dropboxId).map((f) => f.dropboxId));
    for (const f of p.addFiles) {
      if (known.has(f.dropboxId)) continue;
      state.files.push(f);
      known.add(f.dropboxId);
      out.filesAdded += 1;
    }
    if (p.removeDropboxIds.length) {
      const rm = new Set(p.removeDropboxIds);
      state.files = state.files.map((f) => {
        if (f.carId !== car.id || f.deletedAt || !f.dropboxId || !rm.has(f.dropboxId)) return f;
        out.filesRemoved += 1;
        return { ...f, deletedAt: now };
      });
    }
  }
  return out;
}

async function listChanges(client: DropboxClient, root: string, cursor: string | undefined): Promise<{ entries: DropboxEntry[]; cursor: string; full: boolean }> {
  if (cursor) {
    try {
      const entries: DropboxEntry[] = [];
      let c = cursor;
      for (let i = 0; i < 50; i++) {
        const page = await client.listFolderContinue(c);
        entries.push(...page.entries);
        c = page.cursor || c;
        if (!page.hasMore) break;
      }
      return { entries, cursor: c, full: false };
    } catch (err) {
      // Kursors novecojis (reset) -> pilna pārskatīšana.
      if (!(err instanceof DropboxApiError && err.status === 409)) throw err;
    }
  }
  const all = await client.listAll(root, { recursive: true });
  return { entries: all.entries, cursor: all.cursor, full: true };
}

let inflight: Promise<AutoparksDropboxSyncResult> | null = null;

/** Dropbox webhook / manuāla sinhronizācija: /STOCK izmaiņas -> Autoparks (saites, dokumenti, info.txt lauki). */
export function runAutoparksDropboxSync(opts: { full?: boolean } = {}): Promise<AutoparksDropboxSyncResult> {
  inflight ??= syncOnce(opts).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function syncOnce(opts: { full?: boolean }): Promise<AutoparksDropboxSyncResult> {
  const result: AutoparksDropboxSyncResult = { ok: true, roots: [], linked: 0, filesAdded: 0, filesRemoved: 0, fieldsFilled: 0 };
  const client = autoparksDropboxEnabled() ? getDropboxClient() : null;
  if (!client) return { ...result, ok: false, error: "dropbox_not_configured" };
  const cursors = ((await readLogisticsJsonFile(SYNC_FILE)) as { roots?: SyncCursors } | null)?.roots ?? {};
  const nextCursors: SyncCursors = {};
  for (const owner of OWNERS) {
    const root = autoparksDropboxRoot(owner);
    try {
      const meta = await client.getMetadata(root);
      if (!meta || meta.tag !== "folder") {
        result.roots.push({ root, entries: 0, full: false, skipped: "root_missing" });
        continue;
      }
      const changes = await listChanges(client, root, opts.full ? undefined : cursors[root]?.cursor);
      const state = await readAutoparksState();
      const v2 = await readAutoparksV2State().catch(() => null);
      const plans: PlannedCarChange[] = [];
      for (const g of groupStockEntries(changes.entries, meta.pathDisplay || root).values()) {
        const plan = await planGroup(client, state, owner, g, meta.pathDisplay || root, v2);
        if (plan) plans.push(plan);
      }
      if (plans.length) {
        const stats = await mutateAutoparksState((s) => {
          const r = applyPlannedChanges(s, plans);
          const any = r.linked + r.filesAdded + r.filesRemoved + r.fieldsFilled > 0 || plans.some((p) => p.link);
          return { result: r, write: any };
        });
        result.linked += stats.linked;
        result.filesAdded += stats.filesAdded;
        result.filesRemoved += stats.filesRemoved;
        result.fieldsFilled += stats.fieldsFilled;
      }
      nextCursors[root] = { cursor: changes.cursor, updatedAt: new Date().toISOString() };
      result.roots.push({ root, entries: changes.entries.length, full: changes.full });
    } catch (err) {
      result.ok = false;
      result.error = err instanceof Error ? err.message.slice(0, 200) : "sync_failed";
      result.roots.push({ root, entries: 0, full: false, skipped: "error" });
    }
  }
  if (Object.keys(nextCursors).length) {
    await mutateLogisticsJsonFile(SYNC_FILE, (raw) => {
      const prev = ((raw as { roots?: SyncCursors } | null)?.roots ?? {}) as SyncCursors;
      return { next: { version: 1, roots: { ...prev, ...nextCursors } }, result: undefined };
    });
  }
  return result;
}

/**
 * Jaunam auto: atrod vai izveido /STOCK mapi, saglabā id un nolasa info.txt/dokumentus.
 * Kļūdas tikai žurnālā - auto izveide no tā neatkarīga.
 */
export async function linkAutoparksCarToDropbox(carId: string, opts: { create?: boolean } = {}): Promise<{ linked: boolean; path?: string; error?: string }> {
  const client = autoparksDropboxEnabled() ? getDropboxClient() : null;
  if (!client) return { linked: false, error: "dropbox_not_configured" };
  try {
    const state = await readAutoparksState();
    const car = state.cars.find((c) => c.id === carId);
    if (!car) return { linked: false, error: "not_found" };
    const v2 = await readAutoparksV2State().catch(() => null);
    const eff = effectiveAutoparksCar(car, v2?.cars[car.id]);
    // Bez VIN mapi automātiski neveidojam (nosaukums vēlāk nesakristu); to izdara pirmā faila augšupielāde.
    // VIN, kas labots tikai Pamatdati UI (v2.fields.vin, sk. j30), der esošas mapes atrašanai, bet mapi pēc tā neveidojam.
    const create = opts.create !== false && Boolean(vinTail(car.vin));
    const vin = car.vin.trim() || eff.vin.trim();
    // 20.11 audits: piesaistīta tukša mape, bet ir cita ar šo VIN un failiem -> pārsaista (neko nedzēš).
    const folder = await resolveAutoparksCarFolder(client, { ...car, vin }, { create, relinkEmpty: true });
    if (!folder) return { linked: false };
    const listing = await client.listAll(folder.path, { recursive: false });
    const meta = await client.getMetadata(folder.id);
    const owner = ownerOf(eff);
    const plan = await planGroup(client, { ...state, cars: state.cars.map((c) => (c.id === carId ? { ...c, dropboxFolderId: folder.id } : c)) }, owner, {
      name: meta?.name ?? folder.path.split("/").pop() ?? "",
      folder: meta,
      files: listing.entries.filter((e) => e.tag === "file"),
      deleted: [],
    }, "", v2);
    const linkPlan: PlannedCarChange = plan ?? { carId, link: null, fill: {}, addFiles: [], removeDropboxIds: [] };
    linkPlan.link = folder.replaces ? { id: folder.id, path: folder.path, replaces: folder.replaces } : { id: folder.id, path: folder.path };
    await mutateAutoparksState((s) => ({ result: applyPlannedChanges(s, [linkPlan]) }));
    const { ensureAutoparksAuctionFillAfterDropboxLink } = await import("@/lib/iriss-autoparks-auction-fill-server");
    await ensureAutoparksAuctionFillAfterDropboxLink(carId, { id: "dropbox", name: SYNC_ACTOR }).catch(() => null);
    return { linked: true, path: folder.path };
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 200) : "link_failed";
    console.warn("[autoparks dropbox link]", msg);
    return { linked: false, error: msg };
  }
}

/** Vienas bilžu apakšmapes (`bildes-izsole`/`LR`/iPhone) saturs; [], ja mapes nav vai tā ir tukša. */
export async function listAutoparksStockSubfolderPhotos(client: DropboxClient, carFolderPath: string, subfolder: string): Promise<DropboxEntry[]> {
  try {
    const sub = await client.getMetadata(`${carFolderPath.replace(/\/+$/, "")}/${subfolder}`);
    if (sub?.tag !== "folder") return [];
    const { entries } = await client.listAll(sub.pathDisplay, { recursive: false });
    return entries.filter((e) => e.tag === "file" && e.id && isStockPhoto(e.name));
  } catch {
    return [];
  }
}

/** Apakšmapes, kuru nosaukums satur "iphone" (telefona kadri, bez fiksēta nosaukuma) - viena grupa katrai. */
async function listIphoneLikeStockPhotoGroups(client: DropboxClient, carFolderPath: string): Promise<DropboxEntry[][]> {
  try {
    const { entries } = await client.listAll(carFolderPath, { recursive: false });
    const folders = entries.filter((e) => e.tag === "folder" && e.name.toLowerCase().includes("iphone"));
    const groups: DropboxEntry[][] = [];
    for (const f of folders) {
      const sub = await client.listAll(f.pathDisplay, { recursive: false }).catch(() => ({ entries: [] as DropboxEntry[] }));
      groups.push(sub.entries.filter((e) => e.tag === "file" && e.id && isStockPhoto(e.name)));
    }
    return groups;
  } catch {
    return [];
  }
}

/**
 * Auto bildes grupās (J36 struktūra, J39 LABOJUMS): prioritārā secībā `bildes-izsole` (virslīmenis),
 * `bildes-izsole/LR`, "iPhone" apakšmapes; `bildes-canon` NETIEK lietota. Ja nekur nekā nav, fallback
 * uz vecās struktūras (saknes bildes) vienu grupu.
 */
export async function listAutoparksStockPhotoGroups(client: DropboxClient, carFolderPath: string): Promise<DropboxEntry[][]> {
  const path = carFolderPath.replace(/\/+$/, "");
  const izsole = await listAutoparksStockSubfolderPhotos(client, path, "bildes-izsole");
  const izsoleLR = await listAutoparksStockSubfolderPhotos(client, `${path}/bildes-izsole`, "LR");
  const iphone = await listIphoneLikeStockPhotoGroups(client, path);
  const groups = [izsole, izsoleLR, ...iphone].filter((g) => g.length > 0);
  if (groups.length) return groups;
  const { entries } = await client.listAll(path, { recursive: false });
  return [entries.filter((e) => e.tag === "file" && e.id && isStockPhoto(e.name))];
}

/**
 * J36: zināmie VIN -> īstā /STOCK mape, apstiprināts 2026-10-24 pēc Dropbox dokumentu VIN (AUTO1
 * pirkuma rēķini/pasūtījuma apstiprinājumi mapē `doc/`). Skat. j36-REPORT.md.
 */
export const AUTOPARKS_V2_KNOWN_RELINKS: ReadonlyArray<{ vin: string; newFolderPath: string }> = [
  { vin: "WDF63981313773018", newFolderPath: "/STOCK/Mercedes Viano 2012 brūns – N1 – A1" },
  { vin: "WDF63981313821931", newFolderPath: "/STOCK/Mercedes Viano 2013 pelēks – N1 – A1" },
  { vin: "WDF63981313785181", newFolderPath: "/STOCK/Mercedes Viano brūns A1 6 vietas" },
  { vin: "WDF63981313881744", newFolderPath: "/STOCK/Mercedes Viano melns 2014 8 seats" },
  { vin: "W1V44781313698400", newFolderPath: "/STOCK/Mercedes V-Class V300d Kapteinis" },
  // J39: BMW 220d (ap-4c72861d-c27b-437a-ae9d-44c98fbc4b16) nebija saistīts vispār; mērķa mape jau
  // satur bildes+dokumentus (VIN apstiprināts no doc/OFICIALA_DILERA_DATI_WBA6X310305V99966.pdf).
  { vin: "WBA6X310305V99966", newFolderPath: "/STOCK/BMW 220d Gran Tourer 2022 balts – V99966 – A1" },
];

export type AutoparksV2RelinkResult = { vin: string; carId: string; from: string; to: string; applied: boolean; reason?: string };

/**
 * J36/J39: VIENREIZĒJS pārpiesaistes trigeris zināmajiem auto (Viano/V300d/BMW 220d), kas pēc IRISS
 * 24.10 pārkārtošanas varēja tikt sasaistīti tukšām jaundzimušām mapēm (vai nebija saistīti vispār).
 * Droši palaist atkārtoti - maina tikai tad, ja auto šobrīd piesaistīts TUKŠAI (0 failu) mapei vai nav
 * saistīts vispār; citādi ziņo iemeslu un neko nemaina. `opts.dryRun` - tikai atgriež plānu, neko nerakstot.
 */
export async function relinkKnownAutoparksV2Folders(actorName: string, opts: { dryRun?: boolean } = {}): Promise<AutoparksV2RelinkResult[]> {
  const client = autoparksDropboxEnabled() ? getDropboxClient() : null;
  if (!client) return [];
  const out: AutoparksV2RelinkResult[] = [];
  for (const plan of AUTOPARKS_V2_KNOWN_RELINKS) {
    const state = await readAutoparksState();
    const v2State = await readAutoparksV2State();
    // VIN var būt labots vēlāk Pamatdati UI (v2.fields.vin), v1 car.vin paliekot tukšs - skat. j30.
    const car = state.cars.find((c) => (carV2Of(v2State, c.id).fields.vin || c.vin).toUpperCase() === plan.vin);
    if (!car) {
      out.push({ vin: plan.vin, carId: "", from: "", to: plan.newFolderPath, applied: false, reason: "car_not_found" });
      continue;
    }
    const target = await client.getMetadata(plan.newFolderPath).catch(() => null);
    if (target?.tag !== "folder") {
      out.push({ vin: plan.vin, carId: car.id, from: car.dropboxFolderPath ?? "", to: plan.newFolderPath, applied: false, reason: "target_not_found" });
      continue;
    }
    if (car.dropboxFolderId === target.id) {
      out.push({ vin: plan.vin, carId: car.id, from: car.dropboxFolderPath ?? "", to: plan.newFolderPath, applied: false, reason: "already_linked" });
      continue;
    }
    if (car.dropboxFolderId) {
      const old = await client.getMetadata(car.dropboxFolderId).catch(() => null);
      if (old?.tag === "folder") {
        // recursive listAll ietver arī tukšas apakšmapes (piem. `doc/`) kā "folder" ierakstus - tās
        // nav faili, tāpēc skaitām tikai failus; tukšas apakšmapes = mape ir tukša.
        const { entries } = await client.listAll(old.pathDisplay, { recursive: true }).catch(() => ({ entries: [] as DropboxEntry[] }));
        const fileEntries = entries.filter((e) => e.tag === "file");
        if (fileEntries.length > 0) {
          out.push({ vin: plan.vin, carId: car.id, from: car.dropboxFolderPath ?? "", to: plan.newFolderPath, applied: false, reason: "old_folder_not_empty" });
          continue;
        }
      }
    }
    const from = car.dropboxFolderPath ?? "";
    if (opts.dryRun) {
      out.push({ vin: plan.vin, carId: car.id, from, to: target.pathDisplay, applied: false, reason: "dry_run" });
      continue;
    }
    await mutateAutoparksState((s) => {
      const idx = s.cars.findIndex((c) => c.id === car.id);
      if (idx < 0) return { result: null };
      const prevName = s.cars[idx]!.dropboxFolderPath?.split("/").pop() ?? "(nesaistīts)";
      const nextName = target.pathDisplay.split("/").pop() ?? target.pathDisplay;
      s.cars[idx] = { ...s.cars[idx]!, dropboxFolderId: target.id, dropboxFolderPath: target.pathDisplay, updatedAt: new Date().toISOString() };
      s.events.push({ id: `ae-${randomUUID()}`, carId: car.id, at: new Date().toISOString(), actorName, text: `Dropbox mape pārpiesaistīta (J36): "${prevName}" -> "${nextName}"` });
      return { result: null, write: true };
    });
    out.push({ vin: plan.vin, carId: car.id, from, to: target.pathDisplay, applied: true });
  }
  return out;
}
