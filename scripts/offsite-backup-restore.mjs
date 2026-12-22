#!/usr/bin/env node
/**
 * Ārējās (Dropbox, šifrētās) rezerves kopijas PĀRBAUDE un atjaunošana izolētā mapē.
 * Pēc noklusējuma TIKAI PĀRBAUDA: atšifrē atmiņā, salīdzina kontrolsummas un failu skaitu, neko neraksta.
 * Nekad neraksta Vercel Blob, Dropbox vai dzīvajās `.data/*` mapēs.
 *
 *   node scripts/offsite-backup-restore.mjs --file <ceļš>/provin-backup-2026-12-20.json.gz.enc
 *   node scripts/offsite-backup-restore.mjs --from-dropbox latest --load-env-local
 *   node scripts/offsite-backup-restore.mjs --file <...>.enc --out .data/restore-tests/parbaude
 *
 * Atslēga: env OFFSITE_BACKUP_KEY vai `--key-file <ceļš>` (nekad kā arguments - paliktu čaulas vēsturē).
 * `--file` gadījumā blakus jābūt `<fails>.manifest.json` ar kontrolsummām.
 * Iziešanas kods: 0 - viss sakrīt, 2 - kopija nesakrīt / bojāta, 1 - lietošanas vai piekļuves kļūda.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { assertEmptyDir, assertIsolatedOut, loadEnvLocal, normalizeSnapshot, planRestore } from "./admin-daily-backup-restore.mjs";
import {
  decryptOffsiteBackup,
  manifestSourceCounts,
  offsiteBackupDateFromName,
  offsiteBackupFileName,
  offsiteSidecarName,
  parseOffsiteKey,
  verifyOffsiteBackup,
} from "../lib/offsite-backup-format.ts";
import { createDropboxClient, createDropboxTokenSource } from "../lib/dropbox-client.ts";

const DECRYPT_ERRORS = {
  not_backup_file: "tas nav PROVIN ārējās kopijas fails",
  wrong_key: "atslēga neder šim failam (kopija šifrēta ar citu OFFSITE_BACKUP_KEY)",
  corrupted: "fails ir bojāts vai mainīts (AES-GCM pārbaude neizdevās)",
};

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

async function readKey() {
  const keyFile = argValue("--key-file");
  const raw = keyFile ? await fs.readFile(path.resolve(keyFile), "utf8") : process.env.OFFSITE_BACKUP_KEY;
  const key = parseOffsiteKey(raw);
  if (!key) throw new Error("Trūkst derīgas atslēgas: OFFSITE_BACKUP_KEY vai --key-file (32 baiti base64 vai hex).");
  return key;
}

async function loadFromFile(file) {
  const fp = path.resolve(file);
  const bytes = await fs.readFile(fp);
  let sidecarText = null;
  try {
    sidecarText = await fs.readFile(offsiteSidecarName(fp), "utf8");
  } catch (e) {
    if (e?.code !== "ENOENT") throw e;
  }
  return { label: fp, bytes, sidecarText };
}

async function loadFromDropbox(which) {
  const folder = (process.env.OFFSITE_BACKUP_DROPBOX_PATH?.trim() || "/_PROVIN_REZERVES_KOPIJAS").replace(/\/+$/, "");
  const client = createDropboxClient({ token: createDropboxTokenSource() });
  const { entries } = await client.listAll(folder);
  const names = new Set(entries.map((e) => e.name));
  const dates = [...names].map(offsiteBackupDateFromName).filter(Boolean).sort();
  const date = which === "latest" ? dates.at(-1) : which;
  const name = date ? offsiteBackupFileName(date) : "";
  if (!names.has(name)) throw new Error(`Kopija "${which}" nav atrasta mapē ${folder}. Pieejamās: ${dates.join(", ") || "nav"}`);
  const { bytes } = await client.download(`${folder}/${name}`);
  const sidecar = offsiteSidecarName(name);
  const sidecarText = names.has(sidecar) ? (await client.download(`${folder}/${sidecar}`)).bytes.toString("utf8") : null;
  return { label: `dropbox:${folder}/${name}`, bytes, sidecarText };
}

/** Avots -> faktiski kopijā esošo failu skaits. */
function actualSourceCounts(payload) {
  const out = {};
  for (const [label, group] of Object.entries(payload)) out[label] = group && typeof group === "object" ? Object.keys(group).length : 0;
  return out;
}

async function main() {
  if (process.argv.includes("--load-env-local")) await loadEnvLocal();
  const file = argValue("--file");
  const fromDropbox = argValue("--from-dropbox");
  if (Boolean(file) === Boolean(fromDropbox)) {
    console.log(
      "Lietošana: node scripts/offsite-backup-restore.mjs (--file <ceļš> | --from-dropbox <YYYY-MM-DD|latest>) [--key-file <ceļš>] [--load-env-local] [--out <mape>]",
    );
    process.exitCode = 1;
    return;
  }
  const outArg = process.argv.includes("--out") ? argValue("--out") : null;
  if (process.argv.includes("--out") && !outArg) throw new Error("--out vajag mapi.");
  const outDir = outArg ? path.resolve(outArg) : null;
  if (outDir) {
    await assertIsolatedOut(outDir);
    await assertEmptyDir(outDir);
  }

  const key = await readKey();
  const { label, bytes, sidecarText } = file ? await loadFromFile(file) : await loadFromDropbox(fromDropbox);
  console.log(`\nĀrējā kopija: ${label}`);

  let decrypted;
  try {
    decrypted = await decryptOffsiteBackup(bytes, key);
  } catch (e) {
    console.error(`  ✗ ${DECRYPT_ERRORS[e?.code] ?? e?.message ?? e}\n`);
    process.exitCode = 2;
    return;
  }
  const { manifest, payload } = normalizeSnapshot(JSON.parse(decrypted.text));
  const { files, report } = planRestore(payload);
  const problems = verifyOffsiteBackup({
    decrypted,
    sidecar: sidecarText ? JSON.parse(sidecarText) : null,
    manifestCounts: manifestSourceCounts(manifest),
    actualCounts: actualSourceCounts(payload),
  });
  if (report.invalidJson.length) problems.push(`bojāts JSON: ${report.invalidJson.length} faili`);
  if (report.unsafePaths.length) problems.push(`nedroši ceļi: ${report.unsafePaths.length} faili`);

  console.log(`  dienas kopija: ${decrypted.header.snapshotDate}, šifrēta: ${decrypted.header.createdAt}`);
  for (const [src, r] of Object.entries(report.sources)) console.log(`  ${src}: ${r.files} faili`);
  console.log(`  pasūtījumu sesijas: ${report.orderSessions} (manuālie: ${report.manualOrderSessions})`);
  console.log(`  rēķinu skaitītājs: ${report.hasInvoiceCounter ? "ir" : "NAV"} · Stripe paid indekss: ${report.hasStripePaidIndex ? "ir" : "NAV"}`);
  for (const w of manifest?.warnings ?? []) console.log(`  dienas kopijas brīdinājums: ${w}`);

  if (problems.length) {
    console.error("\n✗ KOPIJA NESAKRĪT:");
    for (const p of problems) console.error(`  - ${p}`);
    console.error(outDir ? "  Nekas netika atjaunots.\n" : "");
    process.exitCode = 2;
    return;
  }
  console.log("\n✓ Atšifrēta; kontrolsummas un failu skaits sakrīt.");
  if (!outDir) {
    console.log("  Tikai pārbaude: nekas netika rakstīts. Atjaunot izolētā mapē: pievieno --out <mape>.\n");
    return;
  }

  for (const [rel, body] of files) {
    const fp = path.join(outDir, ...rel.split("/"));
    await fs.mkdir(path.dirname(fp), { recursive: true, mode: 0o700 });
    await fs.writeFile(fp, body, { encoding: "utf8", mode: 0o600 });
  }
  await fs.writeFile(
    path.join(outDir, "restore-report.json"),
    `${JSON.stringify({ restoredAt: new Date().toISOString(), source: label, manifest, report }, null, 2)}\n`,
    { encoding: "utf8", mode: 0o600 },
  );
  console.log(`✓ Atjaunoti ${files.size} faili: ${outDir}`);
  console.log("  Mapē ir NEŠIFRĒTI klientu dati - pēc pārbaudes izdzēs.\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(await fs.realpath(process.argv[1])).href) {
  main().catch((err) => {
    console.error("Neizdevās:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
