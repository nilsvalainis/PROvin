import type { DropboxClient, DropboxEntry } from "@/lib/dropbox-client";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

/**
 * Viena Dropbox mape katram VIN (Nils 02.12: «Dublikātus nevajag»). Mapes nosaukums var saturēt marku / modeli /
 * numuru / datumu / produktu, bet meklēšana vienmēr notiek pēc VIN: ja mape ar šo VIN jau ir jebkur `/_PROv`
 * (saknē vai AUDITI / BUSINESS / MINI / DILERA DATI), fails iet tur, nevis jaunā mapē.
 *
 * Arhīva / servisa mapes (sākas ar «_», piem. `_Arhīvs`, `_dubultmapes-arhivs`, `_DĪLERA DATI_ARHĪVS`) neskata -
 * tās ir Nila rokām sakārtotas, tur neko neraksta.
 */

/** Produktu virsmapes `/_PROv` iekšā (sk. `order-dropbox-folder` CATEGORY_DIR). Secība = prioritāte, ja trāpījumi vairāki. */
export const PROV_PRODUCT_DIRS = ["BUSINESS", "AUDITI", "MINI", "DILERA DATI"] as const;

/**
 * Arhīvs `/_PROv/_Arhīvs/<Marka Modelis VIN>` (05.12, Nils): pabeigtās mapes. Tajā neraksta, bet pēc VIN MEKLĒ -
 * citādi nākamais pasūtījums ar to pašu VIN izveidotu otru mapi (viens VIN = viena mape). Prioritāte zemākā.
 */
export const PROV_ARCHIVE_DIR = "_Arhīvs";

function provRoot(env: Record<string, string | undefined>): string {
  const p = (env.PROV_ORDERS_DROPBOX_ROOT?.trim() || "/_PROv").replace(/\/+$/, "");
  return p.startsWith("/") ? p : `/${p}`;
}

/** Lielie burti, bez garumzīmēm (Š -> S), lai «ŠKODA»/«Škoda» un «VIN:» / «VIN» priedēklis netraucē. */
function nameTokens(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

/**
 * Vai mapes nosaukumā ir šis pilnais VIN kā atsevišķs vārds. Pieļauj arī salipušu priedēkli «VINWBA…»
 * (Dropbox ir mape «BMW 540I XDRIVE VINWBAJB5101HWA75406»).
 */
export function folderNameHasVin(name: string, vin: string): boolean {
  const v = normalizeVin(vin);
  if (!isValidVin(v)) return false;
  return nameTokens(name).some((t) => t === v || (t.length === v.length + 3 && t === `VIN${v}`));
}

/** Arhīva / servisa mape - tajā neraksta un to neizmanto kā pasūtījuma mapi. */
export function isProvServiceFolderName(name: string): boolean {
  return name.trim().startsWith("_");
}

export type VinFolderCandidate = { id: string; name: string; path: string; dir: string };

/**
 * No visām `/_PROv` mapēm izvēlas to, kurā raksta. Prioritāte: produktu virsmapes (jaunā kārtība, BUSINESS >
 * AUDITI > MINI > DILERA DATI), tad sakne (vecās Nila mapes). Vienā līmenī - pēc nosaukuma (stabils rezultāts).
 */
export function pickVinFolder(candidates: readonly VinFolderCandidate[], vin: string, rootDir: string): VinFolderCandidate | null {
  const hits = candidates.filter((c) => !isProvServiceFolderName(c.name) && folderNameHasVin(c.name, vin));
  if (!hits.length) return null;
  const rank = (c: VinFolderCandidate) => {
    if (c.dir.toLowerCase() === `${rootDir}/${PROV_ARCHIVE_DIR}`.toLowerCase()) return 1000;
    const i = PROV_PRODUCT_DIRS.findIndex((d) => `${rootDir}/${d}`.toLowerCase() === c.dir.toLowerCase());
    return i >= 0 ? i : PROV_PRODUCT_DIRS.length;
  };
  return [...hits].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))[0] ?? null;
}

async function listChildFolders(client: DropboxClient, dir: string): Promise<VinFolderCandidate[]> {
  let entries: DropboxEntry[];
  try {
    entries = (await client.listAll(dir, { recursive: false, maxPages: 20 })).entries;
  } catch {
    return []; // virsmapes vēl nav (piem. MINI) - nav ko meklēt
  }
  return entries
    .filter((e) => e.tag === "folder")
    .map((e) => ({ id: e.id, name: e.name, path: e.pathDisplay || `${dir}/${e.name}`, dir }));
}

/**
 * Esošā pasūtījuma mape pēc VIN visā `/_PROv` (sakne + produktu virsmapes, bez `_` arhīviem). Tikai lasa.
 * null - VIN nederīgs vai mapes nav.
 */
export async function findOrderFolderByVin(
  client: DropboxClient,
  vin: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): Promise<VinFolderCandidate | null> {
  const v = normalizeVin(vin ?? "");
  if (!isValidVin(v)) return null;
  const root = provRoot(env);
  const dirs = [...PROV_PRODUCT_DIRS.map((d) => `${root}/${d}`), root, `${root}/${PROV_ARCHIVE_DIR}`];
  const lists = await Promise.all(dirs.map((d) => listChildFolders(client, d)));
  return pickVinFolder(lists.flat(), v, root);
}

/**
 * Viens «atrodi vai izveido» vienlaikus katram VIN šajā procesā: paralēli avoti (LTAB + CSDD + dīlera dati +
 * foto) nedrīkst katrs izveidot savu mapi ar citu nosaukumu.
 */
const vinLocks = new Map<string, Promise<unknown>>();

export function withVinFolderLock<T>(vin: string | null | undefined, fn: () => Promise<T>): Promise<T> {
  const v = normalizeVin(vin ?? "");
  if (!isValidVin(v)) return fn();
  const prev = vinLocks.get(v) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  vinLocks.set(v, tail);
  void tail.then(() => {
    if (vinLocks.get(v) === tail) vinLocks.delete(v);
  });
  return run;
}
