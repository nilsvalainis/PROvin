import fs from "node:fs";
import path from "node:path";

/** API prefiksi, kuros meklējam mutējošas admin / staff / IRISS / B2B darbības. */
export const ADMIN_STAFF_AUDIT_API_PREFIXES = [
  "app/api/admin",
  "app/api/iriss",
  "app/api/partner",
  "app/api/b2b-demo",
] as const;

export type MutatingHttpMethod = "POST" | "PUT" | "PATCH" | "DELETE";

export type DiscoveredApiHandler = {
  method: MutatingHttpMethod;
  /** Piem. `/api/admin/iriss-pasutijumi/:id` */
  route: string;
  file: string;
  /** Tikai šī metodes handlera avota fragments */
  handlerBody: string;
};

export type StaffAuditCatalogEntry = {
  sensitive: boolean;
  audited: boolean;
  /** Pazīmēta parāds, nevis implementācijas trūkums testu skatījumā */
  debt?: "P1" | "P2";
  mechanism?: "staff_audit" | "change_history" | "both" | "none";
  note?: string;
  /** Sensitīvs maršruts bez audita ar apzinātu pamatojumu (nav parāds). */
  auditExempt?: boolean;
};

export type StaffAuditCatalog = {
  version: number;
  generatedAt: string;
  knownDebtCount: number;
  entries: Record<string, StaffAuditCatalogEntry>;
};

const MUTATING = new Set<string>(["POST", "PUT", "PATCH", "DELETE"]);
const HANDLER_RE = /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g;

const DIRECT_AUDIT_RE = /\b(appendStaffAudit|recordAdminChangeHistory|appendCabinetAudit)\s*\(/;

/** Store/helper izsaukumi, kas iekšēji raksta staff auditu vai izmaiņu vēsturi. */
export const DELEGATED_AUDIT_CALL_RE =
  /\b(inviteStaffUser|acceptStaffInvite|revokeStaffAccess|restoreStaffAccess|setStaffSections|revokeAllStaffSessions|resetStaffPassword|deleteStaffUser|recordStaffLoginFailure|confirmStaffTotp|createWaybillRequest|queueWaybillStop|retryWaybillRequest|replaceBusyWaybillRequest|cancelWaybillRequest|claimWaybillRequest|releaseWaybillRequestToAivars|handAutoFailureToAivars|completeWaybillRequest|writeIrissPasutijums|createIrissPasutijums|uploadIrissPavadzime|patchB2bDemoTenantOrder|writeB2bDemoTenantSettings|addB2bDemoTenantEmployee|recordAdminRouteStaffAudit|recordPartnerRouteStaffAudit|recordActorStaffAudit|recordOrderDraftPhotoDeleteAudit|recordIrissListingsStaffAudit|recordIrissPasutijumiStaffAudit|recordIrissPdCreatedStaffAudit|recordIrissPdMutationStaffAudit|recordDealerDataStaffAudit|recordIrissLogisticsStaffAudit|recordOrderClientMarksStaffAudit|recordOrderWorkspaceStaffAudit|recordIrissRelayStaffAudit|recordCsddTechStaffAudit|tryAppendStaffAudit|handleNotifyReportReady)\s*\(/;

/** Augsta prioritāte: nauda, klientu dati, lomas, sesijas. */
const P1_PATH_RE =
  /\/(refund|dealer-data\/refund|wallet|credits|staff\/|login|accept-invite|change-history|partner\/(me|wallet|credits|orders)|b2b-demo\/(users|settings|orders|bootstrap)|unpaid-orders\/.*\/(remind|hide)|notify|send-message|audits-send|report-ready|publish|client-link|iriss-pasutijumi|iriss-pavadzimes|iriss-piedavajumi|iriss-listing|order-draft|order-upsell|checkout|manual-payment)/i;

const SENSITIVE_PATH_RE =
  /\/(refund|wallet|credits|password|session|staff|login|logout|accept-invite|change-history|waybill|pavadz|csdd|export|csv|archive|hide|delete|totp|invite|upsell|checkout|unpaid-orders|partner\/(me|wallet|credits|orders|register|verify)|b2b-demo\/(users|settings|orders|login|logout|bootstrap|auction)|dealer-data|iriss-pasutijumi|iriss-pavadzimes|iriss-piedavajumi|iriss-listing|iriss-sludinajumi|order|notify|send|remind|publish|manual-payment|izmaksas|bg-jobs)/i;

const NON_SENSITIVE_PREFIXES = [
  "/api/admin/ai/",
  "/api/admin/ai-polish-lv",
  "/api/admin/vin-scan/",
  "/api/admin/vin-memory",
  "/api/admin/sources/",
  "/api/admin/traficom/",
  "/api/admin/asv-photo",
  "/api/admin/ad-spend",
  "/api/admin/adify-history",
  "/api/admin/auction-text-translate",
  "/api/admin/audit-knowledge",
  "/api/admin/audit-result-color",
  "/api/admin/audit-deadline-complete",
  "/api/admin/bg-jobs",
  "/api/admin/carvertical",
  "/api/admin/autodna/",
  "/api/admin/oneauto",
  "/api/admin/thecarapi",
  "/api/admin/vendor-archive-photos",
  "/api/admin/vin-history",
  "/api/admin/vin-sources/",
  "/api/admin/ai/",
];

function walkRouteFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkRouteFiles(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

/** No `app/api/.../route.ts` ceļa uz publisko API maršrutu. */
export function apiFileToRoute(file: string, root: string): string {
  const appDir = path.join(root, "app");
  const rel = path.relative(appDir, file).replace(/\\/g, "/").replace(/\/route\.ts$/, "");
  const segs = rel.split("/").filter(Boolean).map((s) => (/^\[/.test(s) ? ":id" : s));
  return `/${segs.join("/")}`;
}

export function handlerCatalogKey(method: string, route: string): string {
  return `${method} ${route}`;
}

export function discoverMutatingApiHandlers(root = process.cwd()): DiscoveredApiHandler[] {
  const rows: DiscoveredApiHandler[] = [];
  for (const prefix of ADMIN_STAFF_AUDIT_API_PREFIXES) {
    const dir = path.join(root, prefix);
    if (!fs.existsSync(dir)) continue;
    for (const file of walkRouteFiles(dir)) {
      const src = fs.readFileSync(file, "utf8");
      const ms = [...src.matchAll(HANDLER_RE)];
      for (let i = 0; i < ms.length; i += 1) {
        const method = ms[i]![1]!;
        if (!MUTATING.has(method)) continue;
        const handlerBody = src.slice(ms[i]!.index!, i + 1 < ms.length ? ms[i + 1]!.index! : src.length);
        rows.push({
          method: method as MutatingHttpMethod,
          route: apiFileToRoute(file, root),
          file: path.relative(root, file).replace(/\\/g, "/"),
          handlerBody,
        });
      }
    }
  }
  return rows.sort((a, b) => a.route.localeCompare(b.route) || a.method.localeCompare(b.method));
}

export function routeLooksNonSensitive(route: string): boolean {
  return NON_SENSITIVE_PREFIXES.some((p) => route.startsWith(p));
}

/** Maršruti ar manuālu kataloga anotāciju (ģenerators pārraksta tikai norādītos laukus). */
export const STAFF_AUDIT_CATALOG_OVERRIDES: Record<string, Partial<StaffAuditCatalogEntry>> = {
  "POST /api/admin/dealer-data/refund/preview": {
    sensitive: false,
    audited: false,
    mechanism: "none",
    note: "Tikai HTML priekšskats; dati un nauda nemainās.",
  },
  "DELETE /api/admin/iriss-logistics/documents/:id": {
    audited: true,
    mechanism: "none",
    note: "appendCabinetAudit kabineta žurnālā (actorId, carId, documentId).",
  },
  "POST /api/admin/order-draft/presence": {
    sensitive: false,
    audited: false,
    mechanism: "none",
    note: "Tikai klātbūtnes heartbeat bez pasūtījuma satura.",
  },
  "POST /api/admin/order-draft/client-event": {
    sensitive: false,
    audited: false,
    mechanism: "none",
    note: "Tikai drošības signālu žurnāls (sid, iemesls, skaitļi), bez satura.",
  },
  "PATCH /api/admin/order-draft": {
    sensitive: false,
    audited: false,
    mechanism: "none",
    note: "Biežs workspace autosave; staff audits tikai restore_revision, seed un citām būtiskām POST darbībām.",
  },
  "POST /api/partner/orders/bulk-check": {
    sensitive: false,
    audited: false,
    mechanism: "none",
    note: "Tikai VIN/tokenu klasifikācija un dublikātu pārbaude; pasūtījumi netiek izveidoti.",
  },
  "POST /api/partner/session": {
    sensitive: false,
    audited: false,
    mechanism: "none",
    note: "Tikai 405 «use_login»; reālā sesija beidzas ar DELETE (audits tur).",
  },
  "POST /api/partner/password/forgot": {
    sensitive: true,
    audited: false,
    mechanism: "none",
    auditExempt: true,
    note:
      "Apzināts izņēmums: vienmēr vienāda atbilde (nav konta uzskaites); rate limit pēc IP. Staff audits neieraksta e-pastu.",
  },
};

export function classifyRouteSensitivity(handler: DiscoveredApiHandler): boolean {
  const key = handlerCatalogKey(handler.method, handler.route);
  if (STAFF_AUDIT_CATALOG_OVERRIDES[key]?.sensitive === false) return false;
  if (routeLooksNonSensitive(handler.route)) return false;
  if (handler.method === "DELETE") return true;
  if (SENSITIVE_PATH_RE.test(handler.route)) return true;
  return false;
}

export function classifyDebtPriority(handler: DiscoveredApiHandler, sensitive: boolean, audited: boolean): "P1" | "P2" | undefined {
  if (!sensitive || audited) return undefined;
  if (P1_PATH_RE.test(handler.route) || handler.method === "DELETE") return "P1";
  return "P2";
}

export function detectHandlerAuditSignals(handlerBody: string): boolean {
  return DIRECT_AUDIT_RE.test(handlerBody) || DELEGATED_AUDIT_CALL_RE.test(handlerBody);
}

export function inferAuditMechanism(handlerBody: string): StaffAuditCatalogEntry["mechanism"] {
  const delegatedStaff = DELEGATED_AUDIT_CALL_RE.test(handlerBody);
  const routeStaff = /\b(appendStaffAudit|recordAdminRouteStaffAudit|tryAppendStaffAudit)\s*\(/.test(handlerBody);
  const staff = routeStaff || delegatedStaff;
  const change = /\brecordAdminChangeHistory\s*\(/.test(handlerBody);
  const cabinet = /\bappendCabinetAudit\s*\(/.test(handlerBody);
  if (staff && change) return "both";
  if (change) return "change_history";
  if (staff) return "staff_audit";
  if (cabinet) return "none";
  if (detectHandlerAuditSignals(handlerBody)) return "staff_audit";
  return "none";
}

/** Ģenerē sākotnējo katalogu no failu sistēmas (iemanto skriptā / testu sinhronizācijā). */
export function buildStaffAuditCatalogFromDiscovery(root = process.cwd()): StaffAuditCatalog {
  const handlers = discoverMutatingApiHandlers(root);
  const entries: Record<string, StaffAuditCatalogEntry> = {};
  let knownDebtCount = 0;
  for (const h of handlers) {
    const key = handlerCatalogKey(h.method, h.route);
    const signalAudited = detectHandlerAuditSignals(h.handlerBody);
    const sensitiveBase = classifyRouteSensitivity(h);
    const auditedBase = signalAudited;
    const mechanism = auditedBase ? inferAuditMechanism(h.handlerBody) : "none";
    const override = STAFF_AUDIT_CATALOG_OVERRIDES[key];
    const entry: StaffAuditCatalogEntry = {
      sensitive: override?.sensitive ?? sensitiveBase,
      audited: override?.audited ?? auditedBase,
      mechanism: override?.mechanism ?? mechanism,
      ...(override?.note ? { note: override.note } : {}),
      ...(override?.auditExempt ? { auditExempt: true } : {}),
    };
    const debt = entry.auditExempt ? undefined : classifyDebtPriority(h, entry.sensitive, entry.audited);
    if (debt) {
      entry.debt = debt;
      knownDebtCount += 1;
    }
    entries[key] = entry;
  }
  return {
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    knownDebtCount,
    entries,
  };
}