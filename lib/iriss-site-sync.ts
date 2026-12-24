import "server-only";

import { createHash, createHmac, randomBytes } from "node:crypto";
import { getDropboxClient } from "@/lib/dropbox-client";
import { emptyV2Web, type AutoparksCarV2, type V2WebSync } from "@/lib/iriss-autoparks-v2";
import { autoparksV2StockPhotoCandidates, type StockPhotoCandidate } from "@/lib/iriss-autoparks-v2-photo";
import { readAutoparksV2Car, readAutoparksV2State, updateCarV2, type AutoparksV2Actor } from "@/lib/iriss-autoparks-v2-store";
import {
  adoptSiteValues,
  buildSiteFields,
  SITE_URL,
  siteClearKeys,
  siteDiffRows,
  siteKeepValues,
  sitePageKeys,
  siteStateDiff,
  siteKeepsPhotos,
  sitePhotoOrder,
  siteState,
  type SiteCandidate,
  type SiteCurrent,
  type SiteDiffRow,
} from "@/lib/iriss-site";

/** Bildes vienā pieprasījumā: lai ietilptu Vercel laikā un cilnē būtu redzama gaita. */
const PHOTOS_PER_CALL = 4;
const TIMEOUT_MS = 25_000;

/**
 * Savienojuma noslēpums. Ja `DZA_SYNC_SECRET` nav, produkcijā to atvasina no releja atslēgas (vienvirziena,
 * pati atslēga mājaslapas serverī nenonāk). Mainot releja atslēgu, jāatjauno arī fails mājaslapas pusē.
 */
export function siteSyncSecret(env: Record<string, string | undefined> = process.env): string {
  const own = (env.DZA_SYNC_SECRET ?? "").trim();
  if (own) return own;
  const relay = (env.IRISS_LISTINGS_RELAY_TOKEN ?? "").trim();
  return env.VERCEL_ENV === "production" && relay.length >= 16 ? createHmac("sha256", relay).update("iriss-site-sync-v1", "utf8").digest("hex") : "";
}
const secret = () => siteSyncSecret();
export const siteSyncConfigured = () => secret().length >= 32;

const sha = (v: unknown) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

/** Paraksts pār laiku, vienreizējo kodu un pieprasījuma tekstu. */
export function signSiteRequest(key: string, time: string, nonce: string, body: string): string {
  return createHmac("sha256", key).update(`${time}\n${nonce}\n${body}`, "utf8").digest("hex");
}

/** Bildes atslēga mājaslapai: Dropbox id pašu neatklāj. */
export const sitePhotoKey = (dropboxId: string) => sha(`1:${dropboxId}`).slice(0, 40);

type Reply = {
  ok: boolean;
  error: string;
  data: {
    id?: number;
    plink?: string;
    photos?: number;
    status?: number;
    current?: SiteCurrent;
    candidates?: SiteCandidate[];
    diff?: unknown;
    missing?: string[];
  };
};

async function call(body: Record<string, unknown>): Promise<Reply> {
  const text = JSON.stringify(body);
  const time = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  try {
    const res = await fetch(`${SITE_URL}/iriss_sync`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "X-Iriss-Time": time,
        "X-Iriss-Nonce": nonce,
        "X-Iriss-Sign": signSiteRequest(secret(), time, nonce, text),
      },
      body: text,
    });
    const data = (await res.json().catch(() => null)) as (Reply["data"] & { ok?: boolean; error?: string }) | null;
    if (!data) return { ok: false, error: "savienojums", data: {} };
    return { ok: res.ok && data.ok === true, error: res.ok ? "" : data.error || "savienojums", data };
  } catch {
    return { ok: false, error: "savienojums", data: {} };
  }
}

export type SiteSyncChoice = { siteId: number; confirm: boolean } | "new" | null;

export type SiteSyncResult =
  | { state: "not_configured" }
  | { state: "hidden" }
  | { state: "sent" }
  | { state: "candidates"; candidates: SiteCandidate[] }
  | { state: "diff"; siteId: number; diff: SiteDiffRow[]; photos: number }
  | { state: "photos"; done: number; total: number; skip: string[] }
  | { state: "error"; error: string };

const SYNC_ACTOR: AutoparksV2Actor = { id: "majaslapa", name: "Mājaslapa" };

const emptySync = (): V2WebSync => ({
  siteId: 0,
  slug: "",
  created: false,
  contentHash: "",
  stateHash: "",
  photosHash: "",
  sentKeys: [],
  descBase: "",
  keep: {},
  pageKeys: [],
  sitePhotos: 0,
  at: "",
  error: "",
});

async function saveSync(carId: string, patch: Partial<V2WebSync>, event = ""): Promise<AutoparksCarV2> {
  return updateCarV2(
    carId,
    (c) => {
      const web = c.web ?? emptyV2Web();
      c.web = { ...web, sync: { ...(web.sync ?? emptySync()), ...patch } };
      return { result: c, write: true, history: event ? [{ field: "web.sync", from: "", to: event }] : [] };
    },
    SYNC_ACTOR,
  );
}

const stateHashOf = (s: ReturnType<typeof siteState>) => (s.visible ? `1${s.soon ? 1 : 0}${s.reserved ? 1 : 0}` : "0");

async function sitePhotoJpeg(dropboxId: string): Promise<Buffer | null> {
  const client = getDropboxClient();
  if (!client) return null;
  try {
    const sharp = (await import("sharp")).default;
    return await sharp((await client.download(dropboxId)).bytes, { failOn: "none" })
      .rotate()
      .resize(1600, 1200, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}

/**
 * Nosūta vienu auto uz mājaslapu - tikai to, kas mainījies kopš pēdējās reizes.
 * `auto` (statusa vai datu maiņa Autoparkā): tikai jau publicētam auto, bildes un jaunu sasaisti neaiztiek.
 * Esošu auto sasaista divos soļos: vispirms atšķirības (`diff`), ieraksta tikai ar `confirm`.
 */
export async function syncCarToSite(
  carId: string,
  opts: { auto?: boolean; choice?: SiteSyncChoice; skip?: readonly string[] } = {},
): Promise<SiteSyncResult> {
  const fail = async (error: string): Promise<SiteSyncResult> => {
    await saveSync(carId, { error });
    return { state: "error", error };
  };
  const found = await readAutoparksV2Car(carId);
  if (!found) return { state: "error", error: "not_found" };
  const { car } = found;
  let v2 = found.v2;
  const state = siteState(car, v2);
  const stateHash = stateHashOf(state);
  const linked = Boolean(v2.web?.sync?.siteId);
  if (!linked && (!state.visible || opts.auto)) return { state: "hidden" };
  if (!siteSyncConfigured()) return { state: "not_configured" };
  if (opts.auto && !v2.web!.sync!.stateHash) return { state: "hidden" };

  // 1. Paslēpts vai pārdots: mājaslapā tikai noņem, neko citu nesūta.
  if (!state.visible) {
    const sync = v2.web!.sync!;
    if (sync.stateHash === "0" && !sync.error) return { state: "hidden" };
    const r = await call({ action: "unpublish", iriss_id: carId });
    if (!r.ok) return fail(r.error);
    await saveSync(carId, { stateHash, error: "", at: new Date().toISOString() }, sync.stateHash === "0" ? "" : "Noņemts no lapas");
    return { state: "hidden" };
  }

  // 2. Sasaiste: esošs auto pēc izvēles vai jauns.
  if (!linked) {
    const fields = buildSiteFields(car, v2);
    const choice = opts.choice ?? null;
    if (choice && choice !== "new") {
      const dry = await call({ action: "upsert", iriss_id: carId, dry_run: true, dza_id: choice.siteId, fields });
      if (!dry.ok) return fail(dry.error);
      if (!choice.confirm) {
        const photos = dry.data.photos ?? 0;
        return { state: "diff", siteId: choice.siteId, diff: [...siteDiffRows(dry.data.diff), ...siteStateDiff(dry.data, state, v2.web?.photoIds ?? null)], photos };
      }
      const link = await call({ action: "link", iriss_id: carId, dza_id: choice.siteId });
      if (!link.ok) return fail(link.error);
      const cur = link.data.current ?? dry.data.current;
      v2 = await updateCarV2(
        carId,
        (c) => {
          const web = c.web ?? emptyV2Web();
          const next = cur ? adoptSiteValues(web, cur, c.purchase.vat.mode) : web;
          c.web = {
            ...next,
            sync: {
              ...emptySync(),
              siteId: link.data.id ?? choice.siteId,
              slug: link.data.plink ?? "",
              sitePhotos: link.data.photos ?? 0,
              descBase: cur?.description.trim() ?? "",
              keep: siteKeepValues(dry.data.diff),
              pageKeys: [...sitePageKeys(dry.data.diff), ...(cur?.description.trim() ? ["description_lv"] : [])],
            },
          };
          return { result: c, write: true, history: [{ field: "web.sync", from: "", to: "Sasaistīts ar esošu auto lapā" }] };
        },
        SYNC_ACTOR,
      );
    } else {
      if (!choice) {
        const dry = await call({ action: "upsert", iriss_id: carId, dry_run: true, fields });
        if (!dry.ok) return fail(dry.error);
        if (dry.data.candidates?.length) return { state: "candidates", candidates: dry.data.candidates };
      }
      const made = await call({ action: "upsert", iriss_id: carId, create: choice === "new", fields });
      if (!made.ok) return fail(made.error);
      v2 = await saveSync(carId, { ...emptySync(), siteId: made.data.id ?? 0, slug: made.data.plink ?? "", created: true }, "Izveidots lapā");
    }
  }

  // 3. Dati.
  const fields = buildSiteFields(car, v2);
  let sync = v2.web!.sync!;
  const clear = siteClearKeys(fields, sync.sentKeys);
  const contentHash = sha({ fields, clear });
  let changed = false;
  if (contentHash !== sync.contentHash) {
    const r = await call({ action: "upsert", iriss_id: carId, fields, hash: contentHash, ...(clear.length ? { clear } : {}) });
    if (!r.ok) {
      // Auto mājaslapā izdzēsts: nākamā saglabāšana sāk no jauna, nevis sūta nekurienē.
      if (r.error === "nav_sasaistits" && !opts.auto) await saveSync(carId, emptySync());
      return fail(r.error);
    }
    changed = true;
    v2 = await saveSync(carId, { contentHash: sha({ fields, clear: [] }), sentKeys: Object.keys(fields), slug: r.data.plink || sync.slug, error: "" });
    sync = v2.web!.sync!;
  }

  // 4. Bildes - tikai pēc «Saglabāt» un tikai, ja izvēle mainījusies.
  const web = v2.web!;
  let skipped = false;
  if (!opts.auto && !siteKeepsPhotos(web)) {
    const all = await autoparksV2StockPhotoCandidates(car, v2.fields.vin);
    const order = sitePhotoOrder(web.photoIds, all.map((c: StockPhotoCandidate) => c.id), v2.mainPhoto?.dropboxId ?? "");
    const skip = new Set(opts.skip ?? []);
    const ids = order.filter((id) => !skip.has(id));
    const photosHash = sha(order.map(sitePhotoKey));
    skipped = ids.length < order.length;
    if (ids.length && photosHash !== sync.photosHash) {
      const byKey = new Map(ids.map((id) => [sitePhotoKey(id), id]));
      const keys = [...byKey.keys()];
      const list = await call({ action: "photos", iriss_id: carId, keys });
      if (!list.ok) return fail(list.error);
      const missing = (list.data.missing ?? []).filter((k) => byKey.has(k));
      if (missing.length) {
        const batch = missing.slice(0, PHOTOS_PER_CALL);
        for (const key of batch) {
          const id = byKey.get(key)!;
          const jpeg = await sitePhotoJpeg(id);
          if (!jpeg) {
            skip.add(id);
            continue;
          }
          const up = await call({ action: "photos", iriss_id: carId, key, data: jpeg.toString("base64") });
          if (!up.ok) return fail(up.error);
        }
        return { state: "photos", done: keys.length - missing.length + batch.length, total: keys.length, skip: [...skip] };
      }
      // Ar izlaistu bildi nospiedumu neglabā - nākamajā saglabāšanā to mēģinās vēlreiz.
      await saveSync(carId, { photosHash: skipped ? "" : photosHash, sitePhotos: keys.length });
      changed = true;
    }
  }

  // 5. Redzamība, «Drīzumā», «Rezervēts».
  if (stateHash !== sync.stateHash) {
    const r = await call({ action: "status", iriss_id: carId, status: 1, freeocta: state.soon ? 1 : 0, freefuel: state.reserved ? 1 : 0 });
    if (!r.ok) return fail(r.error);
    changed = true;
  }
  if (changed || sync.error) await saveSync(carId, { stateHash, at: new Date().toISOString(), error: "" }, changed ? "Nosūtīts uz lapu" : "");
  return skipped ? { state: "error", error: "bilde" } : { state: "sent" };
}

/** Fona sūtīšana; ja pa to laiku auto stāvoklis atkal mainījies (piem. «Atsaukt»), nosūta pēdējo. */
async function autoSync(carId: string): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const r = await syncCarToSite(carId, { auto: true });
    if (r.state !== "sent" && r.state !== "hidden") return;
    const now = await readAutoparksV2Car(carId);
    const sync = now?.v2.web?.sync;
    if (!now || !sync?.stateHash || sync.stateHash === stateHashOf(siteState(now.car, now.v2))) return;
  }
}

async function runAfterResponse(job: () => Promise<void>): Promise<void> {
  const safe = () => job().catch((e) => console.error("[iriss-site]", e instanceof Error ? e.message : e));
  try {
    const { after } = await import("next/server");
    after(safe);
  } catch {
    await safe();
  }
}

/** Pēc statusa, cenas vai datu maiņas Autoparkā. Bez noslēpuma - nekas nenotiek; kļūda redzama cilnē «Mājaslapa». */
export async function queueSiteSync(carId: string): Promise<void> {
  if (!siteSyncConfigured()) return;
  await runAfterResponse(() => autoSync(carId));
}

/** Pēc CSDD reģistra ielases (nobraukums, akts -> «Drīzumā»): visi sasaistītie; nemainītos nesūta. */
export async function queueSiteSyncAll(): Promise<void> {
  if (!siteSyncConfigured()) return;
  await runAfterResponse(async () => {
    const state = await readAutoparksV2State();
    for (const [id, c] of Object.entries(state.cars)) if (c.web?.sync?.siteId) await autoSync(id);
  });
}

/** Pirms auto dzēšanas Autoparkā: noņem no lapas un atsaista. `false` = lapā palicis. */
export async function removeCarFromSite(carId: string): Promise<boolean> {
  const found = await readAutoparksV2Car(carId);
  if (!found?.v2.web?.sync?.siteId) return true;
  if (!siteSyncConfigured()) return false;
  if (!(await call({ action: "unpublish", iriss_id: carId })).ok) return false;
  return (await call({ action: "link", iriss_id: carId, dza_id: 0 })).ok;
}

/** «Atsaistīt» (piem. izvēlēts nepareizais auto): sludinājums lapā paliek, kāds ir. */
export async function unlinkCarFromSite(carId: string): Promise<{ ok: boolean; error: string }> {
  if (!siteSyncConfigured()) return { ok: false, error: "nav_iestatits" };
  const r = await call({ action: "link", iriss_id: carId, dza_id: 0 });
  if (!r.ok) return { ok: false, error: r.error };
  await updateCarV2(
    carId,
    (c) => {
      if (c.web) c.web = { ...c.web, show: false, sync: null };
      return { result: null, write: true, history: [{ field: "web.sync", from: "", to: "Atsaistīts no lapas" }] };
    },
    SYNC_ACTOR,
  );
  return { ok: true, error: "" };
}
