/**
 * Personas datu maskēšana releju žurnāliem (kopija no lib/log-redact.ts loģikas).
 */

const VIN_RE = /\b[A-HJ-NPR-Z0-9]{17}\b/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;

export function maskEmailForLog(email) {
  const e = String(email ?? "").trim();
  const at = e.lastIndexOf("@");
  if (at <= 0) return e ? "***" : "";
  const local = e.slice(0, at);
  const domain = e.slice(at + 1);
  const localMasked = local.length <= 1 ? `${local[0] ?? ""}***` : `${local[0]}***`;
  const dot = domain.lastIndexOf(".");
  if (dot <= 0) return `${localMasked}@***`;
  const host = domain.slice(0, dot);
  const tld = domain.slice(dot);
  const hostMasked = host.length <= 1 ? `${host[0] ?? ""}***` : `${host[0]}***`;
  return `${localMasked}@${hostMasked}${tld}`;
}

export function maskVinForLog(vin) {
  const v = String(vin ?? "").replace(/\s+/g, "").toUpperCase();
  if (v.length < 8) return v ? "***" : "";
  if (v.length === 17) return `${v.slice(0, 3)}***${v.slice(-4)}`;
  return `${v.slice(0, Math.min(3, v.length))}***${v.slice(-Math.min(4, v.length))}`;
}

export function maskPlateForLog(plate) {
  const p = String(plate ?? "").replace(/\s+/g, "").toUpperCase();
  if (!p) return "";
  if (p.length <= 3) return `${p[0] ?? ""}***`;
  return `${p.slice(0, 2)}***${p.slice(-1)}`;
}

export function maskNr1ForLog(nr1) {
  const n = String(nr1 ?? "").replace(/\s+/g, "").toUpperCase();
  if (!n) return "";
  if (n.length === 17 && /^[A-HJ-NPR-Z0-9]{17}$/.test(n)) return maskVinForLog(n);
  return maskPlateForLog(n);
}

export function maskTokenForLog(token) {
  const t = String(token ?? "").trim();
  if (!t) return "";
  return `len:${t.length}`;
}

export function redactLogText(text) {
  let s = String(text ?? "");
  s = s.replace(BEARER_RE, (m) => `Bearer ${maskTokenForLog(m.slice(7))}`);
  s = s.replace(EMAIL_RE, (m) => maskEmailForLog(m));
  s = s.replace(VIN_RE, (m) => maskVinForLog(m));
  return s;
}

export function formatLogLine(parts) {
  return parts
    .map((p) => {
      if (typeof p === "string") return redactLogText(p);
      if (typeof p === "number" || typeof p === "boolean") return String(p);
      if (p && typeof p === "object") {
        try {
          return JSON.stringify(p, (_k, v) => (typeof v === "string" ? redactLogText(v) : v));
        } catch {
          return redactLogText(String(p));
        }
      }
      return redactLogText(String(p));
    })
    .join(" ");
}