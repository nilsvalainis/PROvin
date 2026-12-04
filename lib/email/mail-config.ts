import "server-only";

/** Drošs fallback e-pastu un publiskām saitēm, ja env nav konfigurēts. */
export const EMAIL_LINK_FALLBACK_ORIGIN = "https://provin.lv";

/** Vai hosts nedrīkst nonākt klienta/admin e-pasta saitēs. */
export function isDisallowedEmailLinkOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".vercel.app")) return true;
    return false;
  } catch {
    return true;
  }
}

function normalizeOrigin(raw: string | undefined | null): string | null {
  const u = raw?.trim().replace(/\/$/, "");
  if (!u) return null;
  return isDisallowedEmailLinkOrigin(u) ? null : u;
}

/**
 * Publiskā bāzes URL servera iekšējiem izsaukumiem (cron, fetch uz savu API).
 * Preview / localhost atbalstīts izstrādei.
 */
export function getSiteOrigin(): string {
  const fromPublic = normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  if (fromPublic) return fromPublic;
  const vercel = process.env.VERCEL_URL?.trim().replace(/\/$/, "");
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

/**
 * E-pastu un klientam redzamu saišu bāzes URL: nekad localhost vai Vercel preview;
 * ja `NEXT_PUBLIC_SITE_URL` nav vai ir aizliegts hosts, `https://provin.lv`.
 */
export function getEmailLinkOrigin(): string {
  return normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ?? EMAIL_LINK_FALLBACK_ORIGIN;
}

/** From — Google SMTP parasti prasa sakrist ar autentificēto SMTP_USER (vai Workspace alias). */
export function getMailFromAddress(): string {
  const f = process.env.SMTP_FROM?.trim();
  if (f) return f;
  const user = process.env.SMTP_USER?.trim();
  if (user) return `PROVIN.LV <${user}>`;
  return "PROVIN.LV <info@provin.lv>";
}

/** B2B sūtītājs: vārds PROVIN (bez .LV), tā pati SMTP adrese (vai SMTP_FROM_B2B). */
export function getB2bMailFromAddress(): string {
  const dedicated = process.env.SMTP_FROM_B2B?.trim();
  if (dedicated) return dedicated.replace(/^IRISS(\s|<)/, "PROVIN$1");
  const user = process.env.SMTP_USER?.trim();
  if (user) return `PROVIN <${user}>`;
  const from = getMailFromAddress();
  const addr = from.match(/<([^>]+)>/)?.[1] ?? from;
  return `PROVIN <${addr}>`;
}

/** Reply-To klientu atbildēm. */
export function getMailReplyTo(): string {
  const r = process.env.SMTP_REPLY_TO?.trim();
  if (r) return r;
  const c = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  if (c) return c;
  return "info@provin.lv";
}
