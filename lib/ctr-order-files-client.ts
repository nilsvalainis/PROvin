/** Pārlūks: dīlera izdruku PDF kā `File` «Sūtīt klientam» logam. Visi vai kļūda - nepilnu komplektu nepievieno klusi. */
export async function fetchCtrAutoAttachFiles(sessionId: string, signal?: AbortSignal): Promise<File[]> {
  const base = `/api/admin/dealer-data/checkthisreg/files?sessionId=${encodeURIComponent(sessionId)}`;
  const opts: RequestInit = { credentials: "include", cache: "no-store", signal };
  const res = await fetch(base, opts);
  if (!res.ok) throw new Error("list");
  const body = (await res.json()) as { files?: Array<{ name: string }>; autoAttach?: boolean };
  if (!body.autoAttach || !body.files?.length) return [];
  return Promise.all(
    body.files.map(async (f) => {
      const r = await fetch(`${base}&file=${encodeURIComponent(f.name)}`, opts);
      if (!r.ok) throw new Error("file");
      return new File([await r.blob()], f.name, { type: "application/pdf" });
    }),
  );
}
