/**
 * Personas datu maskēšana servera žurnāliem (Vercel, releji).
 * Kļūdu kodus, pasūtījuma/session ID un HTTP statusus atstāj redzamus.
 */

const VIN_RE = /\b[A-HJ-NPR-Z0-9]{17}\b/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const LV_PHONE_RE = /(?:\+371\s*)?\d{2,3}[\s-]?\d{2,3}[\s-]?\d{2,3}/g;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const BASIC_AUTH_RE = /Basic\s+[A-Za-z0-9+/=]+/gi;

const SENSITIVE_KEY =
  /^(email|e-?mail|customeremail|customer_email|customerdetailsemail|to|from|phone|customerphone|customer_phone|tel|mobile|name|customername|customer_name|firstname|lastname|fullname|address|street|customer_address|authorization|cookie|set-cookie|password|secret|token|accesstoken|refreshtoken|apikey|api_key|stripe-signature|personalcode|personal_code|rawbody|raw_body|postdata|post_data)$/i;

const VIN_LIKE_KEY = /^(vin|vincode|vin_code|nr1|chassis|chassisnumber|licenseplate|license_plate|plate|regmark|reg_mark|numurzime|numurzīme)$/i;

const PRESERVE_KEY =
  /^(sessionid|orderid|eventid|jobid|peekid|partnerid|sourceid|requestid|reportid|error|status|httpstatus|skipreason|reason|failkind|ok|applied|amountcents|currency|type|event|field|attempt|attempts|retries|code|state|outcome|trigger|product|id)$/i;

/** E-pasts žurnālam: a***@d***.lv */
export function maskEmailForLog(email: string | null | undefined): string {
  const e = (email ?? "").trim();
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

/** VIN: pirmās 3 + pēdējās 4 zīmes. */
export function maskVinForLog(vin: string | null | undefined): string {
  const v = (vin ?? "").replace(/\s+/g, "").toUpperCase();
  if (v.length < 8) return v ? "***" : "";
  if (v.length === 17) return `${v.slice(0, 3)}***${v.slice(-4)}`;
  return `${v.slice(0, Math.min(3, v.length))}***${v.slice(-Math.min(4, v.length))}`;
}

/** Numurzīme vai īss identifikators. */
export function maskPlateForLog(plate: string | null | undefined): string {
  const p = (plate ?? "").replace(/\s+/g, "").toUpperCase();
  if (!p) return "";
  if (p.length <= 3) return `${p[0] ?? ""}***`;
  return `${p.slice(0, 2)}***${p.slice(-1)}`;
}

export function maskNr1ForLog(nr1: string | null | undefined): string {
  const n = (nr1 ?? "").replace(/\s+/g, "").toUpperCase();
  if (!n) return "";
  if (n.length === 17 && /^[A-HJ-NPR-Z0-9]{17}$/.test(n)) return maskVinForLog(n);
  return maskPlateForLog(n);
}

export function maskPhoneForLog(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 4) return digits ? "***" : "";
  return `***${digits.slice(-4)}`;
}

/** Tokens: tikai garums. */
export function maskTokenForLog(token: string | null | undefined): string {
  const t = (token ?? "").trim();
  if (!t) return "";
  return `len:${t.length}`;
}

export function maskPersonalCodeForLog(code: string | null | undefined): string {
  const c = (code ?? "").replace(/\D/g, "");
  if (c.length < 6) return c ? "***" : "";
  return `***${c.slice(-4)}`;
}

/** Tekstā atrastie modeļi (kļūdu ziņojumi, URL). */
export function redactLogText(text: string): string {
  let s = text;
  s = s.replace(BEARER_RE, (m) => `Bearer ${maskTokenForLog(m.slice(7))}`);
  s = s.replace(BASIC_AUTH_RE, () => "Basic [redacted]");
  s = s.replace(EMAIL_RE, (m) => maskEmailForLog(m));
  s = s.replace(VIN_RE, (m) => maskVinForLog(m));
  s = s.replace(LV_PHONE_RE, (m) => maskPhoneForLog(m));
  return s;
}

function maskValueForKey(key: string, value: unknown, depth: number): unknown {
  if (value == null) return value;
  if (PRESERVE_KEY.test(key)) return value;

  if (VIN_LIKE_KEY.test(key)) {
    if (typeof value === "string") {
      if (/vin/i.test(key)) return maskVinForLog(value);
      return maskPlateForLog(value);
    }
  }

  if (SENSITIVE_KEY.test(key)) {
    if (typeof value === "string") {
      if (/email/i.test(key) || key === "to" || key === "from") return maskEmailForLog(value);
      if (/phone|tel|mobile/i.test(key)) return maskPhoneForLog(value);
      if (/token|authorization|cookie|password|secret|api/i.test(key)) return maskTokenForLog(value);
      if (/personal/i.test(key)) return maskPersonalCodeForLog(value);
      if (/rawbody|postdata/i.test(key)) {
        const t = value.slice(0, 500);
        return `[redacted:${value.length}] ${redactLogText(t).slice(0, 200)}`;
      }
      return redactLogText(value).slice(0, 240);
    }
    return "[redacted]";
  }

  return sanitizeForLog(value, depth + 1);
}

const MAX_DEPTH = 8;
const MAX_ARRAY = 40;

/** Objektus/datus pirms `console.*` - saglabā ID un kļūdu laukus. */
export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth > MAX_DEPTH) return "[max-depth]";

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactLogText(value.message).slice(0, 400),
    };
  }

  if (typeof value === "string") return redactLogText(value).slice(0, 2000);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return String(value);

  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY).map((item) => sanitizeForLog(item, depth + 1));
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = maskValueForKey(k, v, depth);
    }
    return out;
  }

  return redactLogText(String(value)).slice(0, 200);
}

/** Drošs otrais arguments `console.error` vietā (nevis vesels `Error` ar config). */
export function logSafeError(err: unknown): unknown {
  return sanitizeForLog(err);
}

/** Žurnāla rindiņai no daļām (relejiem). */
export function formatLogLine(parts: unknown[]): string {
  return parts
    .map((p) => {
      if (typeof p === "string") return redactLogText(p);
      if (typeof p === "number" || typeof p === "boolean") return String(p);
      try {
        return JSON.stringify(sanitizeForLog(p));
      } catch {
        return redactLogText(String(p));
      }
    })
    .join(" ");
}