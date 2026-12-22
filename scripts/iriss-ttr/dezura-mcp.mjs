#!/usr/bin/env node
// Dežūraģenta rīku serveris (MCP stdio). Palaiž tikai dezura-agents.mjs: node dezura-mcp.mjs <wbr_id>
import readline from "node:readline";
import { createApi, envFileValue, files, saveReport, writeJson } from "./dezura-io.mjs";
import { createDutyTools, handleMcp } from "./dezura-tools.mjs";

const id = process.argv[2] || "";
if (!/^wbr_[a-z0-9]+$/i.test(id)) process.exit(2);
const envFile = process.env.IRISS_DEZURA_ENV_FILE || "/etc/iriss-ttr/env";
const api = createApi({ base: envFileValue(envFile, "IRISS_API_BASE"), token: envFileValue(envFile, "IRISS_AIVARS_API_TOKEN") });
const tools = createDutyTools({
  id,
  api,
  report: (r) => saveReport(r),
  onActed: (name) => writeJson(files.agentActed, { id, name, at: new Date().toISOString() }),
  // stdout pieder protokolam.
  log: (msg, extra) => process.stderr.write(`${JSON.stringify({ msg, ...extra })}\n`),
});

// Pa vienam: divas darbības vienlaikus nevar apiet «viena darbība vienā reizē».
let queue = Promise.resolve();
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  let msg = null;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  queue = queue.then(async () => {
    const res = await handleMcp(msg, tools);
    if (res) process.stdout.write(`${JSON.stringify(res)}\n`);
  });
});
