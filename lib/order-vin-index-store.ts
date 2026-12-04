import "server-only";

import fs from "fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import {
  emptyOrderVinIndexDoc,
  normalizeOrderVinIndexDoc,
  type OrderVinIndexDoc,
  type VinIndexManualPartnerRef,
  type VinIndexOrderRef,
  type VinIndexPaidContact,
  type VinIndexPeekRef,
} from "@/lib/order-vin-index-core";
import { normalizeVin } from "@/lib/order-field-validation";
import {
  emptyVehicleShard,
  mergeVehicleShardsIntoDoc,
  normalizeOrderPlacement,
  normalizePaidContactShard,
  normalizePeekPlacement,
  normalizeVehicleShard,
  ORDER_VIN_INDEX_SUBDIR,
  orderPlacementRelPath,
  paidContactRelPath,
  peekPlacementRelPath,
  removeOrderIdFromShard,
  removePeekFromShard,
  shardIsEmpty,
  upsertManualInShard,
  upsertOrderRefInShard,
  upsertPeekInShard,
  type OrderVinIndexOrderPlacement,
  type OrderVinIndexPeekPlacement,
  type OrderVinIndexVehicleShard,
  vehicleShardRelPath,
} from "@/lib/order-vin-index-shard-core";

const LEGACY_INDEX_FILENAME = "order-vin-index.json";

/** Per transporta atslēga vienā procesā (samazina RMW sacensību uz vienu šķembu). */
const shardWriteLocks = new Map<string, Promise<unknown>>();

export type OrderVinIndexBlobCfg = { token: string; prefix: string };

export type OrderVinIndexStoreIo = {
  readJson: (relPath: string) => Promise<unknown | null>;
  writeJson: (relPath: string, body: string) => Promise<void>;
  deletePath: (relPath: string) => Promise<void>;
  listUnder: (prefix: string) => Promise<string[]>;
};

function indexFsPath(dir: string): string {
  return path.join(dir, LEGACY_INDEX_FILENAME);
}

function indexBlobPath(prefix: string): string {
  return `${prefix}${LEGACY_INDEX_FILENAME}`;
}

function fsRel(dir: string, rel: string): string {
  return path.join(dir, rel);
}

function blobRel(prefix: string, rel: string): string {
  return `${prefix}${rel}`;
}

/** Vitest: viena procesa in-memory krātuve ar per-ceļa atslēgu slēdzeni. */
export function createInMemoryOrderVinIndexStoreIo(): OrderVinIndexStoreIo {
  const files = new Map<string, string>();
  return {
    async readJson(relPath: string) {
      const body = files.get(relPath);
      if (body == null) return null;
      try {
        return JSON.parse(body) as unknown;
      } catch {
        return null;
      }
    },
    async writeJson(relPath: string, body: string) {
      files.set(relPath, body);
    },
    async deletePath(relPath: string) {
      files.delete(relPath);
    },
    async listUnder(relPrefix: string) {
      const prefix = relPrefix.endsWith("/") ? relPrefix : `${relPrefix}/`;
      return [...files.keys()].filter((k) => k.startsWith(prefix));
    },
  };
}

export function createOrderVinIndexStoreIo(): OrderVinIndexStoreIo | null {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  if (!dir && !blob) return null;

  return {
    async readJson(relPath: string) {
      if (blob) {
        try {
          const res = await get(blobRel(blob.prefix, relPath), {
            access: "private",
            token: blob.token,
            useCache: false,
          });
          if (!res || res.statusCode !== 200 || !res.stream) {
            /* FS fallback below */
          } else {
            return JSON.parse(await new Response(res.stream).text()) as unknown;
          }
        } catch {
          /* fallback */
        }
      }
      if (dir && process.env.VERCEL !== "1") {
        try {
          return JSON.parse(await fs.readFile(fsRel(dir, relPath), "utf8")) as unknown;
        } catch {
          return null;
        }
      }
      return null;
    },
    async writeJson(relPath: string, body: string) {
      if (dir && process.env.VERCEL !== "1") {
        try {
          const fp = fsRel(dir, relPath);
          await fs.mkdir(path.dirname(fp), { recursive: true });
          const tmp = `${fp}.tmp`;
          await fs.writeFile(tmp, body, "utf8");
          await fs.rename(tmp, fp);
        } catch {
          /* ignore */
        }
      }
      if (blob) {
        try {
          await put(blobRel(blob.prefix, relPath), body, {
            access: "private",
            token: blob.token,
            addRandomSuffix: false,
            allowOverwrite: true,
            contentType: "application/json",
          });
        } catch {
          /* ignore */
        }
      }
    },
    async deletePath(relPath: string) {
      if (dir && process.env.VERCEL !== "1") {
        try {
          await fs.unlink(fsRel(dir, relPath));
        } catch {
          /* ignore */
        }
      }
      if (blob) {
        try {
          await del(blobRel(blob.prefix, relPath), { token: blob.token });
        } catch {
          /* ignore */
        }
      }
    },
    async listUnder(relPrefix: string) {
      const out: string[] = [];
      if (dir && process.env.VERCEL !== "1") {
        const root = fsRel(dir, relPrefix);
        try {
          const walk = async (d: string, base: string) => {
            const entries = await fs.readdir(d, { withFileTypes: true });
            for (const e of entries) {
              const full = path.join(d, e.name);
              const rel = base ? `${base}/${e.name}` : e.name;
              if (e.isDirectory()) await walk(full, rel);
              else if (e.isFile() && e.name.endsWith(".json")) out.push(`${relPrefix}/${rel}`.replace(/\/+/g, "/"));
            }
          };
          await walk(root, "");
        } catch {
          /* nav */
        }
      }
      return out;
    },
  };
}

async function withShardLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = shardWriteLocks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  shardWriteLocks.set(key, next);
  try {
    return await next;
  } finally {
    if (shardWriteLocks.get(key) === next) shardWriteLocks.delete(key);
  }
}

async function readVehicleShardIo(io: OrderVinIndexStoreIo, vehicleKey: string): Promise<OrderVinIndexVehicleShard> {
  const raw = await io.readJson(vehicleShardRelPath(vehicleKey));
  return normalizeVehicleShard(raw) ?? emptyVehicleShard(vehicleKey);
}

async function writeVehicleShardIo(io: OrderVinIndexStoreIo, shard: OrderVinIndexVehicleShard): Promise<void> {
  const rel = vehicleShardRelPath(shard.vehicleKey);
  await withShardLock(rel, async () => {
    if (shardIsEmpty(shard)) {
      await io.deletePath(rel);
      return;
    }
    await io.writeJson(rel, JSON.stringify(shard));
  });
}

export async function readPaidContactForOrder(orderId: string, io = createOrderVinIndexStoreIo()): Promise<VinIndexPaidContact | null> {
  if (!io) return null;
  const raw = await io.readJson(paidContactRelPath(orderId));
  return normalizePaidContactShard(raw);
}

export async function writePaidContactForOrder(
  orderId: string,
  contact: VinIndexPaidContact,
  io = createOrderVinIndexStoreIo(),
): Promise<void> {
  if (!io) return;
  await io.writeJson(
    paidContactRelPath(orderId),
    JSON.stringify({
      version: 1,
      orderId,
      updatedAt: new Date().toISOString(),
      contact,
    }),
  );
}

export async function deletePaidContactForOrder(orderId: string, io = createOrderVinIndexStoreIo()): Promise<void> {
  if (!io) return;
  await io.deletePath(paidContactRelPath(orderId));
}

async function readOrderPlacementIo(io: OrderVinIndexStoreIo, orderId: string): Promise<OrderVinIndexOrderPlacement | null> {
  return normalizeOrderPlacement(await io.readJson(orderPlacementRelPath(orderId)));
}

async function writeOrderPlacementIo(io: OrderVinIndexStoreIo, placement: OrderVinIndexOrderPlacement): Promise<void> {
  if (placement.vehicleKeys.length === 0) {
    await io.deletePath(orderPlacementRelPath(placement.orderId));
    return;
  }
  await io.writeJson(orderPlacementRelPath(placement.orderId), JSON.stringify(placement));
}

async function readPeekPlacementIo(io: OrderVinIndexStoreIo, peekId: string): Promise<OrderVinIndexPeekPlacement | null> {
  return normalizePeekPlacement(await io.readJson(peekPlacementRelPath(peekId)));
}

async function writePeekPlacementIo(io: OrderVinIndexStoreIo, placement: OrderVinIndexPeekPlacement): Promise<void> {
  if (placement.vehicleKeys.length === 0) {
    await io.deletePath(peekPlacementRelPath(placement.peekId));
    return;
  }
  await io.writeJson(peekPlacementRelPath(placement.peekId), JSON.stringify(placement));
}

export async function readVehicleShardsForKeys(
  vehicleKeys: Iterable<string>,
  io = createOrderVinIndexStoreIo(),
): Promise<OrderVinIndexVehicleShard[]> {
  if (!io) return [];
  const uniq = [...new Set([...vehicleKeys].map((k) => k.trim()).filter(Boolean))];
  const shards = await Promise.all(uniq.map((k) => readVehicleShardIo(io, k)));
  return shards.filter((s) => !shardIsEmpty(s));
}

/** Lasīšana konkrētām atslēgām (mazs I/O, bez visa monolīta). */
export async function readOrderVinIndexForVehicleKeys(
  keys: Set<string>,
  io = createOrderVinIndexStoreIo(),
): Promise<OrderVinIndexDoc> {
  if (!io || keys.size === 0) return emptyOrderVinIndexDoc();
  const shards = await readVehicleShardsForKeys(keys, io);
  return mergeVehicleShardsIntoDoc(shards, {});
}

async function readLegacyMonolith(): Promise<OrderVinIndexDoc | null> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  const tryFs = async () => {
    if (!dir) return null;
    try {
      return normalizeOrderVinIndexDoc(JSON.parse(await fs.readFile(indexFsPath(dir), "utf8")) as unknown);
    } catch {
      return null;
    }
  };
  const tryBlob = async () => {
    if (!blob) return null;
    try {
      const res = await get(indexBlobPath(blob.prefix), {
        access: "private",
        token: blob.token,
        useCache: false,
      });
      if (!res || res.statusCode !== 200 || !res.stream) return null;
      return normalizeOrderVinIndexDoc(JSON.parse(await new Response(res.stream).text()) as unknown);
    } catch {
      return null;
    }
  };
  const fromFs = await tryFs();
  const fromBlob = await tryBlob();
  if (!fromFs) return fromBlob;
  if (!fromBlob) return fromFs;
  return Date.parse(fromBlob.updatedAt) >= Date.parse(fromFs.updatedAt) ? fromBlob : fromFs;
}

async function listAllShardPaths(io: OrderVinIndexStoreIo): Promise<string[]> {
  return io.listUnder(`${ORDER_VIN_INDEX_SUBDIR}/vehicle`);
}

async function readAllPaidContacts(io: OrderVinIndexStoreIo): Promise<Record<string, VinIndexPaidContact>> {
  const paths = await io.listUnder(`${ORDER_VIN_INDEX_SUBDIR}/paid-contact`);
  const paidContact: Record<string, VinIndexPaidContact> = {};
  await Promise.all(
    paths.map(async (rel) => {
      const raw = await io.readJson(rel);
      const c = normalizePaidContactShard(raw);
      if (!c) return;
      const orderId =
        raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).orderId === "string"
          ? (raw as Record<string, unknown>).orderId as string
          : path.basename(rel, ".json");
      paidContact[orderId] = c;
    }),
  );
  return paidContact;
}

/** Pilns indekss (backfill pārbaudei / saderība ar testiem). Preferē šķembas; nolasa mantoto monolītu, ja šķembu nav. */
export async function readOrderVinIndex(): Promise<OrderVinIndexDoc> {
  const io = createOrderVinIndexStoreIo();
  if (!io) return emptyOrderVinIndexDoc();

  const shardPaths = await listAllShardPaths(io);
  if (shardPaths.length === 0) {
    return (await readLegacyMonolith()) ?? emptyOrderVinIndexDoc();
  }

  const shards: OrderVinIndexVehicleShard[] = [];
  for (const rel of shardPaths) {
    const normalized = normalizeVehicleShard(await io.readJson(rel));
    if (normalized && !shardIsEmpty(normalized)) shards.push(normalized);
  }
  const paidContact = await readAllPaidContacts(io);
  return mergeVehicleShardsIntoDoc(shards, paidContact);
}

/** Ieraksta visu indeksu kā atsevišķas šķembas (backfill). */
export async function writeOrderVinIndex(doc: OrderVinIndexDoc): Promise<void> {
  const io = createOrderVinIndexStoreIo();
  if (!io) return;

  const shardMap = new Map<string, OrderVinIndexVehicleShard>();

  const ensure = (vk: string) => {
    if (!shardMap.has(vk)) shardMap.set(vk, emptyVehicleShard(vk));
    return shardMap.get(vk)!;
  };

  for (const [vk, refs] of Object.entries(doc.byVehicleKey)) {
    let shard = ensure(vk);
    for (const ref of refs) {
      shard = upsertOrderRefInShard(shard, ref);
      shardMap.set(vk, shard);
    }
  }
  for (const [vk, refs] of Object.entries(doc.peekByVehicleKey)) {
    let shard = ensure(vk);
    for (const ref of refs) {
      shard = upsertPeekInShard(shard, ref);
      shardMap.set(vk, shard);
    }
  }
  for (const [vk, refs] of Object.entries(doc.manualByVinKey)) {
    let shard = ensure(vk);
    for (const ref of refs) {
      shard = upsertManualInShard(shard, ref);
      shardMap.set(vk, shard);
    }
  }

  await Promise.all([...shardMap.values()].map((s) => writeVehicleShardIo(io, s)));

  await Promise.all(
    Object.entries(doc.paidContact).map(([orderId, contact]) => writePaidContactForOrder(orderId, contact, io)),
  );

  const placements = new Map<string, string[]>();
  for (const [vk, refs] of Object.entries(doc.byVehicleKey)) {
    for (const ref of refs) {
      const list = placements.get(ref.orderId) ?? [];
      if (!list.includes(vk)) list.push(vk);
      placements.set(ref.orderId, list);
    }
  }
  const now = new Date().toISOString();
  await Promise.all(
    [...placements.entries()].map(([orderId, vehicleKeys]) =>
      writeOrderPlacementIo(io, { version: 1, orderId, vehicleKeys, updatedAt: now }),
    ),
  );
}

async function removeOrderFromVehicleKeysIo(
  io: OrderVinIndexStoreIo,
  orderId: string,
  vehicleKeys: string[],
): Promise<void> {
  await Promise.all(
    vehicleKeys.map(async (vk) => {
      let shard = await readVehicleShardIo(io, vk);
      shard = removeOrderIdFromShard(shard, orderId);
      await writeVehicleShardIo(io, shard);
    }),
  );
}

export async function persistOrderVinShardEntry(args: {
  orderId: string;
  ref: VinIndexOrderRef;
  manualRef?: VinIndexManualPartnerRef | null;
  vehicleKeys: string[];
  contact?: VinIndexPaidContact | null;
  io?: OrderVinIndexStoreIo | null;
}): Promise<void> {
  const io = args.io ?? createOrderVinIndexStoreIo();
  if (!io) return;

  const prev = await readOrderPlacementIo(io, args.orderId);
  const prevKeys = prev?.vehicleKeys ?? [];
  const nextKeys = [...new Set(args.vehicleKeys)];
  const toDrop = prevKeys.filter((k) => !nextKeys.includes(k));

  await removeOrderFromVehicleKeysIo(io, args.orderId, toDrop);

  const manualVinKey = args.manualRef?.draftVin ? normalizeVin(args.manualRef.draftVin) : "";
  await Promise.all(
    nextKeys.map(async (vk) => {
      let shard = await readVehicleShardIo(io, vk);
      shard = upsertOrderRefInShard(shard, args.ref);
      if (args.manualRef && args.manualRef.orderId === args.orderId && manualVinKey && vk === manualVinKey) {
        shard = upsertManualInShard(shard, args.manualRef);
      }
      await writeVehicleShardIo(io, shard);
    }),
  );

  const now = new Date().toISOString();
  await writeOrderPlacementIo(io, { version: 1, orderId: args.orderId, vehicleKeys: nextKeys, updatedAt: now });

  if (args.contact) await writePaidContactForOrder(args.orderId, args.contact, io);
}

export async function clearOrderVinShardEntry(
  orderId: string,
  io = createOrderVinIndexStoreIo(),
  opts?: { keepPaidContact?: boolean },
): Promise<void> {
  if (!io) return;
  const prev = await readOrderPlacementIo(io, orderId);
  if (prev?.vehicleKeys.length) await removeOrderFromVehicleKeysIo(io, orderId, prev.vehicleKeys);
  await writeOrderPlacementIo(io, { version: 1, orderId, vehicleKeys: [], updatedAt: new Date().toISOString() });
  if (!opts?.keepPaidContact) await deletePaidContactForOrder(orderId, io);
}

export async function persistPeekVinShardEntry(args: {
  peekId: string;
  ref: VinIndexPeekRef | null;
  vehicleKeys: string[];
  io?: OrderVinIndexStoreIo | null;
}): Promise<void> {
  const io = args.io ?? createOrderVinIndexStoreIo();
  if (!io) return;

  const prev = await readPeekPlacementIo(io, args.peekId);
  const prevKeys = prev?.vehicleKeys ?? [];
  const nextKeys = [...new Set(args.vehicleKeys)];
  const toDrop = prevKeys.filter((k) => !nextKeys.includes(k));

  await Promise.all(
    toDrop.map(async (vk) => {
      let shard = await readVehicleShardIo(io, vk);
      shard = removePeekFromShard(shard, args.peekId);
      await writeVehicleShardIo(io, shard);
    }),
  );

  if (args.ref) {
    await Promise.all(
      nextKeys.map(async (vk) => {
        let shard = await readVehicleShardIo(io, vk);
        shard = upsertPeekInShard(shard, args.ref!);
        await writeVehicleShardIo(io, shard);
      }),
    );
  }

  const now = new Date().toISOString();
  await writePeekPlacementIo(io, {
    version: 1,
    peekId: args.peekId,
    vehicleKeys: args.ref ? nextKeys : [],
    updatedAt: now,
  });
}

export {
  readVehicleShardIo,
  writeVehicleShardIo,
  readOrderPlacementIo,
  writeOrderPlacementIo,
  readPeekPlacementIo,
  writePeekPlacementIo,
  withShardLock,
};

/** Testiem: rakstīt šķembas uz norādītu mock ceļu. */
export async function writeOrderVinIndexToFs(dir: string, doc: OrderVinIndexDoc): Promise<void> {
  const prevDir = process.env.ADMIN_ORDER_DRAFT_DIR;
  process.env.ADMIN_ORDER_DRAFT_DIR = dir;
  try {
    await writeOrderVinIndex(doc);
  } finally {
    if (prevDir === undefined) delete process.env.ADMIN_ORDER_DRAFT_DIR;
    else process.env.ADMIN_ORDER_DRAFT_DIR = prevDir;
  }
}

export async function readOrderVinIndexFromFs(dir: string): Promise<OrderVinIndexDoc | null> {
  const prevDir = process.env.ADMIN_ORDER_DRAFT_DIR;
  process.env.ADMIN_ORDER_DRAFT_DIR = dir;
  try {
    const doc = await readOrderVinIndex();
    if (
      Object.keys(doc.byVehicleKey).length === 0 &&
      Object.keys(doc.peekByVehicleKey).length === 0 &&
      Object.keys(doc.manualByVinKey).length === 0 &&
      Object.keys(doc.paidContact).length === 0
    ) {
      return null;
    }
    return doc;
  } finally {
    if (prevDir === undefined) delete process.env.ADMIN_ORDER_DRAFT_DIR;
    else process.env.ADMIN_ORDER_DRAFT_DIR = prevDir;
  }
}