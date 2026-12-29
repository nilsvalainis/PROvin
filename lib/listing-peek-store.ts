import "server-only";

import { LISTING_PEEK_CLOSED_REASONS, type ListingPeekClosedReason } from "@/lib/listing-peek-closed-reason";
import path from "path";
import { randomUUID } from "crypto";
import {
  normalizeCustomerEmail as normalizePeekEmail,
  normalizeCustomerPhoneKey as normalizePeekPhoneKey,
} from "@/lib/admin-customer-identity";
import { jsonDocShapeError, readJsonDoc, updateJsonDoc, type JsonDocTarget } from "@/lib/json-doc-cas";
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

import { LISTING_PEEK_DRAFT_BY_MAX, LISTING_PEEK_DRAFT_MAX_LEN } from "@/lib/listing-peek-draft";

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
  /** Nav lauka = e-pasts (kā visiem agrākajiem ierakstiem). */
  commentVia?: "whatsapp";
  /** «Pabeigts» bez nosūtītas atbildes: iemesls, lai nekas nepazūd. */
  closedReason?: ListingPeekClosedReason;
  /** Vienreizējs atgādinājums klientam (tikai ar admina apstiprinājumu) - kad nosūtīts. */
  reminderSentAt?: string;
  /** Agrākās sludinājuma saites (klients atsūtīja jaunu); vecā paliek vēsturē. */
  previousListingUrls?: string[];
  /** Nesūtīts komentāra melnraksts (asistents vai admins); nosūtot tiek notīrīts. */
  commentDraft?: string;
  commentDraftAt?: string;
  commentDraftBy?: string;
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
  const commentDraft =
    typeof o.commentDraft === "string" && o.commentDraft.trim() ? o.commentDraft : undefined;
  const commentDraftAt =
    commentDraft && typeof o.commentDraftAt === "string" && o.commentDraftAt.trim()
      ? o.commentDraftAt.trim()
      : undefined;
  const commentDraftBy =
    commentDraft && typeof o.commentDraftBy === "string" && o.commentDraftBy.trim()
      ? o.commentDraftBy.trim().slice(0, LISTING_PEEK_DRAFT_BY_MAX)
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
    ...(commentSentAt && o.commentVia === "whatsapp" ? { commentVia: "whatsapp" as const } : {}),
    ...(Array.isArray(o.previousListingUrls) && o.previousListingUrls.some((u) => typeof u === "string" && u)
      ? { previousListingUrls: o.previousListingUrls.filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, 10) }
      : {}),
    ...(typeof o.reminderSentAt === "string" && Number.isFinite(Date.parse(o.reminderSentAt)) ? { reminderSentAt: o.reminderSentAt } : {}),
    ...(LISTING_PEEK_CLOSED_REASONS.includes(o.closedReason as ListingPeekClosedReason) ? { closedReason: o.closedReason as ListingPeekClosedReason } : {}),
    ...(commentDraft ? { commentDraft } : {}),
    ...(commentDraftAt ? { commentDraftAt } : {}),
    ...(commentDraftBy ? { commentDraftBy } : {}),
    ...(photos.length > 0 ? { photos } : {}),
  };
}

/** `null` = faila vēl nav. Dokuments bez `entries` masīva ir bojāts, nevis tukšs. */
function parseDoc(raw: unknown | null): ListingPeekDoc {
  if (raw === null) return emptyDoc();
  const p = raw as Partial<ListingPeekDoc>;
  if (!Array.isArray(p.entries)) throw jsonDocShapeError("listing_peeks");
  const entries: ListingPeekEntry[] = [];
  for (const item of p.entries) {
    const entry = parseEntry(item);
    if (entry) entries.push(entry);
  }
  return {
    version: 1,
    updatedAt: typeof p.updatedAt === "string" && p.updatedAt.trim() ? p.updatedAt.trim() : new Date().toISOString(),
    entries,
  };
}

/** Visi pieteikumi vienā failā: lasīšanas kļūda nekad nav «0 pieteikumu», raksts - ar ETag (`json-doc-cas`). */
function docTarget(): JsonDocTarget {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  return {
    blob: token ? { pathname: BLOB_PATHNAME, token } : null,
    file: path.join(process.cwd(), RELATIVE_DIR, FILENAME),
  };
}

async function readDoc(): Promise<ListingPeekDoc> {
  return parseDoc(await readJsonDoc(docTarget()));
}

/**
 * Tikai lasīšanai (saraksts, viens ieraksts, polling skaitītāji): viens Blob GET uz ~3 s un
 * kopīgs inflight solījums, lai vienā lapas ielādē 3–4 izsaukumi nedara 3–4 GET.
 * Rakstīšanas ceļi vienmēr lasa svaigi (`updateDoc`).
 */
const READ_CACHE_TTL_MS = 3000;
type ReadCache = { at: number; doc: ListingPeekDoc } | null;
/**
 * `globalThis`: Next servera darbības un lapas renderē atsevišķos moduļu slāņos. Ar moduļa mainīgo lapa pēc «Noraidīt»
 * vēl 3 s rādīja veco statusu, jo darbība notīrīja tikai savu kešu.
 */
const shared = globalThis as unknown as { __provinPeekCache?: { read: ReadCache; inflight: Promise<ListingPeekDoc> | null; writes: number } };
const cache = (shared.__provinPeekCache ??= { read: null, inflight: null, writes: 0 });

async function readDocCached(): Promise<ListingPeekDoc> {
  if (cache.read && Date.now() - cache.read.at < READ_CACHE_TTL_MS) return cache.read.doc;
  if (cache.inflight) return cache.inflight;
  // Lasīšana, kas sākta pirms raksta, drīkst atbildēt tikai saviem gaidītājiem - kešā vecais saraksts nenonāk.
  const writes = cache.writes;
  const run: Promise<ListingPeekDoc> = readDoc()
    .then((doc) => {
      if (cache.writes === writes) cache.read = { at: Date.now(), doc };
      return doc;
    })
    .finally(() => {
      if (cache.inflight === run) cache.inflight = null;
    });
  cache.inflight = run;
  return run;
}

function dropReadCache(): void {
  cache.writes += 1;
  cache.read = null;
  cache.inflight = null;
}

async function updateDoc<R>(
  mutate: (doc: ListingPeekDoc) => { result: R; next?: ListingPeekDoc },
): Promise<R> {
  dropReadCache();
  try {
    return await updateJsonDoc(docTarget(), (raw) => mutate(parseDoc(raw)));
  } finally {
    dropReadCache();
  }
}

/** Maina vienu ierakstu; `null` = tāda ieraksta nav vai `change` atgrieza `null` (nekas netiek rakstīts). */
async function updateEntry(
  id: string,
  change: (entry: ListingPeekEntry) => ListingPeekEntry | null,
): Promise<ListingPeekEntry | null> {
  return updateDoc((doc) => {
    const current = doc.entries.find((e) => e.id === id);
    const next = current ? change(current) : null;
    if (!next) return { result: null };
    return {
      result: next,
      next: { ...doc, updatedAt: new Date().toISOString(), entries: doc.entries.map((e) => (e.id === id ? next : e)) },
    };
  });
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

  return updateDoc<CreateListingPeekResult>((doc) => {
    // Raksts izdevās, bet atbilde pazuda un Blob klients to atkārtoja: ieraksts jau ir, nevis «limits».
    if (doc.entries.some((e) => e.id === entry.id)) return { result: { ok: true, entry } };
    const refusal = refuseListingPeek(doc.entries, { email, phoneKey, exempt, now });
    if (refusal) return { result: refusal };
    return {
      result: { ok: true, entry },
      next: { ...doc, updatedAt: entry.createdAt, entries: [entry, ...doc.entries].slice(0, MAX_ENTRIES) },
    };
  });
}

function refuseListingPeek(
  entries: readonly ListingPeekEntry[],
  { email, phoneKey, exempt, now }: { email: string; phoneKey: string; exempt: boolean; now: number },
): Extract<CreateListingPeekResult, { ok: false }> | null {
  const openCount = countOpenListingPeeks(entries);
  const queueLimit = getListingPeekQueueLimit();
  if (isListingPeekQueuePaused(openCount, queueLimit)) {
    return {
      ok: false,
      reason: "queue_paused",
      retryAfterSec: 3600,
    };
  }

  if (!exempt) {
    const lastForEmail = entries
      .filter((e) => e.email === email)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];

    if (lastForEmail) {
      const lastMs = Date.parse(lastForEmail.createdAt);
      if (Number.isFinite(lastMs) && now - lastMs < COOLDOWN_MS) {
        return {
          ok: false,
          reason: "contact_rate_limited",
          retryAfterSec: cooldownRetryAfterSec(lastMs, now),
        };
      }
    }

    if (phoneKey.length >= 8) {
      const lastForPhone = entries
        .filter((e) => e.phone && normalizePeekPhoneKey(e.phone) === phoneKey)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];

      if (lastForPhone) {
        const lastMs = Date.parse(lastForPhone.createdAt);
        if (Number.isFinite(lastMs) && now - lastMs < COOLDOWN_MS) {
          return {
            ok: false,
            reason: "contact_rate_limited",
            retryAfterSec: cooldownRetryAfterSec(lastMs, now),
          };
        }
      }
    }
  }

  return null;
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

function withoutDraft(e: ListingPeekEntry): ListingPeekEntry {
  const next = { ...e };
  delete next.commentDraft;
  delete next.commentDraftAt;
  delete next.commentDraftBy;
  return next;
}

export async function markListingPeekCommentSent(
  id: string,
  comment: string,
  via: "email" | "whatsapp" = "email",
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  const text = comment.trim();
  if (!trimmed || text.length < 8) return null;
  const commentSentAt = new Date().toISOString();
  return updateEntry(trimmed, (e) => {
    const { commentVia: _prev, ...rest } = withoutDraft(e);
    return {
      ...rest,
      status: "completed",
      comment: text,
      commentSentAt,
      ...(via === "whatsapp" ? { commentVia: "whatsapp" as const } : {}),
    };
  });
}

/**
 * Saglabā (vai dzēš, ja teksts tukšs) klientam domāto komentāra melnrakstu. Nesūta e-pastu, statusu nemaina.
 * `null` = tāda ieraksta nav.
 */
export async function setListingPeekCommentDraft(
  id: string,
  text: string,
  by?: string,
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const body = text.slice(0, LISTING_PEEK_DRAFT_MAX_LEN);
  const author = by?.trim().slice(0, LISTING_PEEK_DRAFT_BY_MAX) || undefined;
  return updateEntry(trimmed, (e) => {
    const rest = withoutDraft(e);
    if (!body.trim()) return rest;
    return {
      ...rest,
      commentDraft: body,
      commentDraftAt: new Date().toISOString(),
      ...(author ? { commentDraftBy: author } : {}),
    };
  });
}

/** Atzīmē atgādinājumu kā nosūtītu; atgriež `null`, ja ieraksta nav vai atgādinājums jau bijis (vienreiz). */
export async function markListingPeekReminderSent(id: string): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  let already = false;
  const saved = await updateEntry(trimmed, (e) => {
    if (e.reminderSentAt) {
      already = true;
      return e;
    }
    return { ...e, reminderSentAt: new Date().toISOString() };
  });
  return already ? null : saved;
}

/** Atcel atzīmi, ja e-pasts tomēr neaizgāja (lai atgādinājumu var mēģināt vēlreiz). */
export async function clearListingPeekReminderSent(id: string): Promise<void> {
  await updateEntry(id.trim(), ({ reminderSentAt: _r, ...e }) => e);
}

export async function updateListingPeekStatus(
  id: string,
  status: ListingPeekStatus,
  closedReason?: ListingPeekClosedReason,
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed || !isStatus(status)) return null;
  // Iemesls paliek ierakstā, lai «Atsaukt» pēc «Noraidīt» / «Atjaunot» to neatņemtu (parādās tikai pabeigtam bez atbildes).
  return updateEntry(trimmed, ({ closedReason: old, ...e }) => {
    const keep = status === "new" ? undefined : status === "completed" ? (closedReason ?? old) : old;
    return { ...e, status, ...(keep && !e.commentSentAt ? { closedReason: keep } : {}) };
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
  const before = (await readDoc()).entries.find((e) => e.id === trimmed);
  if (!before) return { ok: false, reason: "missing" };
  if (parseListingPeekPhotos(before.photos).length >= LISTING_PEEK_MAX_PHOTOS) return { ok: false, reason: "limit" };

  const photoId = randomUUID();
  await writeListingPeekPhotoJpeg(trimmed, photoId, jpeg);
  const photo: ListingPeekPhotoRef = { id: photoId };
  let limit = false;
  const saved = await updateEntry(trimmed, (e) => {
    const current = parseListingPeekPhotos(e.photos);
    limit = current.length >= LISTING_PEEK_MAX_PHOTOS;
    return limit ? null : { ...e, photos: [...current, photo] };
  });
  if (saved) return { ok: true, photo };
  await deleteListingPeekPhotoJpeg(trimmed, photoId);
  return { ok: false, reason: limit ? "limit" : "missing" };
}

export async function removeListingPeekPhoto(id: string, photoId: string): Promise<boolean> {
  const trimmed = id.trim();
  const photo = photoId.trim().toLowerCase();
  if (!trimmed || !photo) return false;
  const saved = await updateEntry(trimmed, (e) => {
    const current = parseListingPeekPhotos(e.photos);
    const photos = current.filter((p) => p.id !== photo);
    if (photos.length === current.length) return null;
    const next: ListingPeekEntry = { ...e, photos };
    if (photos.length === 0) delete next.photos;
    return next;
  });
  if (!saved) return false;
  await deleteListingPeekPhotoJpeg(trimmed, photo);
  return true;
}

/** Klients atsūtīja jaunu sludinājumu: jaunā saite kļūst aktīva, vecā paliek `previousListingUrls`. `null` = nav ieraksta. */
export async function updateListingPeekListingUrl(id: string, url: string): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  const next = url.trim();
  if (!trimmed || !next) return null;
  return updateEntry(trimmed, (e) => {
    if (e.listingUrl === next) return e;
    const previous = [e.listingUrl, ...(e.previousListingUrls ?? [])].filter((u) => u && u !== next);
    return { ...e, listingUrl: next, previousListingUrls: [...new Set(previous)].slice(0, 10) };
  });
}

export async function updateListingPeekContact(
  id: string,
  input: { email?: string; phone?: string },
): Promise<ListingPeekEntry | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  return updateEntry(trimmed, (e) => {
    const email = input.email !== undefined ? normalizePeekEmail(input.email) : e.email;
    if (!email) return null;
    return { ...e, email, phone: input.phone !== undefined ? input.phone.trim() : e.phone };
  });
}
