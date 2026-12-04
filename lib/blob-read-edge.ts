/**
 * Edge-droša privāta Blob lasīšana bez `@vercel/blob` (tikai `fetch`).
 * Middleware vārtiem un citiem Edge ceļiem.
 */

export class BlobReadEdgeFailedError extends Error {
  constructor(message = "blob_read_edge_failed") {
    super(message);
    this.name = "BlobReadEdgeFailedError";
  }
}

export type PrivateBlobTextEdgeSnapshot =
  | { state: "missing" }
  | { state: "ok"; text: string };

type BlobListItem = { pathname?: string; url?: string };

async function findPrivateBlobUrl(pathname: string, token: string): Promise<string | null> {
  let cursor: string | undefined;
  do {
    const url = new URL("https://blob.vercel-storage.com");
    url.searchParams.set("prefix", pathname);
    if (cursor) url.searchParams.set("cursor", cursor);
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new BlobReadEdgeFailedError(`blob_list_status_${res.status}`);
    const data = (await res.json()) as {
      blobs?: BlobListItem[];
      hasMore?: boolean;
      cursor?: string;
    };
    const hit = data.blobs?.find((b) => b.pathname === pathname);
    if (hit?.url) return hit.url;
    cursor = data.hasMore ? data.cursor : undefined;
  } while (cursor);
  return null;
}

/**
 * Lasīt viena privāta objekta tekstu. `missing` = nav objekta; citas kļūdas = throw.
 */
export async function readPrivateBlobTextEdge(opts: {
  pathname: string;
  token: string;
}): Promise<PrivateBlobTextEdgeSnapshot> {
  const token = opts.token.trim();
  const pathname = opts.pathname.trim();
  if (!token || !pathname) return { state: "missing" };

  const blobUrl = await findPrivateBlobUrl(pathname, token);
  if (!blobUrl) return { state: "missing" };

  const res = await fetch(blobUrl, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (res.status === 404) return { state: "missing" };
  if (!res.ok) throw new BlobReadEdgeFailedError(`blob_get_status_${res.status}`);

  let text: string;
  try {
    text = await res.text();
  } catch (err) {
    throw new BlobReadEdgeFailedError(err instanceof Error ? err.message : "blob_stream_failed");
  }
  return { state: "ok", text };
}
