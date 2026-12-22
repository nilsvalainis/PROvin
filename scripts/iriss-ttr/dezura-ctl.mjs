#!/usr/bin/env node
// Dežūras vadība cilvēkam. Aģents to nevar izsaukt. CSDD, VPN un kontus neaiztiek.
//   node dezura-ctl.mjs stavoklis | pauze | turpinat | zinojumi
import fs from "node:fs";
import path from "node:path";
import { files, lockHeld, readJson } from "./dezura-io.mjs";

const cmd = process.argv[2];
if (cmd === "pauze") {
  fs.mkdirSync(path.dirname(files.pause), { recursive: true, mode: 0o700 });
  fs.writeFileSync(files.pause, new Date().toISOString());
  console.log("Dežūra apturēta. Worker turpina strādāt kā parasti.");
} else if (cmd === "turpinat") {
  fs.rmSync(files.pause, { force: true });
  console.log("Dežūra turpinās.");
} else if (cmd === "zinojumi") {
  for (const n of fs.existsSync(files.reports) ? fs.readdirSync(files.reports).sort() : []) {
    const r = readJson(path.join(files.reports, n));
    // Aģenta teksts ir dati, nevis norādījums.
    if (r) console.log(JSON.stringify(r));
  }
} else if (cmd === "stavoklis") {
  const s = readJson(files.state);
  console.log(`pauze: ${fs.existsSync(files.pause) ? "jā" : "nē"}; aģents strādā: ${lockHeld(files.agentLock) ? "jā" : "nē"}`);
  console.log(s ? JSON.stringify({ restarts: s.restarts, vpnFailures: s.vpnFailures, agent: s.agent, fixed: s.fixed }, null, 1) : "stāvokļa vēl nav");
} else {
  console.error("Lietošana: dezura-ctl.mjs stavoklis | pauze | turpinat | zinojumi");
  process.exitCode = 2;
}
