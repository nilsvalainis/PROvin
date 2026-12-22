/**
 * Ārējās rezerves kopijas faila formāts (tīrs Node, bez `@/` importiem - to lieto arī
 * `scripts/offsite-backup-restore.mjs`, kam jāstrādā bez Next).
 *
 * Fails:  "PROVINBK1\n" | uint32 BE galvenes garums | galvene (JSON) | AES-256-GCM(gzip(dienas kopija)) | 16 B tags
 * Galvene nav šifrēta, bet ir GCM AAD - to nevar nemanāmi nomainīt. Personas datu tajā nav.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

export const OFFSITE_MAGIC = Buffer.from("PROVINBK1\n", "ascii");
const TAG_BYTES = 16;
const MAX_HEADER_BYTES = 64 * 1024;
/** Dienas kopijas manifests ir faila sākumā; lielāks par šo nav ticams. */
const MAX_MANIFEST_CHARS = 1024 * 1024;
const DROPBOX_HASH_BLOCK = 4 * 1024 * 1024;

/** Tikai šāda nosaukuma failus rotācija drīkst dzēst. */
const BACKUP_NAME_RE = /^provin-backup-(\d{4}-\d{2}-\d{2})\.json\.gz\.enc$/;

export function offsiteBackupFileName(snapshotDate: string): string {
  return `provin-backup-${snapshotDate}.json.gz.enc`;
}

export function offsiteBackupDateFromName(name: string): string | null {
  return BACKUP_NAME_RE.exec(name)?.[1] ?? null;
}

export function offsiteSidecarName(backupName: string): string {
  return `${backupName}.manifest.json`;
}

export type OffsiteHeader = {
  version: 1;
  alg: "aes-256-gcm";
  compression: "gzip";
  keyId: string;
  iv: string;
  snapshotDate: string;
  createdAt: string;
};

export type OffsiteSidecar = {
  version: 1;
  file: string;
  snapshotDate: string;
  createdAt: string;
  keyId: string;
  encryptedBytes: number;
  encryptedSha256: string;
  dropboxContentHash: string;
  plaintextBytes: number;
  plaintextSha256: string;
  /** Avots -> failu skaits (no dienas kopijas manifesta). */
  sources: Record<string, number>;
  totalFiles: number;
};

/** 32 baiti: base64 (44 zīmes) vai hex (64 zīmes). Citādi `null` - vāju paroli par atslēgu nepieņem. */
export function parseOffsiteKey(raw: string | null | undefined): Buffer | null {
  const s = (raw ?? "").trim();
  if (/^[0-9a-f]{64}$/i.test(s)) return Buffer.from(s, "hex");
  if (/^[A-Za-z0-9+/_-]{43}=?$/.test(s)) {
    const key = Buffer.from(s, "base64");
    return key.length === 32 ? key : null;
  }
  return null;
}

/** Atslēgas pazīšanas zīme (neatklāj atslēgu), lai «nepareiza atslēga» atšķirtos no «bojāts fails». */
export function offsiteKeyId(key: Buffer): string {
  return createHash("sha256").update("provin-offsite-key-id:").update(key).digest("hex").slice(0, 12);
}

/** Dropbox `content_hash` straumei (4 MB bloki), bez visa faila atmiņā. */
export function createDropboxContentHasher() {
  const outer = createHash("sha256");
  let inner = createHash("sha256");
  let filled = 0;
  return {
    update(chunk: Uint8Array): void {
      let off = 0;
      while (off < chunk.length) {
        const n = Math.min(DROPBOX_HASH_BLOCK - filled, chunk.length - off);
        inner.update(chunk.subarray(off, off + n));
        filled += n;
        off += n;
        if (filled === DROPBOX_HASH_BLOCK) {
          outer.update(inner.digest());
          inner = createHash("sha256");
          filled = 0;
        }
      }
    },
    digest(): string {
      if (filled > 0) outer.update(inner.digest());
      return outer.digest("hex");
    },
  };
}

/** `{"manifest":{...},...` - izgriež manifestu no teksta sākuma; `null`, ja tas vēl nav pilns. */
export function extractLeadingManifest(text: string): Record<string, unknown> | null {
  const m = /^\s*\{\s*"manifest"\s*:\s*\{/.exec(text);
  if (!m) return null;
  const start = m[0].length - 1;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(text.slice(start, i + 1)) as Record<string, unknown>;
  }
  return null;
}

/** Dienas kopijas manifesta `reports` -> avots: failu skaits. */
export function manifestSourceCounts(manifest: Record<string, unknown> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  const reports = manifest?.reports;
  if (!Array.isArray(reports)) return out;
  for (const r of reports as { source?: unknown; files?: unknown }[]) {
    if (typeof r?.source === "string" && typeof r.files === "number") out[r.source] = r.files;
  }
  return out;
}

export function sumCounts(counts: Record<string, number>): number {
  return Object.values(counts).reduce((a, b) => a + b, 0);
}

export type OffsiteEncryptResult = {
  header: OffsiteHeader;
  encryptedBytes: number;
  encryptedSha256: string;
  dropboxContentHash: string;
  plaintextBytes: number;
  plaintextSha256: string;
};

/**
 * Straume: dienas kopija -> gzip -> AES-256-GCM -> `sink`. Atmiņā tikai pa gabalam (`sink` tur pretspiedienu).
 * `onManifest` izsauc, tiklīdz manifests nolasīts - PIRMS pirmā `sink` izsaukuma, tāpēc tas var apturēt sliktu kopiju.
 */
export async function encryptOffsiteBackup(opts: {
  source: Readable;
  key: Buffer;
  snapshotDate: string;
  createdAt: string;
  onManifest: (manifest: Record<string, unknown>) => void;
  sink: (chunk: Buffer) => Promise<void>;
}): Promise<OffsiteEncryptResult> {
  const iv = randomBytes(12);
  const header: OffsiteHeader = {
    version: 1,
    alg: "aes-256-gcm",
    compression: "gzip",
    keyId: offsiteKeyId(opts.key),
    iv: iv.toString("base64"),
    snapshotDate: opts.snapshotDate,
    createdAt: opts.createdAt,
  };
  const headerBytes = Buffer.from(JSON.stringify(header), "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(headerBytes.length);
  const prefix = Buffer.concat([OFFSITE_MAGIC, len, headerBytes]);

  const plainHash = createHash("sha256");
  const encHash = createHash("sha256");
  const dbxHash = createDropboxContentHasher();
  let plaintextBytes = 0;
  let encryptedBytes = 0;
  let head: string | null = "";
  const decoder = new TextDecoder("utf-8");

  const emit = async (chunk: Buffer): Promise<void> => {
    encHash.update(chunk);
    dbxHash.update(chunk);
    encryptedBytes += chunk.length;
    await opts.sink(chunk);
  };

  /** Līdz manifests ir pilns, datus tur aizturētus - neko neaugšupielādē no nederīga avota. */
  let held: Buffer[] = [];
  const meter = new Transform({
    transform(raw: Buffer | Uint8Array, _enc, cb) {
      try {
        const chunk = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
        plainHash.update(chunk);
        plaintextBytes += chunk.length;
        if (head === null) return cb(null, chunk);
        held.push(chunk);
        head += decoder.decode(chunk, { stream: true });
        const manifest = extractLeadingManifest(head);
        if (!manifest) {
          if (head.length > MAX_MANIFEST_CHARS) throw new Error("snapshot_manifest_missing");
          return cb();
        }
        opts.onManifest(manifest);
        head = null;
        const ready = Buffer.concat(held);
        held = [];
        cb(null, ready);
      } catch (err) {
        cb(err instanceof Error ? err : new Error(String(err)));
      }
    },
    flush(cb) {
      cb(head === null ? null : new Error("snapshot_manifest_missing"));
    },
  });

  const cipher = createCipheriv("aes-256-gcm", opts.key, iv);
  cipher.setAAD(prefix);
  let first = true;
  await pipeline(opts.source, meter, createGzip(), cipher, async (encrypted: AsyncIterable<Buffer>) => {
    for await (const chunk of encrypted) {
      if (first) {
        first = false;
        await emit(prefix);
      }
      await emit(chunk);
    }
  });
  await emit(cipher.getAuthTag());

  return {
    header,
    encryptedBytes,
    encryptedSha256: encHash.digest("hex"),
    dropboxContentHash: dbxHash.digest(),
    plaintextBytes,
    plaintextSha256: plainHash.digest("hex"),
  };
}

export class OffsiteDecryptError extends Error {
  readonly code: "not_backup_file" | "wrong_key" | "corrupted";
  constructor(code: OffsiteDecryptError["code"]) {
    super(code);
    this.name = "OffsiteDecryptError";
    this.code = code;
  }
}

export type OffsiteDecryptResult = {
  header: OffsiteHeader;
  text: string;
  encryptedBytes: number;
  encryptedSha256: string;
  plaintextBytes: number;
  plaintextSha256: string;
};

/**
 * Atšifrē visu failu. Atšifrēto tekstu atdod TIKAI pēc GCM taga pārbaudes (mainīts fails = kļūda, nevis daļēji dati).
 * Lieto atjaunošanas skripts uz datora, tāpēc rezultāts ir atmiņā, nevis nešifrēts pagaidu fails diskā.
 */
export async function decryptOffsiteBackup(file: Buffer, key: Buffer): Promise<OffsiteDecryptResult> {
  const base = OFFSITE_MAGIC.length + 4;
  if (file.length < base + TAG_BYTES || !file.subarray(0, OFFSITE_MAGIC.length).equals(OFFSITE_MAGIC)) {
    throw new OffsiteDecryptError("not_backup_file");
  }
  const headerLen = file.readUInt32BE(OFFSITE_MAGIC.length);
  if (headerLen > MAX_HEADER_BYTES || file.length < base + headerLen + TAG_BYTES) {
    throw new OffsiteDecryptError("corrupted");
  }
  let header: OffsiteHeader;
  try {
    header = JSON.parse(file.subarray(base, base + headerLen).toString("utf8")) as OffsiteHeader;
  } catch {
    throw new OffsiteDecryptError("corrupted");
  }
  if (header.version !== 1 || header.alg !== "aes-256-gcm") throw new OffsiteDecryptError("corrupted");
  if (header.keyId !== offsiteKeyId(key)) throw new OffsiteDecryptError("wrong_key");

  const chunks: Buffer[] = [];
  const plainHash = createHash("sha256");
  let plaintextBytes = 0;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(header.iv, "base64"), { authTagLength: TAG_BYTES });
    decipher.setAAD(file.subarray(0, base + headerLen));
    decipher.setAuthTag(file.subarray(file.length - TAG_BYTES));
    const body = file.subarray(base + headerLen, file.length - TAG_BYTES);
    await pipeline(
      async function* () {
        for (let i = 0; i < body.length; i += 1024 * 1024) yield body.subarray(i, i + 1024 * 1024);
      },
      decipher,
      createGunzip(),
      async (plain: AsyncIterable<Buffer>) => {
        for await (const c of plain) {
          plainHash.update(c);
          plaintextBytes += c.length;
          chunks.push(c);
        }
      },
    );
  } catch {
    throw new OffsiteDecryptError("corrupted");
  }
  return {
    header,
    text: Buffer.concat(chunks).toString("utf8"),
    encryptedBytes: file.length,
    encryptedSha256: createHash("sha256").update(file).digest("hex"),
    plaintextBytes,
    plaintextSha256: plainHash.digest("hex"),
  };
}

/** Salīdzina atšifrēto saturu ar kontrolsummu failu un faktisko failu skaitu; tukšs saraksts = viss sakrīt. */
export function verifyOffsiteBackup(input: {
  decrypted: Omit<OffsiteDecryptResult, "text">;
  sidecar: OffsiteSidecar | null;
  manifestCounts: Record<string, number>;
  actualCounts: Record<string, number>;
}): string[] {
  const problems: string[] = [];
  const { decrypted: d, sidecar: s } = input;
  if (!s) {
    problems.push("nav kontrolsummu faila (.manifest.json)");
  } else {
    if (s.encryptedBytes !== d.encryptedBytes) problems.push(`šifrētā faila izmērs ${d.encryptedBytes}, gaidīts ${s.encryptedBytes}`);
    if (s.encryptedSha256 !== d.encryptedSha256) problems.push("šifrētā faila SHA-256 nesakrīt");
    if (s.plaintextBytes !== d.plaintextBytes) problems.push(`satura izmērs ${d.plaintextBytes}, gaidīts ${s.plaintextBytes}`);
    if (s.plaintextSha256 !== d.plaintextSha256) problems.push("satura SHA-256 nesakrīt");
  }
  const compare = (label: string, expected: Record<string, number>) => {
    for (const src of new Set([...Object.keys(expected), ...Object.keys(input.actualCounts)])) {
      const want = expected[src] ?? 0;
      const got = input.actualCounts[src] ?? 0;
      if (want !== got) problems.push(`${src}: ${got} faili, ${label} ${want}`);
    }
  };
  compare("manifestā", input.manifestCounts);
  if (s) compare("kontrolsummu failā", s.sources);
  if (sumCounts(input.actualCounts) === 0) problems.push("kopijā nav neviena faila");
  return problems;
}
