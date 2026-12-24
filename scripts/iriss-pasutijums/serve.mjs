/**
 * Vietējais serveris ekrānu uzņēmumiem ar tīru vidi (e2e/support/env.mjs: nekādu īstu atslēgu, ārējie pieprasījumi bloķēti).
 *   node scripts/iriss-pasutijums/serve.mjs <datu mape> [dev]
 * Dati glabājas tikai norādītajā mapē.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { APP_PORT, cleanEnv, ROOT } from "../../e2e/support/env.mjs";
import { LISTINGS } from "./seed.mjs";

const dir = path.resolve(process.argv[2]);
const mode = process.argv[3] === "dev" ? "dev" : "start";
fs.mkdirSync(path.join(dir, "sludinajumi"), { recursive: true });
fs.mkdirSync(path.join(dir, "pasutijumi"), { recursive: true });
fs.writeFileSync(path.join(dir, "sludinajumi/latest.json"), JSON.stringify(LISTINGS));
const env = cleanEnv({ ADMIN_IRISS_PASUTIJUMI_DIR: path.join(dir, "pasutijumi"), ADMIN_IRISS_LISTINGS_DIR: path.join(dir, "sludinajumi"), ADMIN_IRISS_LOGISTICS_DIR: path.join(dir, "logistika"), ADMIN_ORDER_DRAFT_DIR: path.join(dir, "melnraksti") });
const child = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), mode, "-H", "127.0.0.1", "-p", String(APP_PORT)], { cwd: ROOT, env, stdio: "inherit" });
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => child.kill("SIGTERM"));
child.on("exit", (code) => process.exit(code ?? 0));
