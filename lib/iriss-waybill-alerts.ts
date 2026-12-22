/**
 * Pavadzīmju lapas «Jārīkojas»: brīvās īpašumtiesību apliecības, tirdzniecības numurzīmju derīgums CSDD un to OCTA.
 * Apliecības un derīgumu nolasa worker pēc pavadzīmes darba (tajā pašā CSDD pieslēgumā); OCTA datumu ievada cilvēks - CSDD tā nav.
 * Tīra loģika. Dienas ir Europe/Riga kalendāra dienas; datums ir pēdējā derīgā diena.
 */

import type { AdminPushMessage } from "@/lib/admin-push-shared";
import { rigaCalendarDayKey, rigaClockHour } from "@/lib/admin-riga-calendar";
import { displayDealerPlate, formatRigaDateTimeComma, IRISS_DEALER_PLATES, type IrissDealerPlate } from "@/lib/iriss-waybill-plates";

export const CERTIFICATES_LOW = 3;
/** Brīdina, kad palikušas MAZĀK nekā 14 dienas. */
export const EXPIRY_WARN_DAYS = 14;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export type PlatePapers = {
  /** Numurzīmes derīgums CSDD, YYYY-MM-DD; "" - nav zināms. */
  csddUntil: string;
  /** Kad nolasīts CSDD vai ievadīts ar roku; jaunākais uzvar. */
  csddReadAt: string;
  /** Ievadīts ar roku (B192-7 automātika CSDD nelasa). */
  csddManual?: boolean;
  /** OCTA pēdējā derīgā diena, YYYY-MM-DD; "" - nav ievadīts. */
  octaUntil: string;
  octaPolicy: string;
};

export type WaybillPapersDoc = {
  version: 1;
  /** null - nav zināms. lowSince: kad skaits nokrita līdz slieksnim (jauna reize = jauns paziņojums). */
  certificates: { free: number; readAt: string; lowSince: string } | null;
  plates: Partial<Record<IrissDealerPlate, PlatePapers>>;
};

export type CompanyInfoReport = { readAt: string; freeCertificates: number | null; plates: { plate: IrissDealerPlate; validUntil: string }[] };

export const emptyWaybillPapers = (): WaybillPapersDoc => ({ version: 1, certificates: null, plates: {} });

export function isCalendarDay(v: unknown): v is string {
  if (typeof v !== "string" || !DAY_RE.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00.000Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}

const day = (v: unknown) => (isCalendarDay(v) ? v : "");
const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : "");
const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 5000 ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function parseOctaPolicy(v: unknown): string {
  return typeof v === "string" ? v.replace(/[^\p{L}\p{N} ./\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40) : "";
}

export function parseWaybillPapers(raw: unknown): WaybillPapersDoc {
  const o = obj(raw);
  const c = obj(o.certificates);
  const free = count(c.free);
  const readAt = iso(c.readAt);
  const plates = obj(o.plates);
  const out = emptyWaybillPapers();
  if (free !== null && readAt) out.certificates = { free, readAt, lowSince: iso(c.lowSince) };
  for (const plate of IRISS_DEALER_PLATES) {
    if (!(plate in plates)) continue;
    const p = obj(plates[plate]);
    out.plates[plate] = { csddUntil: day(p.csddUntil), csddReadAt: iso(p.csddReadAt), ...(p.csddManual === true ? { csddManual: true } : {}), octaUntil: day(p.octaUntil), octaPolicy: parseOctaPolicy(p.octaPolicy) };
  }
  return out;
}

/** Worker ziņojums. null, ja tajā nav nekā droši nolasīta. */
export function parseCompanyInfoReport(raw: unknown): CompanyInfoReport | null {
  const o = obj(raw);
  const readAt = iso(o.readAt);
  const freeCertificates = count(o.freeCertificates);
  const plates = (Array.isArray(o.plates) ? o.plates : []).slice(0, 20).flatMap((p) => {
    const plate = displayDealerPlate(String(obj(p).plate ?? ""));
    const validUntil = day(obj(p).validUntil);
    return plate && validUntil ? [{ plate: plate as IrissDealerPlate, validUntil }] : [];
  });
  return readAt && (freeCertificates !== null || plates.length) ? { readAt, freeCertificates, plates } : null;
}

const emptyPlate = (): PlatePapers => ({ csddUntil: "", csddReadAt: "", octaUntil: "", octaPolicy: "" });

/** Nenolasītais paliek, kāds bija, ar savu veco nolasīšanas laiku (UI to rāda). OCTA laukus neaiztiek. */
export function applyCompanyInfo(doc: WaybillPapersDoc, r: CompanyInfoReport): WaybillPapersDoc {
  const next: WaybillPapersDoc = { ...doc, plates: { ...doc.plates } };
  const prev = doc.certificates;
  if (r.freeCertificates !== null && !(prev && prev.readAt > r.readAt)) {
    const low = r.freeCertificates <= CERTIFICATES_LOW;
    next.certificates = { free: r.freeCertificates, readAt: r.readAt, lowSince: low ? prev?.lowSince || r.readAt : "" };
  }
  for (const p of r.plates) {
    const old = doc.plates[p.plate] ?? emptyPlate();
    if (old.csddReadAt <= r.readAt) next.plates[p.plate] = { csddUntil: p.validUntil, csddReadAt: r.readAt, octaUntil: old.octaUntil, octaPolicy: old.octaPolicy };
  }
  return next;
}

export function setPlateOcta(doc: WaybillPapersDoc, plate: IrissDealerPlate, octaUntil: string, octaPolicy: string): WaybillPapersDoc {
  return { ...doc, plates: { ...doc.plates, [plate]: { ...(doc.plates[plate] ?? emptyPlate()), octaUntil, octaPolicy } } };
}

/** Ar roku ievadīts derīgums CSDD. Nemainīts datums nolasīšanas laiku un avotu neaiztiek. */
export function setPlateCsddUntil(doc: WaybillPapersDoc, plate: IrissDealerPlate, csddUntil: string, nowMs: number): WaybillPapersDoc {
  const old = doc.plates[plate] ?? emptyPlate();
  if (old.csddUntil === csddUntil) return doc;
  return { ...doc, plates: { ...doc.plates, [plate]: { ...old, csddUntil, csddReadAt: new Date(nowMs).toISOString(), csddManual: true } } };
}

/** Kalendāra dienas līdz datumam: 0 - pēdējā derīgā diena, negatīvs - beidzies, null - nav zināms. */
export function daysLeft(until: string, nowMs: number): number | null {
  if (!isCalendarDay(until)) return null;
  return Math.round((Date.parse(`${until}T00:00:00.000Z`) - Date.parse(`${rigaCalendarDayKey(nowMs)}T00:00:00.000Z`)) / DAY_MS);
}

export type PaperLevel = "ok" | "soon" | "expired" | "unknown";
export function expiryLevel(days: number | null): PaperLevel {
  if (days === null) return "unknown";
  if (days < 0) return "expired";
  return days < EXPIRY_WARN_DAYS ? "soon" : "ok";
}

export type CertificateLevel = "ok" | "low" | "none" | "unknown";
export function certificateLevel(free: number | null): CertificateLevel {
  if (free === null) return "unknown";
  if (free <= 0) return "none";
  return free <= CERTIFICATES_LOW ? "low" : "ok";
}

export const lvDay = (d: string) => (isCalendarDay(d) ? d.split("-").reverse().join(".") : "");

export type WaybillAlert = { key: string; severe: boolean; title: string; text: string };

function expiryAlert(kind: "octa" | "plate", plate: IrissDealerPlate, until: string, nowMs: number): WaybillAlert[] {
  const days = daysLeft(until, nowMs);
  const level = expiryLevel(days);
  if (level !== "soon" && level !== "expired") return [];
  const what = kind === "octa" ? `${plate} OCTA` : `${plate} derīgums CSDD`;
  const left = days === 0 ? "šodien ir pēdējā diena" : days === 1 ? "palikusi 1 diena" : `palikušas ${days} dienas`;
  return [
    level === "expired"
      ? { key: `${kind}:${plate}:${until}:expired`, severe: true, title: `${what} beidzies`, text: `Bija līdz ${lvDay(until)}. Ar šo numuru braukt nedrīkst.` }
      : { key: `${kind}:${plate}:${until}:soon`, severe: false, title: `${what} drīz beidzas`, text: `Līdz ${lvDay(until)}, ${left}.` },
  ];
}

/** Kas jādara tagad; stingrākie vispirms. key - viena paziņojuma atslēga uz slieksni (pagarinot vai papildinot tā mainās). */
export function waybillAlerts(doc: WaybillPapersDoc, nowMs = Date.now()): WaybillAlert[] {
  const c = doc.certificates;
  const level = certificateLevel(c?.free ?? null);
  const out: WaybillAlert[] = [];
  if (c && (level === "low" || level === "none")) {
    const read = `Nolasīts ${formatRigaDateTimeComma(c.readAt)}.`;
    out.push(
      level === "none"
        ? { key: `cert:none:${c.lowSince}`, severe: true, title: "Nav brīvu īpašumtiesību apliecību", text: `Auto pārdot nevar, kamēr nav nopirktas jaunas. ${read}` }
        : { key: `cert:low:${c.lowSince}`, severe: false, title: `Brīvas īpašumtiesību apliecības: ${c.free}`, text: `Jāpērk jaunas. ${read}` },
    );
  }
  for (const plate of IRISS_DEALER_PLATES) {
    const p = doc.plates[plate];
    if (p) out.push(...expiryAlert("octa", plate, p.octaUntil, nowMs), ...expiryAlert("plate", plate, p.csddUntil, nowMs));
  }
  return [...out.filter((a) => a.severe), ...out.filter((a) => !a.severe)];
}

/** Telefona ziņas: katra atslēga vienreiz, tikai 8-21 pēc Rīgas (dienas mainās pusnaktī). */
export function dueWaybillAlertPushes(doc: WaybillPapersDoc, sent: Readonly<Record<string, string>>, nowMs: number): { key: string; message: AdminPushMessage }[] {
  const hour = rigaClockHour(nowMs);
  if (hour < 8 || hour >= 21) return [];
  return waybillAlerts(doc, nowMs)
    .filter((a) => !sent[a.key])
    .map((a) => ({ key: a.key, message: { url: "/admin/iriss/pavadzimes", tag: `waybill-paper-${a.key}`, audience: "iriss", title: a.title, body: a.text } }));
}
