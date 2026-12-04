/**
 * Publisko saišu tokenu maskēšana ceļos un URL, lai piekļuves/kļūdu žurnālos
 * nerādītu pilnu noslēpumu (vecās īsās saites joprojām derīgas produkcijā).
 */

const LOCALE = "(?:lv|en|de|ru)";
const PATH_TOKEN_SEGMENT = new RegExp(
  `(\\/(?:s(?:/marsruts)?|b|a|apmaksa|p/d|p|klienta-atskaite/${LOCALE}|izsoles-izvele/${LOCALE}|api/(?:atskaite|izvele)|${LOCALE}/(?:atskaite|izvele))\\/)([A-Za-z0-9_-]{5,})(?=/|$|[?#])`,
  "g",
);

const QUERY_TOKEN = /([?&]token=)([^&#]+)/gi;

export function maskPublicTokenSegment(token: string, visiblePrefix = 4): string {
  const t = token.trim();
  if (!t) return "";
  if (t.length <= visiblePrefix) return t;
  return `${t.slice(0, visiblePrefix)}...`;
}

/** Maskē zināmos publisko tokenu segmentus HTTP ceļā (atstāj prefiksu un pāris zīmes). */
export function maskPublicTokenPath(pathname: string): string {
  const path = pathname.trim() || "/";
  return path.replace(PATH_TOKEN_SEGMENT, (_full, prefix: string, token: string) => `${prefix}${maskPublicTokenSegment(token)}`);
}

/** Absolūts vai relatīvs URL: maskē ceļu un `token` query parametru. */
export function maskPublicTokenUrl(raw: string): string {
  const input = raw.trim();
  if (!input) return input;
  try {
    const u = new URL(input, "https://www.provin.lv");
    u.pathname = maskPublicTokenPath(u.pathname);
    if (u.searchParams.has("token")) {
      const t = u.searchParams.get("token") ?? "";
      u.searchParams.set("token", maskPublicTokenSegment(t));
    }
    if (/^https?:\/\//i.test(input)) {
      return u.toString();
    }
    return `${u.pathname}${u.search}`;
  } catch {
    return maskPublicTokensInText(input);
  }
}

/** Meklē ceļus un `token=` parametrus brīvā tekstā (piem., kļūdu ziņojumos). */
export function maskPublicTokensInText(text: string): string {
  let out = text.replace(PATH_TOKEN_SEGMENT, (_full, prefix: string, token: string) => `${prefix}${maskPublicTokenSegment(token)}`);
  out = out.replace(QUERY_TOKEN, (full, lead: string, value: string) => {
    try {
      const decoded = decodeURIComponent(value.replace(/\+/g, " "));
      return `${lead}${encodeURIComponent(maskPublicTokenSegment(decoded))}`;
    } catch {
      return full;
    }
  });
  return out;
}

/** Droša vērtība `console.*` žurnālam. */
export function formatPublicTokenLogValue(value: unknown): string {
  if (value instanceof Error) {
    return maskPublicTokensInText(value.message);
  }
  return maskPublicTokensInText(String(value));
}