import { isValidOrderEmail } from "@/lib/order-field-validation";

const CRLF = /[\r\n]/;

export class InvalidMailAddressError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(`invalid_mail_${field}`);
    this.name = "InvalidMailAddressError";
    this.field = field;
  }
}

/** Subject: bez jaunām rindām SMTP galviņās (aizstāj ar atstarpi). */
export function sanitizeMailSubject(raw: string): string {
  return raw
    .replace(/\r\n/g, " ")
    .replace(/\r/g, " ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Komatu/semikola liste (katra vienība atsevišķi; ne RFC quoted-string). */
export function splitMailAddressList(raw: string): string[] {
  return raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function assertSafeDisplayName(name: string, field: string): void {
  if (CRLF.test(name)) throw new InvalidMailAddressError(field);
  if (name.includes('"')) throw new InvalidMailAddressError(field);
}

function parseAngleMailbox(
  raw: string,
  field: string,
): { name: string | null; address: string } | null {
  const t = raw.trim();
  const open = t.indexOf("<");
  if (open === -1) return null;
  const close = t.indexOf(">", open + 1);
  if (close === -1) throw new InvalidMailAddressError(field);
  if (t.indexOf("<", open + 1) !== -1) throw new InvalidMailAddressError(field);
  if (t.slice(close + 1).trim()) throw new InvalidMailAddressError(field);
  const name = t.slice(0, open).trim();
  const address = t.slice(open + 1, close).trim();
  if (name) assertSafeDisplayName(name, field);
  return { name: name || null, address };
}

function assertValidSmtpAddress(address: string, field: string): string {
  const addr = address.trim();
  if (!addr || CRLF.test(addr)) throw new InvalidMailAddressError(field);
  if (!isValidOrderEmail(addr)) throw new InvalidMailAddressError(field);
  return addr;
}

function formatMailboxOutput(name: string | null, address: string): string {
  return name ? `${name} <${address}>` : address;
}

/**
 * Viena adresāta rinda: `epasts@domēns`, `Vārds <epasts@domēns>` (ar lielajiem burtiem / IDN domēnu).
 */
export function normalizeMailAddressValue(raw: string, field: string): string {
  const t = raw.trim();
  if (!t) throw new InvalidMailAddressError(field);
  if (CRLF.test(t)) throw new InvalidMailAddressError(field);
  if ((field === "replyTo" || field === "reply_to") && /[,;]/.test(t)) {
    throw new InvalidMailAddressError(field);
  }

  const parsed = parseAngleMailbox(t, field);
  if (parsed) {
    const address = assertValidSmtpAddress(parsed.address, field);
    return formatMailboxOutput(parsed.name, address);
  }

  return assertValidSmtpAddress(t, field);
}

export function normalizeMailAddressField(
  value: string | string[] | undefined,
  field: string,
): string | string[] | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.map((v) => normalizeMailAddressValue(String(v), field));
  }
  const s = String(value).trim();
  if (!s) throw new InvalidMailAddressError(field);
  if (s.includes(",") || s.includes(";")) {
    return splitMailAddressList(s).map((part) => normalizeMailAddressValue(part, field));
  }
  return normalizeMailAddressValue(s, field);
}

/** From uzticams no env; tikai CRLF aizliegums (ne klienta ievade). */
export function normalizeOptionalMailFrom(raw: string | undefined, fallback: string): string {
  const base = (raw?.trim() || fallback).trim();
  if (CRLF.test(base)) throw new InvalidMailAddressError("from");
  const parsed = parseAngleMailbox(base, "from");
  if (parsed) {
    if (parsed.name) assertSafeDisplayName(parsed.name, "from");
    if (CRLF.test(parsed.address)) throw new InvalidMailAddressError("from");
    return formatMailboxOutput(parsed.name, parsed.address);
  }
  if (CRLF.test(base)) throw new InvalidMailAddressError("from");
  return base;
}