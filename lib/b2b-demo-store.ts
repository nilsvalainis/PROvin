import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { del, list, put } from "@vercel/blob";
import { readPrivateBlobText } from "@/lib/blob-read";
import { B2bDemoIsolationError, assertSameTenant, rejectForeignTenantId } from "@/lib/b2b-demo-isolation";
import {
  applyB2bDemoOrderPatch,
  createB2bDemoOrder,
  parseB2bDemoOrder,
  type B2bDemoOrderInput,
} from "@/lib/b2b-demo-orders";
import {
  b2bDemoOrderToListRow,
  emptyB2bDemoOrdersIndex,
  paginateB2bDemoOrderIndex,
  parseB2bDemoOrdersIndex,
  removeB2bDemoOrderListRow,
  upsertB2bDemoOrderListRow,
  type B2bDemoOrderListQuery,
} from "@/lib/b2b-demo-order-list";
import {
  B2B_DEMO_INDEX_PATH,
  assertB2bDemoStoragePath,
  b2bDemoTenantDataPath,
  b2bDemoTenantOrderPath,
  b2bDemoTenantOrdersIndexPath,
  b2bDemoTenantStoragePrefix,
  isB2bDemoPathUnderTenant,
} from "@/lib/b2b-demo-paths";
import {
  createMemoryB2bDemoRepository,
  emptyB2bDemoIndex,
  emptyB2bDemoTenantDocument,
  parseB2bDemoIndex,
  parseB2bDemoTenantDocument,
  removeTenantFromB2bDemoIndex,
  type B2bDemoRepository,
} from "@/lib/b2b-demo-repository";
import { applyB2bDemoSettingsPatch, type B2bDemoSettingsPatch } from "@/lib/b2b-demo-settings";
import {
  canManageB2bDemoUsers,
  canWriteB2bDemoSettings,
  createB2bDemoUser,
  listPublicB2bDemoUsers,
  newB2bDemoTenantId,
  resolveB2bDemoCreatePassword,
} from "@/lib/b2b-demo-users";
import { isSafeB2bDemoOrderId, isSafeB2bDemoSlug, isSafeB2bDemoTenantId, normalizeB2bDemoEmail, normalizeB2bDemoSlug } from "@/lib/b2b-demo-ids";
import { toPublicB2bDemoUser, type B2bDemoAdminTenantRow, type B2bDemoEncryptedAuctionSession, type B2bDemoIndex, type B2bDemoOrder, type B2bDemoOrderListPage, type B2bDemoOrdersIndex, type B2bDemoRole, type B2bDemoSettings, type B2bDemoTenant, type B2bDemoTenantDocument, type B2bDemoUser, type B2bDemoUserPublic } from "@/lib/b2b-demo-types";

const RELATIVE_DIR = ".data/b2b-demo";

function blobToken(): string | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  return token || null;
}

/** Nav objekta = null; jebkura cita lasīšanas kļūda tiek mesta (nedrīkst kļūt par tukšu krātuvi). */
async function readBlobText(pathname: string, token: string): Promise<string | null> {
  const safe = assertB2bDemoStoragePath(pathname);
  const snap = await readPrivateBlobText({ pathname: safe, token });
  return snap.state === "ok" ? snap.text : null;
}

async function writeBlobText(pathname: string, token: string, body: string): Promise<void> {
  const safe = assertB2bDemoStoragePath(pathname);
  await put(safe, body, {
    access: "private",
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

function filesystemPath(pathname: string): string {
  const safe = assertB2bDemoStoragePath(pathname);
  return path.join(process.cwd(), RELATIVE_DIR, safe);
}

async function readFsText(pathname: string): Promise<string | null> {
  try {
    return await fs.readFile(filesystemPath(pathname), "utf8");
  } catch {
    return null;
  }
}

async function writeFsText(pathname: string, body: string): Promise<void> {
  const fp = filesystemPath(pathname);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, body, "utf8");
  await fs.rename(tmp, fp);
}

export function createFsBlobB2bDemoRepository(): B2bDemoRepository {
  return {
    async readIndex() {
      const token = blobToken();
      if (token) {
        const fromBlob = await readBlobText(B2B_DEMO_INDEX_PATH, token);
        if (fromBlob) return parseB2bDemoIndex(fromBlob);
      }
      const fromFs = await readFsText(B2B_DEMO_INDEX_PATH);
      return fromFs ? parseB2bDemoIndex(fromFs) : emptyB2bDemoIndex();
    },
    async writeIndex(doc) {
      const next = { ...doc, updatedAt: new Date().toISOString() };
      const body = JSON.stringify(next);
      const token = blobToken();
      if (token) {
        await writeBlobText(B2B_DEMO_INDEX_PATH, token, body);
        try {
          await writeFsText(B2B_DEMO_INDEX_PATH, body);
        } catch {
          /* ignore local mirror */
        }
        return;
      }
      await writeFsText(B2B_DEMO_INDEX_PATH, body);
    },
    async readTenant(tenantId) {
      if (!isSafeB2bDemoTenantId(tenantId)) return null;
      const pathname = b2bDemoTenantDataPath(tenantId);
      const token = blobToken();
      if (token) {
        const fromBlob = await readBlobText(pathname, token);
        if (fromBlob) return parseB2bDemoTenantDocument(fromBlob, tenantId);
      }
      const fromFs = await readFsText(pathname);
      return fromFs ? parseB2bDemoTenantDocument(fromFs, tenantId) : null;
    },
    async writeTenant(doc) {
      const pathname = b2bDemoTenantDataPath(doc.tenant.tenantId);
      const body = JSON.stringify(doc);
      const token = blobToken();
      if (token) {
        await writeBlobText(pathname, token, body);
        try {
          await writeFsText(pathname, body);
        } catch {
          /* ignore */
        }
        return;
      }
      await writeFsText(pathname, body);
    },
    async deleteTenantStorage(tenantId) {
      if (!isSafeB2bDemoTenantId(tenantId)) {
        throw new Error("Nederīgs tenant_id.");
      }
      const token = blobToken();
      if (token) {
        await deleteBlobTenantPrefix(tenantId, token);
      }
      await deleteFsTenantDir(tenantId);
    },
    async readOrdersIndex(tenantId) {
      if (!isSafeB2bDemoTenantId(tenantId)) return null;
      const pathname = b2bDemoTenantOrdersIndexPath(tenantId);
      const raw = await readStoredText(pathname);
      if (!raw) return null;
      try {
        return parseB2bDemoOrdersIndex(JSON.parse(raw) as unknown, tenantId);
      } catch {
        return null;
      }
    },
    async writeOrdersIndex(tenantId, doc) {
      if (doc.tenantId !== tenantId) throw new Error("orders-index tenant_id nesakrīt.");
      const pathname = b2bDemoTenantOrdersIndexPath(tenantId);
      await writeStoredText(pathname, JSON.stringify(doc));
    },
    async readOrderRecord(tenantId, orderId) {
      if (!isSafeB2bDemoTenantId(tenantId) || !isSafeB2bDemoOrderId(orderId)) return null;
      const pathname = b2bDemoTenantOrderPath(tenantId, orderId);
      const raw = await readStoredText(pathname);
      if (!raw) return null;
      try {
        return parseB2bDemoOrder(JSON.parse(raw) as unknown, tenantId);
      } catch {
        return null;
      }
    },
    async writeOrderRecord(order) {
      const pathname = b2bDemoTenantOrderPath(order.tenantId, order.orderId);
      await writeStoredText(pathname, JSON.stringify(order));
    },
    async deleteOrderRecord(tenantId, orderId) {
      const pathname = b2bDemoTenantOrderPath(tenantId, orderId);
      await deleteStoredText(pathname);
    },
  };
}

async function readStoredText(pathname: string): Promise<string | null> {
  const token = blobToken();
  if (token) {
    const fromBlob = await readBlobText(pathname, token);
    if (fromBlob) return fromBlob;
  }
  return readFsText(pathname);
}

async function writeStoredText(pathname: string, body: string): Promise<void> {
  const token = blobToken();
  if (token) {
    await writeBlobText(pathname, token, body);
    try {
      await writeFsText(pathname, body);
    } catch {
      /* ignore local mirror */
    }
    return;
  }
  await writeFsText(pathname, body);
}

async function deleteStoredText(pathname: string): Promise<void> {
  const token = blobToken();
  if (token) {
    try {
      const safe = assertB2bDemoStoragePath(pathname);
      await del(safe, { token });
    } catch {
      /* missing blob is fine */
    }
  }
  try {
    await fs.unlink(filesystemPath(pathname));
  } catch {
    /* missing file is fine */
  }
}

async function deleteBlobTenantPrefix(tenantId: string, token: string): Promise<void> {
  const prefix = b2bDemoTenantStoragePrefix(tenantId);
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, token, cursor, limit: 1000, mode: "expanded" });
    const paths = page.blobs
      .map((b) => b.pathname)
      .filter((p) => {
        try {
          const safe = assertB2bDemoStoragePath(p);
          return isB2bDemoPathUnderTenant(safe, tenantId);
        } catch {
          return false;
        }
      });
    if (paths.length > 0) {
      await del(paths, { token });
    }
    if (page.hasMore && !page.cursor) break;
    cursor = page.hasMore && page.cursor ? page.cursor : undefined;
  } while (cursor);
}

async function deleteFsTenantDir(tenantId: string): Promise<void> {
  const prefix = b2bDemoTenantStoragePrefix(tenantId);
  const dir = path.join(process.cwd(), RELATIVE_DIR, prefix);
  if (!dir.includes(`${path.sep}${tenantId}${path.sep}`) && !dir.endsWith(`${path.sep}${tenantId}`)) {
    throw new Error("Nederīgs tenant krātuves ceļš.");
  }
  await fs.rm(dir, { recursive: true, force: true });
}

let defaultRepo: B2bDemoRepository | null = null;

export function getB2bDemoRepository(): B2bDemoRepository {
  if (!defaultRepo) defaultRepo = createFsBlobB2bDemoRepository();
  return defaultRepo;
}

/** Tests only. */
export function setB2bDemoRepositoryForTests(repo: B2bDemoRepository | null): void {
  defaultRepo = repo;
}

let writeChain: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function repo(explicit?: B2bDemoRepository): B2bDemoRepository {
  return explicit ?? getB2bDemoRepository();
}

export async function readB2bDemoTenant(
  tenantId: string,
  r?: B2bDemoRepository,
): Promise<B2bDemoTenantDocument | null> {
  const doc = await repo(r).readTenant(tenantId);
  if (!doc) return null;
  assertSameTenant(doc.tenant, tenantId);
  return doc;
}

export async function lookupB2bDemoUserByEmail(
  email: string,
  r?: B2bDemoRepository,
): Promise<{ tenant: B2bDemoTenantDocument; user: B2bDemoUser } | null> {
  const key = normalizeB2bDemoEmail(email);
  const index = await repo(r).readIndex();
  const hit = index.emailIndex[key];
  if (!hit) return null;
  const doc = await readB2bDemoTenant(hit.tenantId, r);
  if (!doc) return null;
  const user = doc.users.find((u) => u.userId === hit.userId && u.email === key);
  if (!user || user.tenantId !== doc.tenant.tenantId) return null;
  return { tenant: doc, user };
}

export async function createB2bDemoTenantWithOwner(
  input: {
    name: string;
    slug?: string;
    ownerEmail: string;
    ownerName: string;
    ownerPassword: string;
  },
  r?: B2bDemoRepository,
): Promise<{ tenant: B2bDemoTenant; owner: B2bDemoUser }> {
  return withLock(async () => {
    const store = repo(r);
    const index = await store.readIndex();
    const ownerEmail = normalizeB2bDemoEmail(input.ownerEmail);
    if (index.emailIndex[ownerEmail]) {
      throw new Error("Šis e-pasts jau ir reģistrēts.");
    }
    const now = new Date().toISOString();
    const tenantId = newB2bDemoTenantId();
    const slug = normalizeB2bDemoSlug(input.slug || input.name || tenantId);
    if (!isSafeB2bDemoSlug(slug) && slug.length < 3) {
      throw new Error("Nederīgs dīlera slugs.");
    }
    if (index.tenants.some((t) => t.slug === slug)) {
      throw new Error("Šāds dīlera identifikators jau pastāv.");
    }
    const tenant: B2bDemoTenant = {
      tenantId,
      slug: isSafeB2bDemoSlug(slug) ? slug : tenantId.replace("tnt_", "d-"),
      name: input.name.trim().slice(0, 160) || "Dīleris",
      createdAt: now,
      updatedAt: now,
    };
    const owner = createB2bDemoUser({
      tenantId,
      email: ownerEmail,
      name: input.ownerName,
      role: "owner",
      password: input.ownerPassword,
      now,
    });
    const doc = emptyB2bDemoTenantDocument(tenant);
    doc.users = [owner];
    await store.writeTenant(doc);
    const nextIndex: B2bDemoIndex = {
      ...index,
      updatedAt: now,
      tenants: [...index.tenants, { tenantId, slug: tenant.slug, name: tenant.name }],
      emailIndex: { ...index.emailIndex, [ownerEmail]: { tenantId, userId: owner.userId } },
    };
    await store.writeIndex(nextIndex);
    return { tenant, owner };
  });
}

export async function listB2bDemoAdminTenants(r?: B2bDemoRepository): Promise<B2bDemoAdminTenantRow[]> {
  const index = await repo(r).readIndex();
  const rows: B2bDemoAdminTenantRow[] = [];
  for (const t of index.tenants) {
    const doc = await readB2bDemoTenant(t.tenantId, r);
    rows.push({
      tenantId: t.tenantId,
      slug: t.slug,
      name: t.name,
      createdAt: doc?.tenant.createdAt ?? null,
      updatedAt: doc?.tenant.updatedAt ?? null,
      users: doc ? listPublicB2bDemoUsers(doc.users, t.tenantId) : [],
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, "lv"));
}

export async function adminCreateB2bDemoTenant(
  input: {
    name: string;
    slug?: string;
    ownerEmail: string;
    ownerName?: string;
    ownerPassword?: string | null;
  },
  r?: B2bDemoRepository,
): Promise<{ tenant: B2bDemoTenant; owner: B2bDemoUserPublic; generatedPassword: string | null }> {
  if (!input.name.trim()) throw new Error("Nepieciešams uzņēmuma nosaukums.");
  const resolved = resolveB2bDemoCreatePassword(input.ownerPassword);
  const created = await createB2bDemoTenantWithOwner(
    {
      name: input.name,
      slug: input.slug,
      ownerEmail: input.ownerEmail,
      ownerName: input.ownerName?.trim() || input.ownerEmail,
      ownerPassword: resolved.password,
    },
    r,
  );
  return {
    tenant: created.tenant,
    owner: toPublicB2bDemoUser(created.owner),
    generatedPassword: resolved.generated ? resolved.password : null,
  };
}

export async function addB2bDemoTenantOwner(
  tenantId: string,
  input: { email: string; name?: string; password?: string | null },
  r?: B2bDemoRepository,
): Promise<{ user: B2bDemoUserPublic; generatedPassword: string | null }> {
  if (!isSafeB2bDemoTenantId(tenantId)) throw new Error("Nederīgs tenant_id.");
  const resolved = resolveB2bDemoCreatePassword(input.password);
  return withLock(async () => {
    const store = repo(r);
    const index = await store.readIndex();
    const email = normalizeB2bDemoEmail(input.email);
    if (index.emailIndex[email]) throw new Error("Šis e-pasts jau ir reģistrēts.");
    const doc = await store.readTenant(tenantId);
    if (!doc) throw new Error("Tenants nav atrasts.");
    assertSameTenant(doc.tenant, tenantId);
    const user = createB2bDemoUser({
      tenantId,
      email,
      name: input.name?.trim() || email,
      role: "owner",
      password: resolved.password,
    });
    doc.users.push(user);
    doc.tenant.updatedAt = user.updatedAt;
    await store.writeTenant(doc);
    index.emailIndex[email] = { tenantId, userId: user.userId };
    index.updatedAt = user.updatedAt;
    await store.writeIndex(index);
    return {
      user: toPublicB2bDemoUser(user),
      generatedPassword: resolved.generated ? resolved.password : null,
    };
  });
}

export async function deleteB2bDemoTenant(
  tenantId: string,
  r?: B2bDemoRepository,
): Promise<{ tenantId: string; deletedEmails: string[] }> {
  if (!isSafeB2bDemoTenantId(tenantId)) throw new Error("Nederīgs tenant_id.");
  return withLock(async () => {
    const store = repo(r);
    const index = await store.readIndex();
    const doc = await store.readTenant(tenantId);
    if (doc) assertSameTenant(doc.tenant, tenantId);
    const inIndex = index.tenants.some((t) => t.tenantId === tenantId);
    if (!doc && !inIndex) throw new Error("Tenants nav atrasts.");
    const emails = new Set<string>();
    if (doc) {
      for (const u of doc.users) {
        if (u.tenantId === tenantId) emails.add(u.email);
      }
    }
    for (const [email, entry] of Object.entries(index.emailIndex)) {
      if (entry.tenantId === tenantId) emails.add(email);
    }
    await store.deleteTenantStorage(tenantId);
    await store.writeIndex(removeTenantFromB2bDemoIndex(index, tenantId));
    return { tenantId, deletedEmails: [...emails].sort((a, b) => a.localeCompare(b, "lv")) };
  });
}

async function loadOrMigrateOrdersIndex(tenantId: string, r?: B2bDemoRepository): Promise<B2bDemoOrdersIndex> {
  const store = repo(r);
  const existing = await store.readOrdersIndex(tenantId);
  if (existing) return existing;
  const doc = await store.readTenant(tenantId);
  const legacy = (doc?.orders ?? []).filter((o) => o.tenantId === tenantId);
  const now = new Date().toISOString();
  for (const order of legacy) {
    await store.writeOrderRecord(order);
  }
  const next = emptyB2bDemoOrdersIndex(tenantId, now);
  next.rows = legacy.map(b2bDemoOrderToListRow);
  await store.writeOrdersIndex(tenantId, next);
  if (doc && legacy.length > 0) {
    doc.orders = [];
    doc.tenant.updatedAt = now;
    await store.writeTenant(doc);
  }
  return next;
}

export async function listB2bDemoTenantOrderPage(
  tenantId: string,
  query: B2bDemoOrderListQuery = {},
  r?: B2bDemoRepository,
): Promise<B2bDemoOrderListPage> {
  const index = await loadOrMigrateOrdersIndex(tenantId, r);
  return paginateB2bDemoOrderIndex(index, tenantId, query);
}

/** Light rows only. Does not open per-order JSON files. */
export async function listB2bDemoTenantOrders(
  tenantId: string,
  r?: B2bDemoRepository,
): Promise<B2bDemoOrderListPage["rows"]> {
  const index = await loadOrMigrateOrdersIndex(tenantId, r);
  return paginateB2bDemoOrderIndex(index, tenantId, { page: 1, limit: Math.max(index.rows.length, 1) }).rows;
}

export async function getB2bDemoTenantOrder(
  tenantId: string,
  orderId: string,
  r?: B2bDemoRepository,
): Promise<B2bDemoOrder | null> {
  if (!isSafeB2bDemoOrderId(orderId)) return null;
  const store = repo(r);
  const fromFile = await store.readOrderRecord(tenantId, orderId);
  if (fromFile) return assertSameTenant(fromFile, tenantId);
  const doc = await store.readTenant(tenantId);
  const legacy = doc?.orders.find((o) => o.orderId === orderId) ?? null;
  if (!legacy) return null;
  return assertSameTenant(legacy, tenantId);
}

export async function addB2bDemoTenantOrder(
  tenantId: string,
  input: B2bDemoOrderInput,
  r?: B2bDemoRepository,
): Promise<B2bDemoOrder> {
  return withLock(async () => {
    const store = repo(r);
    const doc = await store.readTenant(tenantId);
    if (!doc) throw new Error("Tenants nav atrasts.");
    assertSameTenant(doc.tenant, tenantId);
    const order = createB2bDemoOrder(tenantId, input);
    await store.writeOrderRecord(order);
    const index = (await store.readOrdersIndex(tenantId)) ?? emptyB2bDemoOrdersIndex(tenantId, order.updatedAt);
    await store.writeOrdersIndex(tenantId, upsertB2bDemoOrderListRow(index, b2bDemoOrderToListRow(order), order.updatedAt));
    return order;
  });
}

async function rememberB2bOrderHistory(
  previous: B2bDemoOrder,
  next: B2bDemoOrder,
  history?: { by?: string; action?: "save" | "restore" },
): Promise<void> {
  const { diffAdminChangeFields, snapshotB2bOrder } = await import("@/lib/admin-change-history");
  const before = snapshotB2bOrder(previous);
  const after = snapshotB2bOrder(next);
  if (diffAdminChangeFields(before, after).length === 0) return;
  const { recordAdminChangeHistory } = await import("@/lib/admin-change-history-store");
  await recordAdminChangeHistory({
    kind: "b2b-order",
    recordId: next.orderId,
    tenantId: next.tenantId,
    before,
    after,
    by: history?.by,
    action: history?.action ?? "save",
  });
}

export async function patchB2bDemoTenantOrder(
  tenantId: string,
  orderId: string,
  patch: Partial<B2bDemoOrderInput>,
  r?: B2bDemoRepository,
  history?: { by?: string; action?: "save" | "restore" },
): Promise<B2bDemoOrder> {
  return withLock(async () => {
    const store = repo(r);
    const previous = await getB2bDemoTenantOrder(tenantId, orderId, store);
    if (!previous) throw new Error("Pasūtījums nav atrasts.");
    const next = applyB2bDemoOrderPatch(previous, tenantId, patch);
    await store.writeOrderRecord(next);
    const index = (await store.readOrdersIndex(tenantId)) ?? emptyB2bDemoOrdersIndex(tenantId, next.updatedAt);
    await store.writeOrdersIndex(tenantId, upsertB2bDemoOrderListRow(index, b2bDemoOrderToListRow(next), next.updatedAt));
    await rememberB2bOrderHistory(previous, next, history).catch((e) => {
      console.error("[change-history]", e instanceof Error ? e.message : e);
    });
    return next;
  });
}

export async function deleteB2bDemoTenantOrder(
  tenantId: string,
  orderId: string,
  r?: B2bDemoRepository,
): Promise<void> {
  return withLock(async () => {
    const store = repo(r);
    const existing = await getB2bDemoTenantOrder(tenantId, orderId, store);
    if (!existing) throw new Error("Pasūtījums nav atrasts.");
    assertSameTenant(existing, tenantId);
    await store.deleteOrderRecord(tenantId, orderId);
    const index = (await store.readOrdersIndex(tenantId)) ?? emptyB2bDemoOrdersIndex(tenantId);
    await store.writeOrdersIndex(tenantId, removeB2bDemoOrderListRow(index, tenantId, orderId));
  });
}

export async function readB2bDemoTenantSettings(
  tenantId: string,
  r?: B2bDemoRepository,
): Promise<B2bDemoSettings | null> {
  const doc = await readB2bDemoTenant(tenantId, r);
  if (!doc) return null;
  return assertSameTenant(doc.settings, tenantId);
}

export async function writeB2bDemoTenantSettings(
  tenantId: string,
  role: B2bDemoRole,
  patch: B2bDemoSettingsPatch,
  requestedTenantId?: unknown,
  r?: B2bDemoRepository,
): Promise<B2bDemoSettings> {
  if (!canWriteB2bDemoSettings(role)) {
    throw new B2bDemoIsolationError("Tikai īpašnieks var mainīt iestatījumus.");
  }
  rejectForeignTenantId(requestedTenantId, tenantId);
  return withLock(async () => {
    const store = repo(r);
    const doc = await store.readTenant(tenantId);
    if (!doc) throw new Error("Tenants nav atrasts.");
    doc.settings = applyB2bDemoSettingsPatch(doc.settings, tenantId, patch);
    doc.tenant.updatedAt = doc.settings.updatedAt;
    await store.writeTenant(doc);
    return doc.settings;
  });
}

export async function listB2bDemoTenantUsers(
  tenantId: string,
  r?: B2bDemoRepository,
): Promise<B2bDemoUserPublic[]> {
  const doc = await readB2bDemoTenant(tenantId, r);
  if (!doc) return [];
  return listPublicB2bDemoUsers(doc.users, tenantId);
}

export async function addB2bDemoTenantEmployee(
  tenantId: string,
  role: B2bDemoRole,
  input: { email: string; name: string; password: string },
  r?: B2bDemoRepository,
): Promise<B2bDemoUserPublic> {
  if (!canManageB2bDemoUsers(role)) {
    throw new B2bDemoIsolationError("Tikai īpašnieks var pievienot lietotājus.");
  }
  return withLock(async () => {
    const store = repo(r);
    const index = await store.readIndex();
    const email = normalizeB2bDemoEmail(input.email);
    if (index.emailIndex[email]) throw new Error("Šis e-pasts jau ir reģistrēts.");
    const doc = await store.readTenant(tenantId);
    if (!doc) throw new Error("Tenants nav atrasts.");
    const user = createB2bDemoUser({
      tenantId,
      email,
      name: input.name,
      role: "employee",
      password: input.password,
    });
    doc.users.push(user);
    doc.tenant.updatedAt = user.updatedAt;
    await store.writeTenant(doc);
    index.emailIndex[email] = { tenantId, userId: user.userId };
    index.updatedAt = user.updatedAt;
    await store.writeIndex(index);
    return toPublicB2bDemoUser(user);
  });
}

export async function upsertB2bDemoAuctionSession(
  tenantId: string,
  row: B2bDemoEncryptedAuctionSession,
  r?: B2bDemoRepository,
): Promise<B2bDemoEncryptedAuctionSession> {
  assertSameTenant(row, tenantId);
  return withLock(async () => {
    const store = repo(r);
    const doc = await store.readTenant(tenantId);
    if (!doc) throw new Error("Tenants nav atrasts.");
    const rest = doc.auctionSessions.filter((s) => s.platform !== row.platform);
    doc.auctionSessions = [...rest, row];
    doc.tenant.updatedAt = row.updatedAt;
    await store.writeTenant(doc);
    return row;
  });
}

export async function clearB2bDemoAuctionSession(
  tenantId: string,
  platform: B2bDemoEncryptedAuctionSession["platform"],
  r?: B2bDemoRepository,
): Promise<void> {
  return withLock(async () => {
    const store = repo(r);
    const doc = await store.readTenant(tenantId);
    if (!doc) throw new Error("Tenants nav atrasts.");
    doc.auctionSessions = doc.auctionSessions.filter((s) => s.platform !== platform);
    doc.tenant.updatedAt = new Date().toISOString();
    await store.writeTenant(doc);
  });
}

export async function listB2bDemoAuctionSessions(
  tenantId: string,
  r?: B2bDemoRepository,
): Promise<B2bDemoEncryptedAuctionSession[]> {
  const doc = await readB2bDemoTenant(tenantId, r);
  if (!doc) return [];
  return doc.auctionSessions.filter((s) => s.tenantId === tenantId);
}

export async function tenantCount(r?: B2bDemoRepository): Promise<number> {
  const index = await repo(r).readIndex();
  return index.tenants.length;
}

export { createMemoryB2bDemoRepository };
