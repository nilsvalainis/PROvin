import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanRepoDirs } from "../lib/log-hygiene-scan.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const v = scanRepoDirs(root, ["app", "lib"]);

function note(x) {
  if (x.kind === "raw-error-object") {
    if (x.file.includes("checkout") || x.file.includes("partner") || x.file.includes("provin-select")) {
      return "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack.";
    }
    return "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice).";
  }
  return x.kind;
}

const debt = v.map((x) => ({ ...x, note: note(x) }));

const out = `/** Sinhronizēts ar lib/log-hygiene-scan.ts. Jauns pārkāpums ārpus saraksta = sarkans CI. */
import type { LogHygieneKnownDebt } from "./log-hygiene-scan";
import { violationKey } from "./log-hygiene-scan";

export const LOG_HYGIENE_KNOWN_DEBT: LogHygieneKnownDebt[] = ${JSON.stringify(debt, null, 2)};

export const LOG_HYGIENE_KNOWN_DEBT_KEYS = new Set(
  LOG_HYGIENE_KNOWN_DEBT.map((d) => violationKey(d)),
);
`;

fs.writeFileSync(path.join(root, "lib/log-hygiene-known-debt.ts"), out);
console.log("debt entries", debt.length);