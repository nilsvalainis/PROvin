/**
 * Vienreizējs audita datu ģenerators (ne CI). Izveido docs/atskaites/api-auth-audits-2026-12.md.
 * Palaid: node scripts/generate-api-auth-audit-data.mjs
 */
import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "..");
const API_DIR = path.join(REPO, "app/api");
const OUT = path.join(REPO, "docs/atskaites/api-auth-audits-2026-12.md");

const HANDLER_AUTH_RE =
  /getAdminSession\(|getAdminOrStaffActor\(|requireLogisticsApi\(|requireIrissLogisticsApi\(|requireIrissSectionApi\(|requireAdminOnlyApi\(|requireB2bDemoPlatformAdmin\(|requireAdminPage\(|requireAutoparksV2Api\(|requireB2bDemoActor\(|requireHistoryAccess\(|cronSecretGate\(|bearerMatchesAnySecret\(|authorize[A-Z][a-zA-Z]*Cron|[A-Za-z]+RouteGate\(|function isAuthorized\(|verifyIrissAivarsApiToken\(|verifyIrissLogisticsUploadToken\(|verifyPavadzimesSyncSecret\(|verifyCsddRegistrsToken\(|verifyB2bDemoAdminSecret\(|getB2bPartnerSession\(|requireB2bPartnerSession\(|authorizeOperatorOrder|resolveActiveB2bPartner\(/;

/** Datu lasīšana pirms auth (bez getAdminSession utt.). */
const IO_RE =
  /\b(await\s+req\.(json|text|formData|arrayBuffer)|readFileSync?\(|writeFileSync?\(|\bfetch\s*\()/;

function listRoutes(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return listRoutes(full);
    return e.name === "route.ts" ? [full] : [];
  });
}

function listMethods(src) {
  return [...src.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
}

function splitHandlers(src) {
  const methods = [];
  const re = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*\([^)]*\)\s*\{/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const name = m[1];
    let depth = 1;
    let i = re.lastIndex;
    while (i < src.length && depth > 0) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}") depth--;
      i++;
    }
    const body = src.slice(re.lastIndex, i - 1);
    methods.push({ name, body });
    re.lastIndex = i;
  }
  return methods;
}

function authInBody(body) {
  return HANDLER_AUTH_RE.test(body);
}

function authBeforeIo(body) {
  const authIdx = body.search(HANDLER_AUTH_RE);
  if (authIdx === -1) return null;
  const ioIdx = body.search(IO_RE);
  if (ioIdx === -1) return true;
  return authIdx < ioIdx;
}

function detectAuthType(src, rel) {
  const types = new Set();
  if (/getAdminSession\(/.test(src)) types.add("admin sesija");
  if (/getAdminOrStaffActor\(/.test(src)) types.add("admin vai staff");
  if (/requireAdminOnlyApi\(/.test(src)) types.add("tikai admin");
  if (/requireIrissSectionApi\(/.test(src)) types.add("staff sadaļa");
  if (/requireLogisticsApi\(|requireIrissLogisticsApi\(/.test(src)) types.add("loģistika");
  if (/requireAutoparksV2Api\(/.test(src)) types.add("autoparks v2");
  if (/requireB2bDemoActor\(/.test(src)) types.add("b2b demo sesija");
  if (/requireB2bDemoPlatformAdmin\(/.test(src)) types.add("b2b demo platform admin");
  if (/verifyB2bDemoAdminSecret\(/.test(src)) types.add("b2b demo admin secret");
  if (/cronSecretGate\(/.test(src)) types.add("cron bearer");
  if (/verifyIrissAivarsApiToken\(/.test(src)) types.add("aivars bearer");
  if (/verifyIrissLogisticsUploadToken\(/.test(src)) types.add("logistics upload bearer");
  if (/verifyPavadzimesSyncSecret\(/.test(src)) types.add("pavadzimes sync secret");
  if (/verifyCsddRegistrsToken\(/.test(src)) types.add("csdd registrs bearer");
  if (/getB2bPartnerSession\(|requireB2bPartnerSession\(/.test(src)) types.add("partnera sesija");
  if (/authorizeOperatorOrder/.test(src)) types.add("operatora pasūtījums");
  if (/stripe.*constructEvent|verifyStripe/i.test(src)) types.add("stripe webhook");

  if (rel.includes("app/api/admin/")) {
    if (types.size === 0) types.add("middleware (decideAdminApiGate)");
    else types.add("+ middleware");
  }
  if (types.size === 0) return "nav skaidrs / iespējams publisks";
  return [...types].join(", ");
}

function bucket(rel) {
  if (rel.includes("/admin/")) return "admin";
  if (rel.includes("/iriss/")) return "iriss";
  if (rel.includes("/b2b")) return "b2b";
  if (rel.includes("/partner/")) return "partner";
  if (rel.includes("/cron/")) return "cron";
  return "cits";
}

function classify(file) {
  const src = fs.readFileSync(file, "utf8");
  const rel = path.relative(REPO, file).replace(/\\/g, "/");
  const handlers = splitHandlers(src);
  const hasFileAuth = HANDLER_AUTH_RE.test(src);
  const perMethod = handlers.map((h) => ({
    method: h.name,
    auth: authInBody(h.body),
    authBeforeIo: authBeforeIo(h.body),
  }));
  const methods = listMethods(src);
  const unguarded = perMethod.filter((x) => !x.auth);
  const lateAuth = perMethod.filter((x) => x.auth && x.authBeforeIo === false);
  let flags = [];
  const b = bucket(rel);
  const isPublicAdmin =
    /app\/api\/admin\/(login|logout|staff\/accept-invite)/.test(rel) || /google\/callback/.test(rel);
  if (b === "admin" && !hasFileAuth && !isPublicAdmin) flags.push("nav handler auth helper");
  const usesHandleAuth = /async function handle[\s\S]{0,500}getAdminSession/.test(src);
  if (b === "admin" && unguarded.length && !isPublicAdmin && !usesHandleAuth) {
    flags.push(`metodes bez handler auth: ${unguarded.map((u) => u.method).join(",")}`);
  }
  if (usesHandleAuth && /await\s+req\.json/.test(src) && /POST/.test(methods.join(","))) {
    flags.push("POST: JSON pirms auth helper handle()");
  }
  if (lateAuth.length) flags.push(`auth pēc body/lasīšanas: ${lateAuth.map((u) => u.method).join(",")}`);
  if (/export\s+\{.*\}\s+from/.test(src)) {
    flags.push("re-export (skatīt avota route)");
  } else if (
    b !== "admin" &&
    !hasFileAuth &&
    !/login|logout|bootstrap|webhook|callback|csp-report|ctr\/ingest|blog-|sample-report|izvele|iriss-offer|iriss-piedavajums|respond|session\/route|password\/(forgot|reset)|partner\/(register|verify|lead)|checkout|atskaite|ad-visit|business-link|operator-order|listing-peek|invoice\/download|ecsdd|carfax|relay-callback|vin-dekoders|provin-select/.test(
      rel,
    )
  ) {
    flags.push("nav auth pattern");
  }
  const apiPath = `/${rel.replace(/^app\//, "").replace(/\/route\.ts$/, "")}`;
  const irissStaffPrefix =
    /^\/api\/admin\/(vin-scan|vin-sources|outvin|csdd-tech-data|iriss-pasutijumi|iriss-piedavajumi|iriss-listings|iriss-scan|iriss-marketplace|iriss-pavadzimes|iriss\/logistika|iriss-logistics|iriss-autoparks-v2|iriss\/waybill-requests|iriss-offer-seed)/.test(
      apiPath,
    );
  if (irissStaffPrefix && /getAdminSession\(/.test(src) && !/requireIrissSectionApi|requireLogisticsApi|requireAutoparksV2Api|getAdminOrStaffActor/.test(src)) {
    flags.push("IRISS prefiks: getAdminSession (staff bloķēts handlerī)");
  }
  if (/app\/api\/admin\/staff\/users/.test(rel) && !/requireAdminOnlyApi/.test(src)) {
    flags.push("staff API: tikai getAdminSession (vajadzētu requireAdminOnlyApi)");
  }
  return {
    rel,
    bucket: b,
    authType: detectAuthType(src, rel),
    methods: methods.join("/") || "-",
    handlerAuth: hasFileAuth ? "jā" : "nē",
    middleware: rel.includes("admin/") ? "jā (admin)" : rel.includes("partner/") ? "CSRF mutating" : "nē",
    flags: flags.length ? flags.join("; ") : "OK",
  };
}

const rows = listRoutes(API_DIR).map(classify);
rows.sort((a, b) => a.rel.localeCompare(b.rel));

const suspicious = rows.filter((r) => r.flags !== "OK");
const p1 = suspicious.filter((r) => /IRISS prefiks|staff API/.test(r.flags));
const checkoutPublic =
  "checkout, atskaite ar tokenu, ad-visit, business-link - paredzēti publiski vai ar Stripe sesiju;";
const summary = {
  total: rows.length,
  admin: rows.filter((r) => r.bucket === "admin").length,
  iriss: rows.filter((r) => r.bucket === "iriss").length,
  b2b: rows.filter((r) => r.bucket === "b2b").length,
  partner: rows.filter((r) => r.bucket === "partner").length,
  cron: rows.filter((r) => r.bucket === "cron").length,
  adminPublicHandlers: rows.filter(
    (r) => r.bucket === "admin" && r.handlerAuth === "nē" && /login|logout|accept-invite/.test(r.rel),
  ).length,
  suspicious: suspicious.length,
  p1: p1.length,
};

const lines = [
  "# API autentifikācijas audits (2026-12)",
  "",
  "Statiska koda pārbaude un middleware konteksts. Nav penetrācijas testa. Caurumus šajā zarā nelabo.",
  "",
  "## Kopsavilkums",
  "",
  `| Metrika | Skaitlis |`,
  `|---------|----------|`,
  `| Kopā route.ts | ${summary.total} |`,
  `| /api/admin | ${summary.admin} |`,
  `| /api/iriss | ${summary.iriss} |`,
  `| /api/b2b* | ${summary.b2b} |`,
  `| /api/partner | ${summary.partner} |`,
  `| /api/cron | ${summary.cron} |`,
  `| Admin login/logout/invite (bez handler helper) | ${summary.adminPublicHandlers} |`,
  `| Piezīmes != OK | ${suspicious.length} |`,
  `| P1 (IRISS/staff loma) | ${summary.p1} (3 IRISS + 2 staff) |`,
  "",
  "### Arhitektūra",
  "",
  "- `/api/admin/*`: `middleware.ts` izsauc `decideAdminApiGate` (sesija + staff sadaļu matrica `decideAdminApiAccess`). Daudzi handleri papildus izsauc `getAdminSession` vai `require*Api`.",
  "- `/api/partner/*`: partnera sesija handlerī; mutating pieprasījumiem middleware CSRF Origin.",
  "- `/api/iriss/*`: galvenokārt Bearer tokeni (Aivars, CSDD reģistrs), ne admin UI sesija.",
  "- `/api/cron/*`: `cronSecretGate` (Vercel cron Authorization).",
  "",
  "## Prioritātes (nav labots kodā)",
  "",
  "| Prioritāte | Problēma | Piemērs |",
  "|------------|----------|---------|",
  "| P1 | IRISS API prefiks, bet handlerī `getAdminSession` (staff ar sadaļu middleware atļauj, handler atsaka) | `vin-scan/smartid`, `vin-scan/traficom`, `iriss-logistics/cabinet-access` |",
  "| P1 | Staff lietotāju API bez `requireAdminOnlyApi` (pašlaik staff middleware bloķē) | `admin/staff/users` |",
  "| P2 | PRO admin ar `getAdminSession` (efektīvi tikai env admin; staff neiet caur handler) | skat. tabulu |",
  "| P2 | Auth pēc `req.json()` / lasīšanas | reti; skat. tabulu |",
  "| P3 | Publisks logout / demo bootstrap | `partner/session` DELETE, `b2b-demo/logout`, `b2b-demo/bootstrap` |",
  "| Info | Middleware jau segmentē staff (`decideAdminApiAccess`) | `lib/admin-access-matrix.test.ts` |",
  "| Info | Cron ar `authorize*Cron` / `isAuthorized` (ne vienmēr `cronSecretGate`) | skat. `/api/cron` tabulā |",
  "",
  `Publiskie checkout un token ceļi: ${checkoutPublic}`,
  "",
  "## Vitest",
  "",
  "- `lib/api-auth-audit.test.ts` - statiskas pārbaudes (admin, cron, iriss, b2b-demo, partner).",
  "- `lib/admin-api-auth-guard.test.ts` - admin route auth helper.",
  "- `lib/admin-access-matrix.test.ts` - middleware + staff lomu matrica.",
  "",
  "## Pilnā tabula (visi API route.ts)",
  "",
  "| Fails | Grupa | Metodes | Handler auth | Middleware | Auth veids | Piezīmes |",
  "|-------|-------|---------|--------------|------------|------------|----------|",
];

for (const r of rows) {
  const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
  lines.push(
    `| \`${r.rel}\` | ${r.bucket} | ${esc(r.methods)} | ${r.handlerAuth} | ${r.middleware} | ${esc(r.authType)} | ${esc(r.flags)} |`,
  );
}

lines.push("");
lines.push("## Aizdomīgie (īss saraksts)");
lines.push("");
for (const r of suspicious) {
  lines.push(`- \`${r.rel}\`: ${r.flags}`);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, lines.join("\n") + "\n", "utf8");
console.log("Wrote", OUT, "rows", rows.length, "suspicious", suspicious.length);