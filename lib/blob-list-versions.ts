import "server-only";

import { list } from "@vercel/blob";

/** Aizsardzība pret bezgalīgu lapošanu; 20 lapas = 20 000 faili vienā mapē. */
const MAX_PAGES = 20;

/**
 * Mapes augšējā līmeņa JSON failu versijas vienā (lapotā) `list` izsaukumā: faila nosaukums bez `.json` -> versija.
 *
 * Kāpēc: «vai kaut kas ir mainījies» simtiem pasūtījumu agrāk pārbaudīja ar atsevišķu GET katram failam
 * (vairumam 404). Versija ir uploadedAt + izmērs + etag, tāpēc nav atkarīga no servera pulksteņa.
 * Kļūda tiek mesta - izsaucējs tad lasa pa vecam, nevis uzskata mapi par tukšu.
 */
export async function listBlobJsonVersions(prefix: string, token: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await list({ prefix, token, mode: "folded", limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const b of res.blobs) {
      const name = b.pathname.slice(prefix.length);
      if (!name.endsWith(".json") || name.includes("/")) continue;
      out.set(name.slice(0, -5), `${new Date(b.uploadedAt).getTime()}:${b.size}:${b.etag ?? ""}`);
    }
    if (!res.hasMore || !res.cursor) return out;
    cursor = res.cursor;
  }
  throw new Error("blob_list_too_many_pages");
}
