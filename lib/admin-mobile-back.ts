/**
 * Mobilais «Atpakaļ»: kad drīkst lietot pārlūka vēsturi vs fiksētu saraksta saiti.
 */

/** Vai ir saprātīgi saukt history.back() admin kontekstā (ne jauna cilne bez iepriekšējās admin lapas). */
export function adminMobileCanUseHistoryBack(input: {
  historyLength: number;
  referrer: string;
  origin: string;
  pathname: string;
}): boolean {
  if (input.historyLength <= 1) return false;
  const ref = input.referrer.trim();
  if (!ref) return false;
  try {
    const u = new URL(ref);
    if (u.origin !== input.origin) return false;
    return u.pathname.startsWith("/admin");
  } catch {
    return false;
  }
}