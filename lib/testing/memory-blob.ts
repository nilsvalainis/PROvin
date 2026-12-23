/** `@vercel/blob` aizvietotājs atmiņā, kas skaita operācijas. Lieto ar `vi.mock("@vercel/blob", ...)`. */
export function createMemoryBlob() {
  const files = new Map<string, { body: string; at: number }>();
  const ops: { op: "get" | "put" | "list"; key: string }[] = [];
  let clock = 1_000;
  const fail = { list: false, get: new Set<string>() };
  const set = (key: string, value: unknown) => {
    files.set(key, { body: JSON.stringify(value), at: (clock += 1_000) });
  };
  const api = {
    get: async (key: string) => {
      ops.push({ op: "get", key });
      if (fail.get.has(key)) throw new Error("blob 500");
      const f = files.get(key);
      if (!f) return null;
      return { statusCode: 200, stream: new Response(f.body).body, blob: { etag: `"${f.at}"` } };
    },
    put: async (key: string, body: string) => {
      ops.push({ op: "put", key });
      files.set(key, { body, at: (clock += 1_000) });
      return { pathname: key, etag: `"${clock}"`, url: key };
    },
    list: async ({ prefix = "", mode, cursor, limit = 1000 }: { prefix?: string; mode?: string; cursor?: string; limit?: number }) => {
      ops.push({ op: "list", key: prefix });
      if (fail.list) throw new Error("blob 503");
      const all = [...files.entries()].filter(([k]) => k.startsWith(prefix) && !(mode === "folded" && k.slice(prefix.length).includes("/")));
      const from = Number(cursor ?? 0);
      return {
        blobs: all.slice(from, from + limit).map(([pathname, f]) => ({ pathname, size: f.body.length, uploadedAt: new Date(f.at), etag: `"${f.at}"`, url: pathname, downloadUrl: pathname })),
        hasMore: from + limit < all.length,
        cursor: from + limit < all.length ? String(from + limit) : undefined,
      };
    },
    del: async () => undefined,
    head: async () => null,
  };
  return {
    api,
    set,
    files,
    fail,
    read: (key: string) => JSON.parse(files.get(key)?.body ?? "null") as unknown,
    /** Operācijas kopš pēdējā izsaukuma. */
    take: () => ops.splice(0),
    reset: () => {
      files.clear();
      ops.length = 0;
      fail.list = false;
      fail.get.clear();
    },
  };
}
