/**
 * Viena vieta «admin sesija beigusies» apstrādei visiem admin izsaukumiem (pārlūkā).
 *
 * `installAdminSessionWatch` ietin `window.fetch` un skatās tikai pašu `/api/admin/*` atbildes: 401 ar
 * «unauthorized» ieslēdz joslu (`AdminSessionExpiredBanner`), nākamā veiksmīgā atbilde to izslēdz. Atbilde
 * izsaucējam nonāk nemainīta, lapa netiek pārlādēta, tāpēc ievadītais paliek laukos.
 */

export const ADMIN_LOGIN_PATH = "/admin/login";

/** Kļūdas teksts pie konkrētās darbības (josla ar saiti ir atsevišķi). */
export const ADMIN_SESSION_EXPIRED_TEXT =
  "Admin sesija beigusies. Pieslēdzies jaunā cilnē un atkārto - ievadītais šeit paliek.";

let expired = false;
const listeners = new Set<() => void>();

export function isAdminSessionExpired(): boolean {
  return expired;
}

export function subscribeAdminSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setAdminSessionExpired(next: boolean): void {
  if (expired === next) return;
  expired = next;
  for (const l of [...listeners]) l();
}

/** Vai URL ir šīs pašas vietnes admin API (ne ārējs API un ne B2B). */
export function isAdminApiUrl(url: string, origin: string): boolean {
  try {
    const u = new URL(url, origin);
    return u.origin === origin && (u.pathname === "/api/admin" || u.pathname.startsWith("/api/admin/"));
  } catch {
    return false;
  }
}

/**
 * Tikai «unauthorized» ir beigusies sesija. 401 ar citu tekstu («Nepareizs 2FA kods», «Nepareizs lietotājvārds
 * vai parole») ir atbilde uz ievadi, un relejs / trešās puses 401 nāk ar savu kodu.
 */
export function isSessionExpiredBody(status: number, body: unknown): boolean {
  if (status !== 401) return false;
  const error = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof error === "string" && error.trim().toLowerCase() === "unauthorized";
}

/**
 * Atbildes ietekme uz stāvokli. `startedExpired` - vai izsaukums SĀKTS, kad sesija jau bija beigusies: agrāk sākts
 * izsaukums (piem. gara skenēšana) var veiksmīgi pabeigties arī pēc sesijas beigām un neko nepierāda.
 */
export function noteAdminApiResponse(status: number, body: unknown, startedExpired: boolean): void {
  if (isSessionExpiredBody(status, body)) setAdminSessionExpired(true);
  else if (startedExpired && status >= 200 && status < 400) setAdminSessionExpired(false);
}

type FetchHost = { fetch: typeof fetch; location: { origin: string } };
const INSTALLED = Symbol.for("provin.adminSessionWatch");

export function installAdminSessionWatch(host: FetchHost): void {
  const original = host.fetch as typeof fetch & { [INSTALLED]?: true };
  if (original[INSTALLED]) return;
  const watched = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const startedExpired = expired;
    const res = await original.call(host, input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (isAdminApiUrl(url, host.location.origin)) {
      if (res.status !== 401) noteAdminApiResponse(res.status, null, startedExpired);
      else {
        // Kopija: izsaucējs savu atbildi lasa kā parasti, un viņu neaizkavē.
        void res
          .clone()
          .json()
          .then((body: unknown) => noteAdminApiResponse(401, body, startedExpired))
          .catch(() => undefined);
      }
    }
    return res;
  }) as typeof fetch & { [INSTALLED]?: true };
  watched[INSTALLED] = true;
  host.fetch = watched;
}
