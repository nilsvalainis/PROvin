#!/usr/bin/env node
// Dežūraģents: viena `claude -p` palaišana vienam pieprasījumam. Palaiž uzraugs (iriss-dezura-agents.service), nekad cilvēka teksts.
// Claude nav ne Bash, ne failu, ne tīkla: tikai rīki no dezura-tools.mjs. Laika limits, viena palaišana vienlaikus.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { envFileValue, files, log, readJson, takeLock, writeJson } from "./dezura-io.mjs";
import { TOOL_NAMES } from "./dezura-tools.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const TIMEOUT_MS = Number(process.env.IRISS_DEZURA_AGENT_TIMEOUT_MS) || 4 * 60_000;

export function claudeArgs({ id, why, rules, model, mcpScript, node = process.execPath }) {
  return [
    "-p",
    `Atrisini pieprasījumu. Iemesls, kāpēc tevi pamodināja: ${why === "CSDD kļūda" ? "CSDD kļūda" : "neskaidrs pieprasījums"}. Sāc ar rīku pieprasijums.`,
    "--system-prompt", rules,
    "--restricted",
    "--tools", "",
    "--strict-mcp-config",
    "--mcp-config", JSON.stringify({ mcpServers: { dezura: { command: node, args: [mcpScript, id] } } }),
    "--allowedTools", TOOL_NAMES.map((t) => `mcp__dezura__${t}`).join(","),
    "--permission-mode", "dontAsk",
    "--disable-slash-commands",
    "--no-session-persistence",
    "--model", model,
    "--output-format", "json",
  ];
}

/**
 * Claude procesam tikai tas, bez kā tas nestrādā: ne portāla, ne CSDD, ne maksas API atslēgu. Savs HOME: cilvēka Claude
 * iestatījumi, atmiņa un spraudņi te netiek ielādēti.
 */
export function claudeEnv(env, token) {
  const out = { PATH: env.PATH || "/usr/bin:/bin", HOME: files.agentHome, LANG: "C.UTF-8", DISABLE_AUTOUPDATER: "1" };
  for (const k of ["IRISS_TTR_DIR", "IRISS_DEZURA_ENV_FILE"]) if (env[k]) out[k] = env[k];
  if (token) out.CLAUDE_CODE_OAUTH_TOKEN = token;
  return out;
}

function runClaude(bin, args, env) {
  return new Promise((resolve) => {
    for (const dir of [files.agentCwd, files.agentHome]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const child = spawn(bin, args, { cwd: files.agentCwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
    let out = "";
    let done = false;
    const kill = (sig) => {
      try {
        process.kill(-child.pid, sig);
      } catch {
        // jau beidzies
      }
    };
    const timer = setTimeout(() => {
      kill("SIGTERM");
      setTimeout(() => kill("SIGKILL"), 5_000).unref();
      finish({ ok: false, why: "taimauts" });
    }, TIMEOUT_MS);
    function finish(r) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    }
    child.stdout.on("data", (d) => (out = (out + d).slice(-200_000)));
    // Claude kļūdas tekstu žurnālā neraksta: tajā var būt pieprasījuma saturs.
    child.stderr.resume();
    child.on("error", (err) => finish({ ok: false, why: err.code || "nepalaižas" }));
    child.on("close", (code) => {
      let res = null;
      try {
        res = JSON.parse(out.trim().split("\n").pop() || "null");
      } catch {
        // nav JSON
      }
      finish(code === 0 && res && res.is_error !== true ? { ok: true } : { ok: false, why: `iznākums ${code}` });
    });
  });
}

export async function runAgent(env = process.env) {
  const release = takeLock(files.agentLock);
  if (!release) return log("dezura_agents_jau_strada");
  try {
    const task = readJson(files.agentTask);
    fs.rmSync(files.agentTask, { force: true });
    if (!task || !/^wbr_[a-z0-9]+$/i.test(task.id || "")) return log("dezura_agents_nav_uzdevuma");
    if (env.IRISS_DEZURA_LIVE !== "1" || env.IRISS_DEZURA_AGENT !== "1" || fs.existsSync(files.pause)) return log("dezura_agents_izslegts");
    fs.rmSync(files.agentActed, { force: true });
    const rules = fs.readFileSync(path.join(here, "dezura-noteikumi.md"), "utf8");
    const token = envFileValue(env.IRISS_DEZURA_CLAUDE_TOKEN_FILE || "/etc/iriss-ttr/dezura-claude.env", "CLAUDE_CODE_OAUTH_TOKEN");
    if (!token) {
      writeJson(files.agentResult, { id: task.id, acted: false, down: true, at: new Date().toISOString() });
      return log("dezura_agents_nav_claude_pieslegsanas");
    }
    const args = claudeArgs({ id: task.id, why: task.why, rules, model: env.IRISS_DEZURA_MODEL || "opus", mcpScript: path.join(here, "dezura-mcp.mjs") });
    const res = await runClaude(env.IRISS_DEZURA_CLAUDE_BIN || "claude", args, claudeEnv(env, token));
    const acted = readJson(files.agentActed);
    const did = acted?.id === task.id ? acted.name : "";
    // Darbība ir izdarīta arī tad, ja Claude pēc tās avarēja.
    writeJson(files.agentResult, { id: task.id, acted: Boolean(did), down: !res.ok && !did, at: new Date().toISOString() });
    log("dezura_agents_beidza", { id: task.id, darbiba: did, claude: res.ok ? "ok" : res.why });
  } finally {
    release();
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await runAgent();
