#!/usr/bin/env node
// CSDD pieslēgšanās drošinātāja vadība. TIKAI cilvēks ar roku (README: droša atsākšana). CSDD un VPN neaiztiek.
//   node csdd-login-ctl.mjs status
//   node csdd-login-ctl.mjs allow-once IRISS|DZA   - atļauj tieši VIENU pieslēgšanās mēģinājumu šim kontam
//   node csdd-login-ctl.mjs stop IRISS|DZA         - aptur kontu abos servisos
// Paroles netiek lasītas vai drukātas (rāda tikai faila ceļu un maiņas laiku).
import fs from "node:fs";
import guardMod from "./csdd-login-guard.cjs";

const { ACCOUNTS, KIND_TEXT, createLoginGuard, credentialSource, rigaTime } = guardMod;
const [cmd, account] = process.argv.slice(2);
const guard = createLoginGuard({ service: "ar roku", log: (msg, extra) => console.log(JSON.stringify({ msg, ...extra })) });

function printStatus(key) {
  let line;
  try {
    const st = guard.read(key);
    line = { ok: "drīkst pieslēgties", once: "atļauts VIENS mēģinājums", attempting: "mēģinājums sākts un nav pabeigts", stopped: `APTURĒTS - ${KIND_TEXT[st.kind] || "iemesls nav zināms"}` }[st.status];
    const at = rigaTime(st.at || st.attempt?.at);
    if (at) line += ` (${at})`;
    if (st.pageText) line += `; CSDD teksts: ${st.pageText}`;
  } catch (err) {
    line = err instanceof Error ? err.message : "nav nolasāms";
  }
  const src = credentialSource(key);
  const mtime = fs.existsSync(src.file) ? `mainīts ${rigaTime(fs.statSync(src.file).mtime.toISOString())}` : "NAV";
  console.log(`${key}: ${line}\n  piekļuves fails: ${src.file} (${mtime})`);
  for (const f of src.others) console.log(`  lieka kopija (netiek lietota): ${f}`);
}

try {
  if (cmd === "status" && !account) Object.keys(ACCOUNTS).forEach(printStatus);
  else if ((cmd === "allow-once" || cmd === "stop") && Object.hasOwn(ACCOUNTS, account || "")) {
    if (cmd === "stop") guard.stop(account);
    else guard.allowOnce(account);
    printStatus(account);
  } else {
    console.error("Lietošana: csdd-login-ctl.mjs status | allow-once IRISS|DZA | stop IRISS|DZA");
    process.exitCode = 2;
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
