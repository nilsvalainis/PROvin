import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Blob krātuve atmiņā. */
const blobs = new Map<string, string>();
/** `size`, ko `list` ziņo; citādi īstais izmērs (nepilna lasījuma imitācijai). */
let reportedSize: number | null = null;
let blobReads = 0;

vi.mock("@vercel/blob", () => ({
  list: async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs]
      .filter(([k]) => k.startsWith(prefix))
      .map(([pathname, body]) => ({ pathname, size: reportedSize ?? Buffer.byteLength(body) })),
    hasMore: false,
  }),
  get: async (pathname: string) => {
    blobReads += 1;
    const body = blobs.get(pathname);
    if (body === undefined) return null;
    return { statusCode: 200, stream: new Response(body).body, blob: { etag: '"e"' } };
  },
}));

type State = { version: 1; lastSuccess: unknown; lastAttempt: { ok: boolean | null; error: string | null } | null };
let stateDoc: State | null = null;
vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (o: { empty: () => State }) => ({
    read: async () => stateDoc ?? o.empty(),
    update: async (_k: string, mutate: (s: State) => Promise<{ value: unknown; next?: State }>) => {
      const d = await mutate(stateDoc ?? o.empty());
      if (d.next) stateDoc = d.next;
      return d.value;
    },
  }),
}));

import { createDropboxClient } from "@/lib/dropbox-client";
import { dropboxContentHash } from "@/lib/dropbox-content-hash";
import {
  createDropboxContentHasher,
  decryptOffsiteBackup,
  encryptOffsiteBackup,
  extractLeadingManifest,
  offsiteBackupFileName,
  offsiteSidecarName,
  parseOffsiteKey,
  type OffsiteSidecar,
} from "@/lib/offsite-backup-format";
import { loadOffsiteBackupWarningLine, runOffsiteBackup } from "@/lib/offsite-backup";
import {
  emptyOffsiteBackupState,
  isOffsiteBackupEnabled,
  offsiteBackupDue,
  offsiteBackupFolder,
  offsiteBackupWarningLine,
  type OffsiteBackupState,
} from "@/lib/offsite-backup-status";

const NOW = Date.parse("2026-12-20T02:35:00.000Z");
const DAY = 24 * 3600_000;
const KEY = randomBytes(32).toString("base64");
const FOLDER = "/_PROVIN_REZERVES_KOPIJAS";
const SCRIPT = path.join(process.cwd(), "scripts/offsite-backup-restore.mjs");

/** Dropbox atmiņā: failu saraksts, upload sesijas, dzēšana. */
const dropbox = new Map<string, Buffer>();
const deletedPaths: string[] = [];
let corruptUpload = false;
let failAppendOnce = false;
let maxAppend = 0;

function fakeDropboxFetch() {
  const sessions = new Map<string, Buffer>();
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const meta = (p: string) => ({
    ".tag": "file",
    name: path.posix.basename(p),
    path_lower: p.toLowerCase(),
    path_display: p,
    size: dropbox.get(p)!.length,
    content_hash: dropboxContentHash(dropbox.get(p)!),
  });
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const arg = headers["Dropbox-API-Arg"] ? JSON.parse(headers["Dropbox-API-Arg"]) : null;
    const bytes = init?.body instanceof Uint8Array ? Buffer.from(init.body) : Buffer.alloc(0);
    if (url.endsWith("/upload_session/start")) {
      sessions.set("s1", Buffer.alloc(0));
      return json({ session_id: "s1" });
    }
    if (url.endsWith("/upload_session/append_v2")) {
      const cur = sessions.get(arg.cursor.session_id)!;
      if (arg.cursor.offset !== cur.length) {
        return json({ error_summary: "incorrect_offset/..", error: { ".tag": "incorrect_offset", correct_offset: cur.length } }, 409);
      }
      maxAppend = Math.max(maxAppend, bytes.length);
      sessions.set(arg.cursor.session_id, Buffer.concat([cur, bytes]));
      if (failAppendOnce) {
        failAppendOnce = false;
        return new Response("", { status: 500, headers: { "Retry-After": "0.001" } });
      }
      return json(null);
    }
    if (url.endsWith("/upload_session/finish")) {
      const data = Buffer.from(sessions.get(arg.cursor.session_id)!);
      if (corruptUpload) data[data.length - 1]! ^= 1;
      dropbox.set(arg.commit.path, data);
      return json(meta(arg.commit.path));
    }
    if (url.endsWith("/files/upload")) {
      dropbox.set(arg.path, bytes);
      return json(meta(arg.path));
    }
    const body = JSON.parse(String(init?.body ?? "{}"));
    if (url.endsWith("/create_folder_v2")) return json({ metadata: { name: "x", path_display: body.path } });
    if (url.endsWith("/list_folder")) {
      const entries = [...dropbox.keys()].filter((p) => path.posix.dirname(p) === body.path).map(meta);
      return json({ entries, cursor: "c", has_more: false });
    }
    if (url.endsWith("/delete_v2")) {
      deletedPaths.push(body.path);
      dropbox.delete(body.path);
      return json({ metadata: {} });
    }
    throw new Error(`unexpected ${url}`);
  };
}

function snapshotJson(orders: Record<string, unknown> = { "cs_test_a1.json": { vin: "TEST" }, "manual_order_1_a.json": { note: 'pēdiņas " } {' } }) {
  const files = Object.fromEntries(Object.entries(orders).map(([k, v]) => [k, JSON.stringify(v)]));
  return JSON.stringify({
    manifest: { startedAt: "2026-12-20T02:00:00Z", warnings: ['teksts ar } un "'], reports: [{ source: "order-drafts-blob", files: Object.keys(files).length, bytes: 1 }] },
    snapshotPayload: { "order-drafts-blob": files },
  });
}

let tmp = "";
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "offsite-test-"));
  blobs.clear();
  dropbox.clear();
  deletedPaths.length = 0;
  stateDoc = null;
  reportedSize = null;
  blobReads = 0;
  corruptUpload = false;
  failAppendOnce = false;
  maxAppend = 0;
  vi.stubEnv("OFFSITE_BACKUP_ENABLED", "1");
  vi.stubEnv("OFFSITE_BACKUP_KEY", KEY);
  vi.stubEnv("OFFSITE_BACKUP_DROPBOX_PATH", "");
  vi.stubEnv("ADMIN_DRAFT_DAILY_BACKUP_BLOB_PREFIX", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "blob-test");
  vi.stubEnv("DROPBOX_REFRESH_TOKEN", "");
  vi.stubEnv("DROPBOX_ACCESS_TOKEN", "dbx-test");
  vi.stubGlobal("fetch", vi.fn(fakeDropboxFetch()));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  blobs.set("admin-daily-backups/2026-12-20.json", snapshotJson());
  blobs.set("admin-daily-backups/2026-12-13.json", snapshotJson({ "cs_test_vecs.json": {} }));
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const FILE = offsiteBackupFileName("2026-12-20");

describe("runOffsiteBackup", () => {
  it("pēc noklusējuma izslēgts: neko nelasa un neraksta, kopsavilkumā klusē", async () => {
    vi.stubEnv("OFFSITE_BACKUP_ENABLED", "");
    expect(isOffsiteBackupEnabled()).toBe(false);
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "disabled" });
    expect(await loadOffsiteBackupWarningLine(NOW)).toBeNull();
    expect(blobReads).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("šifrē jaunāko dienas kopiju, augšupielādē ar kontrolsummām un pieraksta stāvokli", async () => {
    const res = await runOffsiteBackup({ nowMs: NOW });
    expect(res).toMatchObject({ status: "ok", file: FILE, snapshotDate: "2026-12-20", totalFiles: 2, warnings: [] });
    const enc = dropbox.get(`${FOLDER}/${FILE}`)!;
    expect(enc.includes("cs_test_a1")).toBe(false);
    const dec = await decryptOffsiteBackup(enc, parseOffsiteKey(KEY)!);
    expect(dec.text).toBe(blobs.get("admin-daily-backups/2026-12-20.json"));
    const sidecar = JSON.parse(dropbox.get(`${FOLDER}/${offsiteSidecarName(FILE)}`)!.toString()) as OffsiteSidecar;
    expect(sidecar.encryptedSha256).toBe(createHash("sha256").update(enc).digest("hex"));
    expect(sidecar.plaintextSha256).toBe(dec.plaintextSha256);
    expect(sidecar.sources).toEqual({ "order-drafts-blob": 2 });
    expect(stateDoc?.lastSuccess).toMatchObject({ file: FILE, totalFiles: 2 });
    expect(await loadOffsiteBackupWarningLine(NOW)).toBeNull();
    // Nākamajā naktī - vēl nav nedēļa.
    expect(await runOffsiteBackup({ nowMs: NOW + DAY })).toEqual({ status: "fresh" });
  });

  it.each([
    ["", "missing_key", "nav šifrēšanas atslēgas"],
    ["vaja-parole", "invalid_key", "nav derīga"],
  ])("bez derīgas atslēgas (%j) kopijas nav un ir brīdinājums", async (key, error, text) => {
    vi.stubEnv("OFFSITE_BACKUP_KEY", key);
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error });
    expect(fetch).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
    expect(await loadOffsiteBackupWarningLine(NOW)).toContain(text);
  });

  it("patur 8 jaunākās; svešus failus un citas mapes neaiztiek", async () => {
    const old = Array.from({ length: 9 }, (_, i) => offsiteBackupFileName(`2026-10-${String(i + 1).padStart(2, "0")}`));
    for (const n of old) {
      dropbox.set(`${FOLDER}/${n}`, Buffer.from("x"));
      dropbox.set(`${FOLDER}/${offsiteSidecarName(n)}`, Buffer.from("{}"));
    }
    dropbox.set(`${FOLDER}/Nila piezīmes.txt`, Buffer.from("x"));
    dropbox.set(`/STOCK/${old[0]}`, Buffer.from("x"));
    const res = await runOffsiteBackup({ nowMs: NOW });
    expect(res).toMatchObject({ status: "ok", deleted: [old[1], old[0]] });
    expect([...deletedPaths].sort()).toEqual([old[0]!, old[1]!].flatMap((n) => [`${FOLDER}/${n}`, `${FOLDER}/${offsiteSidecarName(n)}`]).sort());
    expect(dropbox.has(`/STOCK/${old[0]}`)).toBe(true);
    expect(dropbox.has(`${FOLDER}/Nila piezīmes.txt`)).toBe(true);
  });

  it("slikta dienas kopija: neaugšupielādē un neko nedzēš", async () => {
    for (let i = 1; i <= 9; i++) dropbox.set(`${FOLDER}/${offsiteBackupFileName(`2026-10-0${i}`)}`, Buffer.from("x"));
    const before = [...dropbox.keys()];
    blobs.set("admin-daily-backups/2026-12-20.json", JSON.stringify({ manifest: { reports: [{ source: "iriss-blob", files: 5 }] }, snapshotPayload: {} }));
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error: "snapshot_without_orders" });
    blobs.set("admin-daily-backups/2026-12-20.json", '{"citi":"dati"}');
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error: "snapshot_manifest_missing" });
    blobs.set("admin-daily-backups/2026-12-20.json", snapshotJson());
    reportedSize = 999_999;
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error: "snapshot_truncated" });
    reportedSize = null;
    blobs.delete("admin-daily-backups/2026-12-20.json");
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error: "snapshot_stale" });
    blobs.clear();
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error: "no_snapshot" });
    expect([...dropbox.keys()]).toEqual(before);
    expect(await loadOffsiteBackupWarningLine(NOW)).toContain("neizdevās: nav nevienas dienas kopijas");
  });

  it("Dropbox saņēma citu saturu = neizdevās, vecās netiek dzēstas", async () => {
    for (let i = 1; i <= 9; i++) dropbox.set(`${FOLDER}/${offsiteBackupFileName(`2026-10-0${i}`)}`, Buffer.from("x"));
    corruptUpload = true;
    expect(await runOffsiteBackup({ nowMs: NOW })).toEqual({ status: "failed", error: "checksum_mismatch" });
    expect(deletedPaths).toEqual([]);
  });

  it("neizdevušos mēģina nākamajā naktī; paralēlu palaišanu izlaiž", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error_summary: "invalid_access_token/" }), { status: 403 }));
    expect(await runOffsiteBackup({ nowMs: NOW })).toMatchObject({ status: "failed" });
    expect(await loadOffsiteBackupWarningLine(NOW)).toContain("Dropbox neatļauj piekļuvi");
    vi.stubGlobal("fetch", fakeDropboxFetch());
    expect(await runOffsiteBackup({ nowMs: NOW + DAY })).toMatchObject({ status: "ok" });
    stateDoc = { ...emptyOffsiteBackupState(), lastAttempt: { startedAt: new Date(NOW).toISOString(), finishedAt: null, ok: null, error: null } } as State;
    expect(await runOffsiteBackup({ nowMs: NOW + 60_000, force: true })).toEqual({ status: "in_progress" });
  });
});

describe("Dropbox upload sesija", () => {
  const client = () => createDropboxClient({ token: { get: async () => "t", invalidate: () => undefined }, fetchImpl: (u, i) => fetch(u, i) });

  it("sadala vienādos gabalos un iztur atkārtojumu pēc 5xx bez dublēšanas", async () => {
    failAppendOnce = true;
    const data = randomBytes(1000);
    const up = await client().uploadSession(256);
    for (let i = 0; i < data.length; i += 90) await up.write(data.subarray(i, i + 90));
    const entry = await up.finish("/x/a.bin");
    expect(dropbox.get("/x/a.bin")!.equals(data)).toBe(true);
    expect(entry.size).toBe(1000);
    expect(maxAppend).toBe(256);
  });
});

describe("formāts", () => {
  it("atslēga: tikai 32 baiti", () => {
    expect(parseOffsiteKey(randomBytes(32).toString("hex"))).toHaveLength(32);
    expect(parseOffsiteKey(randomBytes(32).toString("base64url"))).toHaveLength(32);
    for (const bad of ["", "parole", randomBytes(16).toString("hex"), randomBytes(31).toString("base64")]) expect(parseOffsiteKey(bad)).toBeNull();
  });

  it("straumes content_hash = visa faila content_hash", () => {
    const data = randomBytes(9 * 1024 * 1024 + 17);
    const h = createDropboxContentHasher();
    for (let i = 0; i < data.length; i += 700_001) h.update(data.subarray(i, i + 700_001));
    expect(h.digest()).toBe(dropboxContentHash(data));
  });

  it("manifestu izgriež arī no nepilna faila sākuma", () => {
    const text = snapshotJson();
    expect(extractLeadingManifest(text.slice(0, 40))).toBeNull();
    expect(extractLeadingManifest(text.slice(0, text.indexOf("snapshotPayload")))).toMatchObject({ warnings: ['teksts ar } un "'] });
  });

  it("strādā, ja avots nāk pa 1 baitam un UTF-8 zīme ir pārdalīta", async () => {
    const key = randomBytes(32);
    const text = snapshotJson({ "cs_test_ā.json": { t: "ģē" } });
    const out: Buffer[] = [];
    await encryptOffsiteBackup({
      source: Readable.from([...Buffer.from(text)].map((b) => Buffer.from([b]))),
      key,
      snapshotDate: "2026-12-20",
      createdAt: "x",
      onManifest: () => undefined,
      sink: async (c) => void out.push(Buffer.from(c)),
    });
    expect((await decryptOffsiteBackup(Buffer.concat(out), key)).text).toBe(text);
  });
});

describe("mape un brīdinājums", () => {
  it("nepieņem Dropbox sakni vai ..", () => {
    const env = (p: string) => ({ OFFSITE_BACKUP_DROPBOX_PATH: p }) as unknown as NodeJS.ProcessEnv;
    expect(offsiteBackupFolder(env(""))).toBe(FOLDER);
    expect(offsiteBackupFolder(env("/A//B/"))).toBe("/A/B");
    for (const bad of ["/", "//", "A/B", "/A/../B"]) expect(offsiteBackupFolder(env(bad))).toBeNull();
  });

  const success = (at: number): OffsiteBackupState => ({
    version: 1,
    lastSuccess: { at: new Date(at).toISOString(), file: FILE, snapshotDate: "2026-12-20", totalFiles: 1, encryptedBytes: 1 },
    lastAttempt: null,
  });
  const line = (state: OffsiteBackupState | null, nowMs: number) =>
    offsiteBackupWarningLine({ enabled: true, configProblem: null, state, nowMs });

  it("klusē līdz 9 dienām, pēc tam brīdina; arī par pārtrauktu, neizdevušos, nekad nebijušu un nenolasāmu", () => {
    expect(line(success(NOW), NOW + 9 * DAY)).toBeNull();
    expect(line(success(NOW), NOW + 9 * DAY + 1)).toContain("vecāka par 9 dienām");
    const killed = { ...success(NOW), lastAttempt: { startedAt: new Date(NOW + 7 * DAY).toISOString(), finishedAt: null, ok: null, error: null } };
    expect(line(killed, NOW + 7 * DAY + 3600_000)).toContain("pārtrūka");
    expect(line(emptyOffsiteBackupState(), NOW)).toContain("vēl nav");
    expect(line(null, NOW)).toContain("neizdevās nolasīt");
    expect(line(killed, NOW + 7 * DAY + 3600_000)).not.toMatch(/[\u2013\u2014]/);
  });

  it("reizi nedēļā", () => {
    expect(offsiteBackupDue(success(NOW), NOW + 6 * DAY)).toBe("fresh");
    expect(offsiteBackupDue(success(NOW), NOW + 7 * DAY)).toBe("due");
  });
});

describe("atjaunošanas skripts", () => {
  async function savedCopy(): Promise<string> {
    await runOffsiteBackup({ nowMs: NOW });
    for (const [p, b] of dropbox) fs.writeFileSync(path.join(tmp, path.posix.basename(p)), b);
    return path.join(tmp, FILE);
  }
  const run = (args: string[], key = KEY) =>
    spawnSync(process.execPath, [SCRIPT, ...args], { cwd: tmp, encoding: "utf8", env: { ...process.env, OFFSITE_BACKUP_KEY: key, NODE_NO_WARNINGS: "1" } });

  it("pēc noklusējuma tikai pārbauda un neko neraksta", async () => {
    const file = await savedCopy();
    const before = fs.readdirSync(tmp);
    const r = run(["--file", file]);
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("kontrolsummas un failu skaits sakrīt");
    expect(fs.readdirSync(tmp)).toEqual(before);
  });

  it("ar --out atjauno izolēti, dzīvajā .data atsakās", async () => {
    const file = await savedCopy();
    const out = path.join(tmp, "atjaunots");
    expect(run(["--file", file, "--out", out]).status).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(out, "admin-order-drafts/cs_test_a1.json"), "utf8"))).toEqual({ vin: "TEST" });
    expect(run(["--file", file, "--out", path.join(tmp, ".data/admin-order-drafts")]).status).toBe(1);
  });

  it("atklāj nepareizu atslēgu, bojātu failu, trūkstošu vai nesakrītošu kontrolsummu failu", async () => {
    const file = await savedCopy();
    const wrong = run(["--file", file], randomBytes(32).toString("hex"));
    expect(wrong.status).toBe(2);
    expect(wrong.stderr).toContain("atslēga neder");

    const sidecarPath = offsiteSidecarName(file);
    const sidecar = JSON.parse(fs.readFileSync(sidecarPath, "utf8")) as OffsiteSidecar;
    fs.writeFileSync(sidecarPath, JSON.stringify({ ...sidecar, sources: { "order-drafts-blob": 3 } }));
    const count = run(["--file", file, "--out", path.join(tmp, "nav")]);
    expect(count.status).toBe(2);
    expect(count.stderr).toContain("order-drafts-blob: 2 faili, kontrolsummu failā 3");
    expect(fs.existsSync(path.join(tmp, "nav"))).toBe(false);

    fs.rmSync(sidecarPath);
    expect(run(["--file", file]).stderr).toContain("nav kontrolsummu faila");

    const bytes = fs.readFileSync(file);
    bytes[bytes.length - 40]! ^= 1;
    fs.writeFileSync(file, bytes);
    const bad = run(["--file", file]);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain("bojāts vai mainīts");
  });

  it("bez argumentiem parāda lietošanu", () => {
    expect(() => execFileSync(process.execPath, [SCRIPT], { cwd: tmp, stdio: "pipe" })).toThrow();
  });
});

describe("dienas kopijas brīdinājums rīta kopsavilkumā", () => {
  const at = Date.parse("2026-12-23T06:00:00Z");
  it("šodienas kopija ir - klusē; vakardienas, neviena vai sarukusi - brīdina", async () => {
    const { dailyBackupWarningLine } = await import("@/lib/offsite-backup");
    const s = (date: string, size = 100) => ({ date, size });
    expect(dailyBackupWarningLine([s("2026-12-23"), s("2026-12-22")], at)).toBeNull();
    expect(dailyBackupWarningLine([s("2026-12-21")], at)).toContain("21.12.2026");
    expect(dailyBackupWarningLine([], at)).toContain("nav nevienas");
    expect(dailyBackupWarningLine([s("2026-12-23", 50), s("2026-12-22", 100)], at)).toContain("mazāka");
    expect(dailyBackupWarningLine([s("2026-12-22")], Date.parse("2026-12-23T01:00:00Z"))).toBeNull();
  });
});
