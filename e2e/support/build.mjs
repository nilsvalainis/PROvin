/**
 * `next build` ar tīru e2e vidi (bez īstām atslēgām). Ārējo pieprasījumu bloķēšana šeit NAV
 * ieslēgta: next/font/google būves laikā ielādē fontus. Servera izpildes laikā (stack.mjs) bloķēšana ir.
 */
import { spawnSync } from "node:child_process";
import { cleanEnv, ROOT } from "./env.mjs";

const env = cleanEnv({ NODE_OPTIONS: "--max-old-space-size=6144" });
for (const k of ["HTTPS_PROXY", "https_proxy", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE"]) {
  if (process.env[k]) env[k] = process.env[k]; // tikai tīkla ceļš (nav atslēga)
}
const r = spawnSync("npx", ["next", "build"], { cwd: ROOT, env, stdio: "inherit" });
process.exit(r.status ?? 1);
