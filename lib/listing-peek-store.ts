import "server-only";

import fs from "fs/promises";
import path from "path";
import { get } from "@vercel/blob";
import { mutateJsonDocument } from "@/lib/blob-json-cas";
import { randomUUID } from "crypto";
import {
  normalizeCustomerEmail as normalizePeekEmail,
  normalizeCustomerPhoneKey as normalizePeekPhoneKey,
} from "@/lib/admin-customer-identity";
import { canonicalizeListingUrl } from "@/lib/order-field-validation";
import {
  deleteListingPeekPhotoJpeg,
  writeListingPeekPhotoJpeg,
} from "@/lib/listing-peek-photo-bytes";
import {
  LISTING_PEEK_MAX_PHOTOS,
  parseListingPeekPhotos,
  type ListingPeekPhotoRef,
} from "@/lib/listing-peek-photos";
import {
  countOpenListingPeeks,
  getListingPeekQueueLimit,
  isListingPeekQueuePaused,
} from "@/lib/listing-peek-queue";

export { normalizePeekEmail, normalizePeekPhoneKey };

const RELATIVE_DIR = ".data/listing-peeks";
const FILENAME = "index.json";
const BLOB_PATHNAME = "listing-peeks/index.json";

/** Legacy field — jauni ieraksti bez lokācijas. */
export type ListingPeekLocation = "lv" | "abroad";

export type ListingPeekStatus = "new" | "in_progress" | "completed" | "rejected";

export type ListingPeekEntry = {
  id: string;
  email: string;
  phone: string;
  listingUrl: string;
  /** Klienta VIN vai numurzīme. Veciem ierakstiem var nebūt. */
  vin?: string;
  /** Kur uzzināja. Veciem ierakstiem var nebūt. */
  heardAbout?: string;
  /** @deprecated Nav formā; vecie ieraksti var saturēt. */
  location?: ListingPeekLocation;
  createdAt: string;
  status: ListingPeekStatus;
  source: "risk_audit_guide" | "listing_peek";
  /** Pēdējā nosūtītā klienta vēstule — lai var nolasīt un papildināt. */
  comment?: string;
  commentSentAt?: string;
  /** JPEG, ko nosūtīt klientam kopā ar vēstuli. */
  photos?: ListingPeekPhotoRef[];
};

type ListingPeekDoc = {
  version: 1;
  updatedAt: string;
  entries: ListingPeekEntry[];
};

const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 500;

/**
 * Operatora testkontakti - bez 7 dienu / kontaktlimita. Nāk no servera env (komatiem atdalīti),
 * kodā tos neglabā - repo ir publisks: LISTING_PEEK_OWNER_EMAILS, LISTING_PEEK_OWNER_PHONES.
 * Nav iestatīts - izņēmumu nav (visiem parastais limits).
 */
function envList(name: string): string[] {
  return (process.env[name] ?? "")
    .split(/[,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function isListingPeekRateLimitExempt(email: string, phone: string): boolean {
  const emails = new Set(envList("LISTING_PEEK_OWNER_EMAILS").map(normalizePeekEmail));
  if (emails.size > 0 && emails.has(normalizePeekEmail(email))) return true;
  const phoneKeys = new Set(envList("LISTING_PEEK_OWNER_PHONES").map(normalizePeekPhoneKey).filter(Boolean));
  const phoneKey = normalizePeekPhoneKey(phone);
  return phoneKey.length > 0 && phoneKeys.has(phoneKey);
}

function cooldownRetryAfterSec(lastMs: number, now: number): number {
  return Math.max(1, Math.ceil((COOLDOWN_MS - (now - lastMs)) / 1000));
}

function emptyDoc(): ListingPeekDoc {
  return { version: 1, updatedAt: new Date().toISOString(), entries: [] };
}

function isLocation(v: unknown): v is ListingPeekLocation {
  return v === "lv" || v === "abroad";
}

function isStatus(v: unknown): v is ListingPeekStatus {
  return v === "new" || v === "in_progress" || v === "completed" || v === "rejected";
}

function parseEntry(raw: unknown): ListingPeekEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<ListingPeekEntry>;
  const id = typeof o.id === "string" && o.id.trim() ? o.id.trim() : null;
  const email = typeof o.email === "string" ? normalizePeekEmail(o.email) : "";
  const phone = typeof o.phone === "string" ? o.phone.trim() : "";
  const listingUrl = typeof o.listingUrl === "string" ? canonicalizeListingUrl(o.listingUrl) : "";
  const vin = typeof o.vin === "string" && o.vin.trim() ? o.vin.trim().toUpperCase() : undefined;
  const heardAbout =
    typeof o.heardAbout === "string" && o.heardAbout.trim() ? o.heardAbout.trim() : undefined;
  const createdAt =
    typeof o.createdAt === "string" && o.createdAt.trim() ? o.createdAt.trim() : null;
  if (!id || !email || !listingUrl || !createdAt || !isStatus(o.status)) {
    return null;
  }
  const source =
    o.source === "listing_peek" || o.source === "risk_audit_guide" ? o.source : "listing_peek";
  const comment = typeof o.comment === "string" && o.comment.trim() ? o.comment.trim() : undefined;
  const commentSentAt =
    typeof o.commentSentAt === "string" && o.commentSentAt.trim()
      ? o.commentSentAt.trim()
      : undefined;
  const photos = parseListingPeekPhotos(o.photos);
  return {
    id,
    email,
    phone,
    listingUrl,
    ...(vin ? { vin } : {}),
    ...(heardAbout ? { heardAbout } : {}),
    ...(isLocation(o.location) ? { location: o.location } : {}),
    createdAt,
    status: o.status,
    source,
    ...(comment ? { comment } : {}),
    ...(commentSentAt ? { commentSentAt } : {}),
    ...(photos.length > 0 ? { photos } : {}),
  };
}

function parseDoc(raw: string): ListingPeekDoc {
  try {
    const p = JSON.parse(raw) as Partial<ListingPeekDoc>;
    const entries: ListingPeekEntry[] = [];
    if (Array.isArray(p.entries)) {
      for (const item of p.entries) {
        const entry = parseEntry(item);
        if (entry) entries.push(entry);
      }
    }
    return {
      version: 1,
      updatedAt:
        typeof p.updatedAt === "string" && p.updatedAt.trim()
          ? p.updatedAt.trim()
          : new Date().toISOString(),
      entries,
    };
  } catch {
    return emptyDoc();
  }
}

function blobToken(): string | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  return token || null;
}

function filesystemPath(): string {
  return path.join(process.cwd(), RELATIVE_DIR, FILENAME);
}

async function readFromBlob(token: string): Promise<ListingPeekDoc | null> {
  try {
    const res = await get(BLOB_PATHNAME, {
      access: "private",
      token,
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return parseDoc(text);
  } catch {
    return null;
  }
}


async function readFromFilesystem(): Promise<ListingPeekDoc | null> {
  try {
    const raw = await fs.readFile(filesystemPath(), "utf8");
    return parseDoc(raw);
  } catch {
    return null;
  }
}

async function readDoc(): Promise<ListingPeekDoc> {
  const token = blobToken();
  if (token) {
    const fromBlob = await readFromBlob(token);
    if (fromBlob) return fromBlob;
  }
  const fromFs = await readFromFilesystem();
  return fromFs ?? emptyDoc();
}

/**
 * Tikai lasīšanai (saraksts, viens ieraksts, polling skaitītāji): viens Blob GET uz ~3 s un
 * kopīgs inflight solījums, lai vienā lapas ielādē 3–4 izsaukumi nedara 3–4 GET.
 * Rakstīšanas ceļi (read-modify-write) vienmēr lasa svaigi ar `readDoc()`.
 */
const READ_CACHE_TTL_MS = 3000;
let readCache: { at: number; doc: ListingPeekDoc } | null = null;
let readInflight: Promise<ListingPeekDoc> | null = null;

async function readDocCached(): Promise<ListingPeekDoc> {
  if (readCache && Date.now() - readCache.at < READ_CACHE_TTL_MS) return readCache.doc;
  if (readInflight) return readInflight;
  readInflight = readDoc()
    .then((doc) => {
      readCache = { at: Date.now(), doc };
      return doc;
    })
    .finally(() => {
      readInflight = null;
    });
  return readInflight;
}

function listingPeekDocPaths(): {
  blobPathname: string | null;
  token: string | null;
  filesystemPath: string;
} {
  const token = blobToken();
  return {
    blobPathname: token ? BLOB_PATHNAME : null,
    token,
    filesystemPath: filesystemPath(),
  };
}

async function mutateListingPeekDoc<R>(
  mutate: (doc: ListingPeekDoc) => { next: ListingPeekDoc; result: R } | { result: R },
): Promise<R> {
  readCache = null;
  const paths = listingPeekDocPaths();
  const value = await mutateJsonDocument<ListingPeekDoc, R>({
    blobPathname: paths.blobPathname,
    token: paths.token,
    filesystemPath: paths.token && process.env.VERCEL === "1" ? null : paths.filesystemPath,
    empty: emptyDoc,
    parse: parseDoc,
    serialize: (doc) => JSON.stringify(doc),
    mutate,
  });
  readCache = null;
  return value;
}

export type CreateListingPeekResult =
  | { ok: true; entry: ListingPeekEntry }
  | {
      ok: false;
      reason: "contact_rate_limited" | "queue_paused";
      retryAfterSec: number;
    };

export async function createListingPeek(input: {
  email: string;
  phone: string;
  listingUrl: string;
  vin: string;
  heardAbout: string;
}): Promise<CreateListingPeekResult> {
  const email = normalizePeekEmail(input.email);
  const phone = input.phone.trim();
  const phoneKey = normalizePeekPhoneKey(phone);
  const listingUrl = canonicalizeListingUrl(input.listingUrl);
  const now = Date.now();
  const exempt = isListingPeekRateLimitExempt(email, phone);

  return mutateListingPeekDoc<CreateListingPeekResult>((doc) => {
    const openCount = countOpenListingPeeks(doc.entries);
    const queueLimit = getListingPeekQueueLimit();
    if (isListingPeekQueuePaused(openCount, queueLimit)) {
      return {
        result: {
          ok: false,
          reason: "queue_paused",
          retryAfterSec: 3600,
        },
      };
    }

    if (!exempt) {
      const lastForEmail = doc.entries
        .filter((e) => e.email === email)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];

      if (lastForEmail) {
        const lastMs = Date.parse(lastForEmail.createdAt);
        if (Number.isFinite(lastMs) && now - lastMs < COOLDOWN_MS) {
          return {
            result: {
              ok: false,
              reason: "contact_rate_limited",
              retryAfterSec: cooldownRetryAfterSec(lastMs, now),
            },
          };
        }
      }

      if (phoneKey.length >= 8) {
        const lastForPhone = doc.entries
          .filter((e) => e.phone && normalizePeekPhoneKey(e.phone) === phoneKey)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];

        if (lastForPhone) {
          const lastMs = Date.parse(lastForPhone.createdAt);
          if (Number.isFinite(lastMs) && now - lastMs < COOLDOWN_MS) {
            return {
              result: {
                ok: false,
                reason: "contact_rate_limited",
                retryAfterSec: cooldownRetryAfterSec(lastMs, now),
              },
            };
          }
        }
      }
    }

    const entry: ListingPeekEntry = {
      id: randomUUID(),
      email,
      phone,
      listingUrl,
      vin: input.vin.trim().toUpperCase(),
      heardAbout: input.heardAbout.trim(),
      createdAt: new Date(now).toISOString(),
      status: "new",
      source: "listing_peek",
    };

    return {
      next: {
        ...doc,
        entries: [entry, ...doc.entries].slice(0, MAX_ENTRIES),
        updatedAt: entry.createdAt,
      },
      result: { ok: true, entry },
    };
  });
}

export async function listListingPeeks(limit = 100): Promise<ListingPeekEntry[]> {
  const doc = await readDocCached();
  return doc.entries
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, Math.max(1, Math.min(limit, MAX_ENTRIES)));
}

/** Snapshot for public homepage pause UI (and API). */
/** Admin žetoni / saraksts — kopīgs kešs (~3 s), lai polling un lapas ielāde nedublētu Blob GET. */
export async function readListingPeekDocForAdminRead(): Promise<ListingPeekDoc> {
  return readDocCached();
}

export async function getListingPeekQueueSnapshot(): Promise<{
  openCount: number;
  limit: number;
  paused: boolean;
}> {
  const doc = await readDocCached();
  const openCount = countOpenListingPeeks(doc.entries);
  const limit = getListingPeekQueueLimit();
  return {
    openCount,
    limit,
    paused: isListingPeekQueuePaused(openCount, limit),
  };
}

export async function isListingPeekPublicQueuePaused(): Promise<boolean> {
  const snap = await getListingPeekQueueSnapshot();
  return snap.paused;
}

export async function getListingPeekById(id: string): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const doc = await readDocCached();
  return doc.entries.find((e) => e.id === trimmed) ?? null;
}

export async function markListingPeekCommentSent(
  id: string,
  comment: string,
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  const text = comment.trim();
  if (!trimmed || text.length < 8) return null;
  return mutateListingPeekDoc((doc) => {
    const idx = doc.entries.findIndex((e) => e.id === trimmed);
    if (idx < 0) return { result: null };
    const sentAt = new Date().toISOString();
    const next: ListingPeekEntry = {
      ...doc.entries[idx],
      status: "completed",
      comment: text,
      commentSentAt: sentAt,
    };
    const entries = [...doc.entries];
    entries[idx] = next;
    return { next: { ...doc, entries, updatedAt: sentAt }, result: next };
  });
}

export async function updateListingPeekStatus(
  id: string,
  status: ListingPeekStatus,
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed || !isStatus(status)) return null;
  return mutateListingPeekDoc((doc) => {
    const idx = doc.entries.findIndex((e) => e.id === trimmed);
    if (idx < 0) return { result: null };
    const next = { ...doc.entries[idx], status };
    const entries = [...doc.entries];
    entries[idx] = next;
    const updatedAt = new Date().toISOString();
    return { next: { ...doc, entries, updatedAt }, result: next };
  });
}

export type AddListingPeekPhotoResult =
  | { ok: true; photo: ListingPeekPhotoRef }
  | { ok: false; reason: "missing" | "limit" };

/** Saglabā JPEG un pieraksta id pie vērtējuma. Operators var noņemt pirms sūtīšanas. */
export async function addListingPeekPhoto(
  id: string,
  jpeg: Buffer,
): Promise<AddListingPeekPhotoResult> {
  const trimmed = id.trim();
  if (!trimmed || jpeg.length === 0) return { ok: false, reason: "missing" };

  // Pirms JPEG augšupielādes ātri pārbaudām, vai ieraksts eksistē un nav sasniegts foto limits.
  const preDoc = await readDoc();
  const preEntry = preDoc.entries.find((e) => e.id === trimmed);
  if (!preEntry) return { ok: false, reason: "missing" };
  if (parseListingPeekPhotos(preEntry.photos).length >= LISTING_PEEK_MAX_PHOTOS) {
    return { ok: false, reason: "limit" };
  }

  const photoId = randomUUID();
  // Vispirms saglabājam JPEG, tad atjauninām indeksu - ja JPEG rakstīšana neizdodas, indekss paliek tīrs.
  await writeListingPeekPhotoJpeg(trimmed, photoId, jpeg);

  let added: AddListingPeekPhotoResult;
  try {
    added = await mutateListingPeekDoc<AddListingPeekPhotoResult>((doc) => {
      const idx = doc.entries.findIndex((e) => e.id === trimmed);
      if (idx < 0) return { result: { ok: false, reason: "missing" } };
      const current = parseListingPeekPhotos(doc.entries[idx].photos);
      if (current.length >= LISTING_PEEK_MAX_PHOTOS) return { result: { ok: false, reason: "limit" } };
      const photo: ListingPeekPhotoRef = { id: photoId };
      const next: ListingPeekEntry = {
        ...doc.entries[idx],
        photos: [...current, photo],
      };
      const entries = [...doc.entries];
      entries[idx] = next;
      return {
        next: { ...doc, entries, updatedAt: new Date().toISOString() },
        result: { ok: true, photo },
      };
    });
  } catch (err) {
    await deleteListingPeekPhotoJpeg(trimmed, photoId).catch(() => undefined);
    throw err;
  }
  if (!added.ok) {
    await deleteListingPeekPhotoJpeg(trimmed, photoId).catch(() => undefined);
    return added;
  }
  return added;
}

export async function removeListingPeekPhoto(id: string, photoId: string): Promise<boolean> {
  const trimmed = id.trim();
  const photo = photoId.trim().toLowerCase();
  if (!trimmed || !photo) return false;
  const removed = await mutateListingPeekDoc((doc) => {
    const idx = doc.entries.findIndex((e) => e.id === trimmed);
    if (idx < 0) return { result: false };
    const current = parseListingPeekPhotos(doc.entries[idx].photos);
    if (!current.some((p) => p.id === photo)) return { result: false };
    const photos = current.filter((p) => p.id !== photo);
    const next: ListingPeekEntry = {
      ...doc.entries[idx],
      ...(photos.length > 0 ? { photos } : {}),
    };
    if (photos.length === 0) delete next.photos;
    const entries = [...doc.entries];
    entries[idx] = next;
    return {
      next: { ...doc, entries, updatedAt: new Date().toISOString() },
      result: true,
    };
  });
  if (!removed) return false;
  await deleteListingPeekPhotoJpeg(trimmed, photo);
  return true;
}

export async function updateListingPeekContact(
  id: string,
  input: { email?: string; phone?: string },
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  return mutateListingPeekDoc((doc) => {
    const idx = doc.entries.findIndex((e) => e.id === trimmed);
    if (idx < 0) return { result: null };
    const current = doc.entries[idx];
    const nextEmail =
      input.email !== undefined ? normalizePeekEmail(input.email) : current.email;
    const nextPhone = input.phone !== undefined ? input.phone.trim() : current.phone;
    if (!nextEmail) return { result: null };
    const next: ListingPeekEntry = { ...current, email: nextEmail, phone: nextPhone };
    const entries = [...doc.entries];
    entries[idx] = next;
    const updatedAt = new Date().toISOString();
    return { next: { ...doc, entries, updatedAt }, result: next };
  });
}
