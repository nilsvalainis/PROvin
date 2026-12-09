/**
 * Tīras funkcijas e-pasta galviņu injekcijas pārbaudei testos (nav produkcijas aizsardzības slānis).
 */

const CRLF = /[\r\n]/;

export function mailFieldContainsCrlf(value: string | null | undefined): boolean {
  return CRLF.test(value ?? "");
}

export function envelopeAddressesFlatten(to: unknown): string[] {
  if (typeof to === "string") return [to];
  if (Array.isArray(to)) {
    return to.flatMap((entry) => envelopeAddressesFlatten(entry));
  }
  if (to && typeof to === "object") {
    const o = to as { address?: string; group?: unknown[] };
    if (typeof o.address === "string") return [o.address];
    if (Array.isArray(o.group)) return o.group.flatMap((g) => envelopeAddressesFlatten(g));
  }
  return [];
}

/** true, ja iesūtītajās opcijās ir brīvi \r vai \n laukos, kas kļūst par SMTP galvenēm. */
export function smtpOptionsShowHeaderInjection(opts: {
  to?: unknown;
  subject?: string;
  replyTo?: string;
  from?: string;
}): boolean {
  if (mailFieldContainsCrlf(opts.subject)) return true;
  if (mailFieldContainsCrlf(opts.replyTo)) return true;
  if (mailFieldContainsCrlf(opts.from)) return true;
  if (typeof opts.to === "string" && mailFieldContainsCrlf(opts.to)) return true;
  return false;
}