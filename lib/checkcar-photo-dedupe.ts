import "server-only";

/**
 * CheckCar.vin foto dublikāti: viena un tā pati bilde lapā ir ar vairākiem URL (sīktēls + pilnais izmērs,
 * divos blokos). Izmet TIKAI pilnīgi identisku bildi (`isIdenticalPhoto`, bez apgriezuma meklēšanas);
 * līdzīgs kadrs vienmēr paliek. No diviem identiskiem paliek lielākais. Kļūda = paliek viss.
 */
import sharp from "sharp";

import { readCcVinPhotoJpeg } from "@/lib/admin-cc-vin-photo-store";
import type { CcVinBlockState } from "@/lib/cc-vin-report";
import { normalizeCcVinPhotoGroups, syncCcVinPhotoGroupsAndFlat } from "@/lib/cc-vin-photo-types";
import { CHECKCAR_GROUP_PREFIX, type CheckcarAttachPhoto } from "@/lib/checkcar-full-report";
import { grayThumb, isIdenticalPhoto, type GrayThumb } from "@/lib/photo-identity";

type Fingerprint = { thumb: GrayThumb; pixels: number };

/** Partijas nāk pa 4 bildēm: bez keša katra partija no jauna lasītu visas iepriekšējās no Blob. */
const CACHE_MAX = 600;
const cache = new Map<string, Fingerprint>();

async function fingerprint(jpeg: Buffer): Promise<Fingerprint | null> {
  const thumb = await grayThumb(jpeg);
  if (!thumb) return null;
  const meta = await sharp(jpeg).metadata();
  return { thumb, pixels: (meta.width ?? 0) * (meta.height ?? 0) };
}

function remember(key: string, fp: Fingerprint): void {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, fp);
}

/** Pēc augšupielādes: bilde jau ir atmiņā, vēlāk to nav jālasa no krātuves. */
export async function noteCheckcarPhotoUploaded(session: string, photoId: string, jpeg: Buffer): Promise<void> {
  const fp = await fingerprint(jpeg).catch(() => null);
  if (fp) remember(`${session}/${photoId}`, fp);
}

async function load(session: string, photoId: string): Promise<Fingerprint | null> {
  const key = `${session}/${photoId}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const jpeg = await readCcVinPhotoJpeg(session, photoId).catch(() => null);
  const fp = jpeg ? await fingerprint(jpeg).catch(() => null) : null;
  if (fp) remember(key, fp);
  return fp;
}

export type CheckcarDedupePlan = {
  /** Pievienojamās bildes. */
  keep: CheckcarAttachPhoto[];
  /** Galerijā esošā mazākā kopija -> tā pati bilde lielākā izmērā. */
  replace: Map<string, CheckcarAttachPhoto>;
  dropped: number;
};

export async function planCheckcarPhotoDedupe(
  session: string,
  block: CcVinBlockState,
  photos: readonly CheckcarAttachPhoto[],
): Promise<CheckcarDedupePlan> {
  const existing = normalizeCcVinPhotoGroups(block.photoGroups, block.photos)
    .filter((g) => g.title.startsWith(CHECKCAR_GROUP_PREFIX))
    .flatMap((g) => g.photos.map((p) => p.id));
  const known: { id: string; fp: Fingerprint; incoming: number | null }[] = [];
  for (let i = 0; i < existing.length; i += 8) {
    const part = existing.slice(i, i + 8);
    const fps = await Promise.all(part.map((id) => load(session, id)));
    fps.forEach((fp, j) => {
      if (fp) known.push({ id: part[j]!, fp, incoming: null });
    });
  }

  const keep: CheckcarAttachPhoto[] = [];
  const replace = new Map<string, CheckcarAttachPhoto>();
  let dropped = 0;
  for (const photo of photos) {
    if (existing.includes(photo.id)) continue;
    const fp = await load(session, photo.id);
    const twin = fp ? known.find((k) => isIdenticalPhoto(k.fp.thumb, fp.thumb)) : undefined;
    if (!fp || !twin) {
      keep.push(photo);
      if (fp) known.push({ id: photo.id, fp, incoming: keep.length - 1 });
      continue;
    }
    dropped += 1;
    if (fp.pixels <= twin.fp.pixels) continue;
    if (twin.incoming != null) keep[twin.incoming] = { ...photo, title: keep[twin.incoming]!.title };
    else replace.set(twin.id, photo);
    twin.fp = fp;
  }
  return { keep, replace, dropped };
}

/** Ieliek lielāko kopiju mazākās vietā (secība un grupa paliek). */
export function applyCheckcarPhotoReplacements(
  block: CcVinBlockState,
  replace: ReadonlyMap<string, CheckcarAttachPhoto>,
): CcVinBlockState {
  if (replace.size === 0) return block;
  const groups = normalizeCcVinPhotoGroups(block.photoGroups, block.photos).map((g) => ({
    ...g,
    photos: g.photos.map((p) => {
      const next = replace.get(p.id);
      return next ? { id: next.id, ...(next.sourceUrl ? { sourceUrl: next.sourceUrl } : {}) } : p;
    }),
  }));
  return { ...block, ...syncCcVinPhotoGroupsAndFlat(groups) };
}
