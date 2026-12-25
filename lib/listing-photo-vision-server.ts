import "server-only";

import sharp from "sharp";

import { geminiGenerateJsonFromParts, getGeminiApiKeyFromEnv, resolveGeminiAdminModel, type GeminiUserPart } from "@/lib/admin-gemini";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { readDealerPhotoJpeg } from "@/lib/dealer-photos-server";
import {
  PHOTO_VISION_MAX_EDGE,
  PHOTO_VISION_SYSTEM,
  buildPhotoVisionResult,
  collectVisionPhotos,
  spreadOrder,
  visionPhotoCaption,
  visionQuota,
  type VisionPhoto,
} from "@/lib/listing-photo-vision";
import { grayThumb, isIdenticalPhoto, type GrayThumb } from "@/lib/photo-identity";

/** Vienlaikus lasāmās bildes. */
const READ_BATCH = 4;
/** Vienā pieprasījumā ietilpst 20 MB kopā ar base64 pieaugumu (oficiālais ierobežojums). */
const MAX_REQUEST_IMAGE_BYTES = 13_000_000;

type Loaded = { photo: VisionPhoto; jpeg: Buffer; thumb: GrayThumb | null };

async function load(sessionId: string, photo: VisionPhoto): Promise<Loaded | null> {
  try {
    const src = await readDealerPhotoJpeg(sessionId, photo.id);
    if (!src) return null;
    const jpeg = await sharp(src, { failOn: "none" })
      .rotate()
      .resize(PHOTO_VISION_MAX_EDGE, PHOTO_VISION_MAX_EDGE, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    return { photo, jpeg, thumb: await grayThumb(jpeg) };
  } catch {
    return null;
  }
}

export type PhotoVisionRun = { text: string; notes: string[]; detail: string };

/**
 * Viens modeļa izsaukums ar pasūtījuma bildēm. Modelis saņem tikai bildes un to laiku - ne sludinājuma tekstu, ne citus
 * laukus, lai aprakstu nevar «paņemt» no turienes. Krātuvē neko nemaina.
 */
export async function runListingPhotoVision(sessionId: string, blocks: WorkspaceSourceBlocks, limit: number): Promise<PhotoVisionRun> {
  if (!getGeminiApiKeyFromEnv()) throw new Error("Serverī nav Gemini atslēgas.");
  const all = collectVisionPhotos(blocks);
  if (all.length === 0) throw new Error("Pasūtījumā nav pievienotu bilžu - vispirms pievieno tās foto laukam.");
  const bySet = (set: VisionPhoto["set"]) => all.filter((p) => p.set === set);
  const quota = visionQuota(bySet("current").length, bySet("archive").length, limit);

  const chosen: Loaded[] = [];
  let duplicates = 0;
  let bytes = 0;
  /** Pašreizējā bilde, kas identiska arhīvā esošai - operatoram svarīga zīme. */
  const reused: string[] = [];
  const take = async (set: VisionPhoto["set"], count: number) => {
    let taken = 0;
    const order = spreadOrder(bySet(set), count);
    for (let next = 0; next < order.length && taken < count; ) {
      const batch = order.slice(next, next + Math.min(READ_BATCH, count - taken));
      next += batch.length;
      const part = await Promise.all(batch.map((p) => load(sessionId, p)));
      for (const item of part) {
        if (!item) continue;
        const twin = item.thumb ? chosen.find((c) => c.thumb && isIdenticalPhoto(c.thumb, item.thumb!)) : undefined;
        if (twin) {
          duplicates += 1;
          if (twin.photo.set !== item.photo.set) reused.push(`${twin.photo.adminLabel} = ${item.photo.adminLabel}`);
          continue;
        }
        if (bytes + item.jpeg.length > MAX_REQUEST_IMAGE_BYTES) return;
        bytes += item.jpeg.length;
        chosen.push(item);
        taken += 1;
      }
    }
  };
  await take("current", quota.current);
  await take("archive", quota.archive);
  if (chosen.length === 0) throw new Error("Bildes neizdevās nolasīt - AI netika saukts.");

  const parts: GeminiUserPart[] = chosen.flatMap((c, i) => [
    { text: visionPhotoCaption(i + 1, c.photo) },
    { inlineData: { mimeType: "image/jpeg", data: c.jpeg.toString("base64") } },
  ]);
  parts.push({ text: `Bilžu skaits: ${chosen.length}. Atbildi ar JSON.` });
  // Vienmēr Smart (Gemini Flash): izmēģinājuma izmaksas ir paredzamas neatkarīgi no ✨ izvēles.
  const raw = await geminiGenerateJsonFromParts({ model: resolveGeminiAdminModel("flash"), systemInstruction: PHOTO_VISION_SYSTEM, parts });
  const result = buildPhotoVisionResult(raw, chosen.map((c) => c.photo));
  if (!result) throw new Error("AI bildes apskatīja, bet lietojamu tekstu neuzrakstīja. Lauks paliek neskarts.");

  const current = chosen.filter((c) => c.photo.set === "current").length;
  const head = `NEAPSTIPRINĀTS. Apskatītas ${chosen.length} no ${all.length} bildēm (sludinājums ${current}, arhīvs ${chosen.length - current}${duplicates ? `, dublikāti ${duplicates}` : ""}).`;
  const detail = [
    head,
    result.notes.length ? `Pārbaudi: ${result.notes.join(" ")}` : "Atsevišķu novērojumu nav.",
    reused.length ? `Sludinājumā ir veca bilde: ${reused.slice(0, 3).join("; ")}.` : "",
    "Labo tekstu vai ar ✨ ieraksti «apstiprinu».",
  ]
    .filter(Boolean)
    .join(" ");
  return { ...result, detail };
}
