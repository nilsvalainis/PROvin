/**
 * Playwright webServer: viltotie pakalpojumi + `next start` ar tīru vidi.
 * Atsevišķi bērna procesi; beidzoties (SIGTERM) tiek apturēti.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { APP_PORT, BLOCKED_LOG, cleanEnv, ROOT } from "./env.mjs";

const dataDir = path.join(ROOT, ".data");
// .data/ ir gitignorēts un tajā rakstīs servera JSON krātuves. Pēc testiem dzēšam TIKAI to, kas radies šajā palaišanā
// (lokālie dati, kas jau bija, netiek aiztikti).
const dataBefore = new Set(fs.existsSync(dataDir) ? fs.readdirSync(dataDir) : []);
if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
  console.error("[e2e] nav .next būves. Vispirms: npm run e2e:build");
  process.exit(1);
}
fs.writeFileSync(BLOCKED_LOG, "");

// Ne /tmp: veselības pārbaude /tmp uzskata par īslaicīgu glabātuvi un rāda brīdinājumu.
const draftDir = path.join(dataDir, "e2e-order-drafts");
fs.rmSync(draftDir, { recursive: true, force: true }); // iepriekšējās palaišanas atliekas
fs.mkdirSync(draftDir, { recursive: true });
const children = [];
function start(cmd, args, env) {
  const c = spawn(cmd, args, { cwd: ROOT, env, stdio: "inherit" });
  children.push(c);
  c.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[e2e] ${cmd} ${args.join(" ")} beidzās (${code})`);
      shutdown(1);
    }
  });
}
let shuttingDown = false;
function shutdown(code = 0) {
  shuttingDown = true;
  for (const c of children) c.kill("SIGTERM");
  // e2e rakstītie lokālie dati netiek atstāti.
  if (fs.existsSync(dataDir)) {
    for (const name of fs.readdirSync(dataDir)) {
      if (!dataBefore.has(name)) fs.rmSync(path.join(dataDir, name), { recursive: true, force: true });
    }
    if (dataBefore.size === 0) fs.rmSync(dataDir, { recursive: true, force: true });
  }
  fs.rmSync(draftDir, { recursive: true, force: true });
  setTimeout(() => process.exit(code), 300);
}
process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

// Viltotajiem pakalpojumiem preload nav vajadzīgs (tie paši ir "ārpuse").
start("node", [path.join(ROOT, "e2e/support/fake-services.mjs")], {
  PATH: process.env.PATH ?? "",
  E2E_FAKE_HTTP_PORT: cleanEnv().E2E_FAKE_HTTP_PORT,
  E2E_FAKE_SMTP_PORT: cleanEnv().SMTP_PORT,
});
start(
  process.execPath,
  [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(APP_PORT)],
  cleanEnv({ ADMIN_ORDER_DRAFT_DIR: draftDir }),
);
