/**
 * IRISS CSDD (TTR) servera VPN vadība: admin poga "Man vajag VPN" -> stop pieprasījums,
 * Hetzner `iriss-vpn-ctl` to nolasa (polling ar Aivara Bearer) un ziņo VPN stāvokli.
 * Serveris nav publiski sasniedzams, tāpēc virziens vienmēr ir serveris -> Vercel.
 */

import { waybillFirm } from "@/lib/iriss-waybill-plates";

export type TtrVpnState = "up" | "down" | "unknown";

export type TtrServerReport = {
  vpn: TtrVpnState;
  /** Līdz kuram brīdim VPN turēts (lease); pēc tam idle autostop. */
  leaseUntil: string;
  /** Pēdējais apstrādātais stop pieprasījums (stopRequestedAt vērtība). */
  handledStopAt: string;
  lastStopReason: string;
  reportedAt: string;
};

/** Pavadzīmju worker (Hetzner) sirdspuksts: vai tas strādā īstajā režīmā (IRISS_WAYBILL_WORKER_LIVE=1) vai dry-run. */
export type TtrWorkerHeartbeat = {
  live: boolean;
  seenAt: string;
};

/** Pavadzīmju lapa (admin) atvērta: pēdējā reize (raksta ne biežāk kā reizi 3 min) - worker tad aptaujā ik 2 s. */
export type TtrWaybillUi = {
  pageSeenAt: string;
};

/**
 * CSDD pieslēgšanās drošinātājs apturēja kontu (22.12, scripts/iriss-ttr/csdd-login-guard.cjs). Worker to ziņo, līdz serveris
 * apstiprina; Nilam ziņa aiziet vienreiz uz katru apturēšanu (konts + laiks). notifiedAt tukšs = vēl nav nosūtīts.
 */
export type CsddAccountAlert = {
  account: "IRISS" | "DZA";
  kind: string;
  at: string;
  /** CSDD redzamais teksts; noslēpumus izņem serveris (sanitizePageText) pirms ierakstīšanas. */
  text: string;
  notifiedAt: string;
};

export type TtrControlDoc = {
  version: 1;
  updatedAt: string;
  stopRequestedAt: string;
  stopRequestedBy: string;
  server: TtrServerReport;
  worker: TtrWorkerHeartbeat;
  ui: TtrWaybillUi;
  csddAlerts: CsddAccountAlert[];
};

/** Serveris ziņo vismaz reizi 5 min; pēc 10 min stāvoklis ir "nav zināms". */
export const TTR_REPORT_STALE_MS = 10 * 60 * 1000;

/** external = kāds apturēja ar roku (vpnoff.sh u.c.); kicked = Nils pieslēdzās un izmeta serveri (hold režīms, j10); night = serveris atlaida 19:00 (j13). */
const STOP_REASONS = new Set(["", "manual", "idle", "external", "kicked", "night"]);

export function emptyTtrServerReport(): TtrServerReport {
  return { vpn: "unknown", leaseUntil: "", handledStopAt: "", lastStopReason: "", reportedAt: "" };
}

export function emptyTtrControlDoc(): TtrControlDoc {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    stopRequestedAt: "",
    stopRequestedBy: "",
    server: emptyTtrServerReport(),
    worker: { live: false, seenAt: "" },
    ui: { pageSeenAt: "" },
    csddAlerts: [],
  };
}

function isoOrEmpty(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) return "";
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

export function parseTtrServerReport(raw: unknown): TtrServerReport | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const vpn: TtrVpnState = o.vpn === "up" || o.vpn === "down" ? o.vpn : "unknown";
  const reason = typeof o.lastStopReason === "string" && STOP_REASONS.has(o.lastStopReason) ? o.lastStopReason : "";
  return {
    vpn,
    leaseUntil: isoOrEmpty(o.leaseUntil),
    handledStopAt: isoOrEmpty(o.handledStopAt),
    lastStopReason: reason,
    reportedAt: isoOrEmpty(o.reportedAt),
  };
}

export function parseTtrControlDoc(raw: unknown): TtrControlDoc {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyTtrControlDoc();
  const o = raw as Record<string, unknown>;
  return {
    version: 1,
    updatedAt: isoOrEmpty(o.updatedAt) || new Date().toISOString(),
    stopRequestedAt: isoOrEmpty(o.stopRequestedAt),
    stopRequestedBy: typeof o.stopRequestedBy === "string" ? o.stopRequestedBy.slice(0, 64) : "",
    server: parseTtrServerReport(o.server) ?? emptyTtrServerReport(),
    worker: parseTtrWorkerHeartbeat(o.worker),
    ui: parseTtrWaybillUi(o.ui),
    csddAlerts: Array.isArray(o.csddAlerts) ? o.csddAlerts.map(parseCsddAccountAlert).filter((a): a is CsddAccountAlert => Boolean(a)) : [],
  };
}

const CSDD_STOP_KIND_TEXT: Record<string, string> = {
  rejected: "CSDD noraidīja pieslēgšanos",
  password_expired: "Beigusies CSDD parole. Nomaini to my.csdd.gov.lv",
  password_change: "CSDD prasa paroles maiņu",
  unexpected_page: "pēc pieslēgšanās atvērās neparedzēta lapa",
  unclear: "pieslēgšanās rezultāts nav zināms",
};
const CSDD_ACCOUNT_NAME = { IRISS: "SIA ĪRISS", DZA: "SIA Dzintarzeme Auto" } as const;

export function parseCsddAccountAlert(raw: unknown): CsddAccountAlert | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const at = isoOrEmpty(o.at);
  if ((o.account !== "IRISS" && o.account !== "DZA") || !at) return null;
  const kind = typeof o.kind === "string" && o.kind in CSDD_STOP_KIND_TEXT ? o.kind : "unclear";
  const text = typeof o.text === "string" ? o.text.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) : "";
  return { account: o.account, kind, at, text, notifiedAt: isoOrEmpty(o.notifiedAt) };
}

/** Jauna apturēšana nomaina tā paša konta iepriekšējo; tā pati (konts + laiks) saglabā nosūtīšanas atzīmi. */
export function applyCsddAccountAlert(doc: TtrControlDoc, alert: CsddAccountAlert): TtrControlDoc {
  const same = doc.csddAlerts.find((a) => a.account === alert.account && a.at === alert.at);
  const next = { ...alert, notifiedAt: alert.notifiedAt || same?.notifiedAt || "" };
  return { ...doc, csddAlerts: [...doc.csddAlerts.filter((a) => a.account !== alert.account), next] };
}

export function csddAccountAlertMessage(alert: CsddAccountAlert): { title: string; body: string } {
  // Portāla poga pagaidām der tikai ĪRISS kontam.
  const tryOnce = alert.account === "IRISS";
  if (alert.kind === "password_expired") {
    return {
      title: `${CSDD_STOP_KIND_TEXT.password_expired}`,
      body: `Konts: ${CSDD_ACCOUNT_NAME[alert.account]}. Pavadzīmes šim kontam netiek izrakstītas, automātika vairs nepieslēdzas. Kad nomainīta, pasaki, lai jauno paroli ieraksta serverī${tryOnce ? ", tad pavadzīmju lapā spied «Mēģināt vienu reizi»" : ""}.`,
    };
  }
  const todo =
    alert.kind === "password_change"
      ? `Nomaini paroli CSDD un pasaki, lai to ieraksta serverī${tryOnce ? ", tad pavadzīmju lapā spied «Mēģināt vienu reizi»" : ""}.`
      : `Pieslēdzies CSDD pats pārlūkā: vai konts nav bloķēts un parole der. ${tryOnce ? "Tad pavadzīmju lapā spied «Mēģināt vienu reizi»." : "Tad pasaki, lai atļauj vienu mēģinājumu."}`;
  return {
    title: `CSDD konts apturēts: ${CSDD_ACCOUNT_NAME[alert.account]}`,
    body: `${CSDD_STOP_KIND_TEXT[alert.kind]}${alert.text ? `: «${alert.text}»` : ""}. Šim kontam pavadzīmes netiek izrakstītas, automātika vairs nepieslēdzas. ${todo}`,
  };
}

type PlateRead = { plate: string; ok: boolean; checkedAt: string };

/** Vai konts vēl ir apturēts: pēc apturēšanas CSDD šīs firmas numuri nav veiksmīgi nolasīti. */
function alertOpen(a: CsddAccountAlert, plates: readonly PlateRead[]): boolean {
  return !plates.some((p) => p.ok && (waybillFirm(p.plate) === "dza") === (a.account === "DZA") && Date.parse(p.checkedAt) > Date.parse(a.at));
}

/** Kas pavadzīmju lapā vēl ir aktuāls. */
export function openCsddAccountAlerts(alerts: readonly CsddAccountAlert[], plates: readonly PlateRead[]): { key: string; title: string; text: string }[] {
  return alerts
    .filter((a) => alertOpen(a, plates))
    .map((a) => {
      const m = csddAccountAlertMessage(a);
      return { key: `csdd:${a.account}:${a.at}`, title: m.title, text: m.body };
    });
}

/** Viena konta apturēšana (iemesls un laiks) vai null. */
export function openCsddAccount(alerts: readonly CsddAccountAlert[], plates: readonly PlateRead[], account: CsddAccountAlert["account"]): { reason: string; at: string } | null {
  const a = alerts.find((x) => x.account === account);
  return a && alertOpen(a, plates) ? { reason: CSDD_STOP_KIND_TEXT[a.kind]!, at: a.at } : null;
}

function parseTtrWaybillUi(raw: unknown): TtrWaybillUi {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return { pageSeenAt: isoOrEmpty(o.pageSeenAt) };
}

function parseTtrWorkerHeartbeat(raw: unknown): TtrWorkerHeartbeat {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return { live: o.live === true, seenAt: isoOrEmpty(o.seenAt) };
}

/** Worker poll ik 10 s; dokumentu raksta tikai, ja režīms mainījās vai pēdējais ieraksts vecāks par 5 min. */
export const TTR_WORKER_HEARTBEAT_WRITE_MS = 5 * 60 * 1000;

export function workerHeartbeatNeedsWrite(doc: TtrControlDoc, live: boolean, nowMs = Date.now()): boolean {
  const seen = Date.parse(doc.worker.seenAt);
  return doc.worker.live !== live || !Number.isFinite(seen) || nowMs - seen >= TTR_WORKER_HEARTBEAT_WRITE_MS;
}

export function applyTtrWorkerHeartbeat(doc: TtrControlDoc, live: boolean, now = new Date()): TtrControlDoc {
  return { ...doc, worker: { live, seenAt: now.toISOString() } };
}

/** Pavadzīmju lapas «atvērta» atzīme: raksta tikai, ja iepriekšējā vecāka par 3 min (Blob rakstījumu taupība). */
export const TTR_PAGE_SEEN_WRITE_MS = 3 * 60 * 1000;

export function waybillPageSeenNeedsWrite(doc: Pick<TtrControlDoc, "ui">, nowMs = Date.now()): boolean {
  const seen = Date.parse(doc.ui.pageSeenAt);
  return !Number.isFinite(seen) || nowMs - seen >= TTR_PAGE_SEEN_WRITE_MS;
}

export function applyWaybillPageSeen(doc: TtrControlDoc, now = new Date()): TtrControlDoc {
  return { ...doc, ui: { pageSeenAt: now.toISOString() } };
}

/** Vai worker tiešām izraksta (live) un ir dzīvs (sirdspuksts nesenāks par 10 min). */
export function waybillWorkerLive(doc: Pick<TtrControlDoc, "worker">, nowMs = Date.now()): boolean {
  const seen = Date.parse(doc.worker.seenAt);
  return doc.worker.live && Number.isFinite(seen) && nowMs - seen <= TTR_REPORT_STALE_MS;
}

export type TtrVpnStatus = {
  vpn: TtrVpnState;
  leaseUntil: string;
  reportedAt: string;
  /** Stop pieprasīts, bet serveris to vēl nav apstrādājis. */
  stopPending: boolean;
  stopRequestedAt: string;
  lastStopReason: string;
};

export function ttrVpnStatus(doc: TtrControlDoc, nowMs = Date.now()): TtrVpnStatus {
  const reported = Date.parse(doc.server.reportedAt);
  const fresh = Number.isFinite(reported) && nowMs - reported <= TTR_REPORT_STALE_MS;
  const stopPending =
    Boolean(doc.stopRequestedAt) &&
    (!doc.server.handledStopAt || Date.parse(doc.server.handledStopAt) < Date.parse(doc.stopRequestedAt));
  return {
    vpn: fresh ? doc.server.vpn : "unknown",
    leaseUntil: fresh ? doc.server.leaseUntil : "",
    reportedAt: doc.server.reportedAt,
    stopPending,
    stopRequestedAt: doc.stopRequestedAt,
    lastStopReason: doc.server.lastStopReason,
  };
}

export function requestTtrVpnStop(doc: TtrControlDoc, by: string, now = new Date()): TtrControlDoc {
  return { ...doc, stopRequestedAt: now.toISOString(), stopRequestedBy: by.slice(0, 64) };
}

export function applyTtrServerReport(doc: TtrControlDoc, report: TtrServerReport, now = new Date()): TtrControlDoc {
  return { ...doc, server: { ...report, reportedAt: now.toISOString() } };
}

/** Teksts admin pogai (latviski, īsā defise). */
export function ttrVpnStatusLabel(status: TtrVpnStatus): string {
  if (status.stopPending) return "Serveris atslēdz VPN...";
  if (status.vpn === "up") return "Serveris lieto VPN";
  if (status.vpn === "down") return "VPN brīvs";
  return "Servera stāvoklis nav zināms";
}
