import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { adminGenerateRawTextWithWebSearch } from "@/lib/admin-ai-dispatch";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { readPrivateBlobText } from "@/lib/blob-read";
import type { OemOilInterval } from "@/lib/oem-oil-interval";
import {
  lookupOemOilWithTwoModels,
  oemOilLookupIsFresh,
  oemOilLookupKey,
  type OemOilLookup,
  type OemOilVehicle,
  type OemOilVerifier,
} from "@/lib/oem-oil-lookup";

/**
 * Ražotāja eļļas intervālu kešs (Nils 29.12, 3B): privāts Blob / lokāli disks `oem_oil_interval_cache/v1.json`.
 * Viens auto (modelis + dzinējs + gads) maksā vienu meklēšanu; avoti paliek kešā pārbaudei.
 */
const REL = "oem_oil_interval_cache/v1.json";
/** Meklēšana nedrīkst aizturēt dīlera datu darbu: pēc šī laika raksta «nav droši zināms» un kešā neko neliek. */
const LOOKUP_TIMEOUT_MS = 90_000;

type CacheDoc = { v: 1; entries: Record<string, OemOilLookup> };

const blobPath = (prefix: string): string => `${prefix.endsWith("/") ? prefix : `${prefix}/`}${REL}`;

function localFile(): string | null {
  const dir = getOrderDraftStorageDir();
  return dir && process.env.VERCEL !== "1" ? path.join(dir, REL) : null;
}

/** Fails, kura nav, ir tukšs kešs; lasīšanas kļūda met izņēmumu, lai to nepārrakstītu ar tukšu. */
async function readCache(): Promise<CacheDoc> {
  const blob = getOrderDraftBlobConfig();
  const file = localFile();
  let raw: string | null = null;
  if (blob) {
    const snap = await readPrivateBlobText({ pathname: blobPath(blob.prefix), token: blob.token });
    raw = snap.state === "ok" ? snap.text : null;
  } else if (file) {
    raw = await fs.readFile(file, "utf8").catch(() => null);
  }
  if (!raw) return { v: 1, entries: {} };
  const o = JSON.parse(raw) as CacheDoc;
  return { v: 1, entries: o?.entries && typeof o.entries === "object" ? o.entries : {} };
}

async function saveLookup(entry: OemOilLookup): Promise<void> {
  const doc = await readCache();
  doc.entries[entry.key] = entry;
  const body = JSON.stringify(doc);
  const blob = getOrderDraftBlobConfig();
  const file = localFile();
  if (blob) {
    await put(blobPath(blob.prefix), body, {
      access: "private",
      token: blob.token,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  } else if (file) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, body);
    await fs.rename(`${file}.tmp`, file);
  }
}

const warn = (what: string, e: unknown) => console.warn(`[oem-oil] ${what}`, e instanceof Error ? e.message : e);

const DEFAULT_VERIFIERS: readonly [OemOilVerifier, OemOilVerifier] = [
  {
    model: "gemini-flash",
    generate: (o) => adminGenerateRawTextWithWebSearch({ ...o, modelTier: "gemini-flash", skipLatvianPolish: true }),
  },
  {
    model: "claude-sonnet",
    generate: (o) =>
      adminGenerateRawTextWithWebSearch({ ...o, modelTier: "flash", temperature: 0.1, maxSearches: 4, skipLatvianPolish: true }),
  },
];

/** Kešs -> divu modeļu meklēšana. `null` = droši nav atrasts. Nekad nemet kļūdu. */
export async function resolveOemOilIntervalFromWeb(
  vehicle: OemOilVehicle | null,
  verifiers: readonly [OemOilVerifier, OemOilVerifier] = DEFAULT_VERIFIERS,
): Promise<OemOilInterval | null> {
  if (!vehicle) return null;
  try {
    const cached = (await readCache()).entries[oemOilLookupKey(vehicle)];
    if (cached && oemOilLookupIsFresh(cached, Date.now())) return cached.oem;
  } catch (e) {
    warn("cache_read_failed", e);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS);
  });
  const found = await Promise.race([lookupOemOilWithTwoModels({ vehicle, verifiers }), timeout]);
  clearTimeout(timer);
  if (!found) return null;
  // Tehniska kļūda (limits, taimauts) nav atbilde - to kešā neliek, nākamreiz meklē vēlreiz.
  if (found.oem || found.answers.every((a) => !a.error)) {
    await saveLookup(found).catch((e) => warn("cache_write_failed", e));
  }
  return found.oem;
}
