import type { IrissPavadzimeRecord, IrissPavadzimesIndex } from "@/lib/iriss-pavadzimes-types";
import { isSafeIrissPavadzimeId } from "@/lib/iriss-pavadzimes-parse";
import { isIrissPavadzimeSyncBlocked } from "@/lib/iriss-pavadzimes-sync-blocklist";
import { isWaybillTombstoned, parseTombstones } from "@/lib/iriss-pavadzimes-delete";

export class IrissPavadzimesIndexParseError extends Error {
  readonly code: "json_syntax" | "json_not_object" | "json_invalid_shape";

  constructor(code: IrissPavadzimesIndexParseError["code"], message?: string) {
    super(message ?? code);
    this.name = "IrissPavadzimesIndexParseError";
    this.code = code;
  }
}

function isRecord(v: unknown): v is IrissPavadzimeRecord {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "string" && isSafeIrissPavadzimeId(o.id);
}

function withoutSyncBlocked(items: IrissPavadzimeRecord[]): IrissPavadzimeRecord[] {
  return items.filter(
    (rec) =>
      !isIrissPavadzimeSyncBlocked({
        id: rec.id,
        number: rec.number,
        plate: rec.plate,
        fileName: rec.fileName,
      }),
  );
}

/** Parsē indeksa JSON tekstu. Sintakses / formas kļūda met - nevis tukšu indeksu. */
export function parseIrissPavadzimesIndexText(raw: string, nowIso = new Date().toISOString()): IrissPavadzimesIndex {
  let o: Partial<IrissPavadzimesIndex>;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new IrissPavadzimesIndexParseError("json_not_object");
    }
    o = parsed as Partial<IrissPavadzimesIndex>;
  } catch (err) {
    if (err instanceof IrissPavadzimesIndexParseError) throw err;
    throw new IrissPavadzimesIndexParseError("json_syntax", err instanceof Error ? err.message : "json_syntax");
  }
  const deleted = parseTombstones(o.deleted);
  const items = withoutSyncBlocked(Array.isArray(o.items) ? o.items.filter(isRecord) : []).filter(
    (rec) => !isWaybillTombstoned(deleted, { id: rec.id }),
  );
  return {
    version: 1,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : nowIso,
    items,
    ...(deleted.length ? { deleted } : {}),
  };
}