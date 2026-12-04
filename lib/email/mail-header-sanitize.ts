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

function emailPartForValidation(display: string): string {
  const t = display.trim();
  const angle = t.match(/<([^>]+)>\s*$/);
  return (angle ? angle[1] : t).trim();
}

/** Viena adrese vai «Vārds <epasts@domēns>»; met InvalidMailAddressError. */
export function normalizeMailAddressValue(raw: string, field: string): string {
  const t = raw.trim();
  if (!t) throw new InvalidMailAddressError(field);
  if (CRLF.test(t)) throw new InvalidMailAddressError(field);
  const addr = emailPartForValidation(t);
  if (CRLF.test(addr)) throw new InvalidMailAddressError(field);
  if (!isValidOrderEmail(addr)) throw new InvalidMailAddressError(field);
  return t;
}

export function normalizeMailAddressField(
  value: string | string[] | undefined,
  field: string,
): string | string[] | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value.map((v) => normalizeMailAddressValue(String(v), field));
  return normalizeMailAddressValue(String(value), field);
}

/** From uzticams no env; tikai CRLF aizliegums (ne klienta ievade). */
export function normalizeOptionalMailFrom(raw: string | undefined, fallback: string): string {
  const base = (raw?.trim() || fallback).trim();
  if (CRLF.test(base)) throw new InvalidMailAddressError("from");
  const addr = emailPartForValidation(base);
  if (CRLF.test(addr)) throw new InvalidMailAddressError("from");
  return base;
}