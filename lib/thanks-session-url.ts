/** Tīras URL utilītas /paldies lapai - der klienta komponentēm (bez noslēpumu un token parakstīšanas). */

export function stripSessionIdFromSearch(searchParams: URLSearchParams): string {
  const next = new URLSearchParams(searchParams.toString());
  next.delete("session_id");
  const q = next.toString();
  return q ? `?${q}` : "";
}

export function stripSessionIdFromHref(href: string): { next: string; changed: boolean } {
  const u = new URL(href, "https://www.provin.lv");
  if (!u.searchParams.has("session_id")) {
    return { next: `${u.pathname}${u.search}${u.hash}`, changed: false };
  }
  u.searchParams.delete("session_id");
  const q = u.searchParams.toString();
  return { next: `${u.pathname}${q ? `?${q}` : ""}${u.hash}`, changed: true };
}

export function thanksUrlIsSafeForPixels(href: string): boolean {
  try {
    const u = new URL(href, "https://www.provin.lv");
    return !u.searchParams.has("session_id");
  } catch {
    return false;
  }
}

export const THANKS_SESSION_URL_CLEANUP_SNIPPET =
  "(function(){try{var p=location.pathname;if(!/\\/paldies\\/?$/.test(p))return;" +
  'var u=new URL(location.href);if(!u.searchParams.has("session_id"))return;' +
  'u.searchParams.delete("session_id");var q=u.searchParams.toString();' +
  'history.replaceState(history.state,"",u.pathname+(q?"?"+q:"")+u.hash);' +
  "}catch(e){}})();";

export function applyThanksSessionUrlCleanup(locationHref = typeof location !== "undefined" ? location.href : ""): {
  next: string;
  changed: boolean;
} {
  const result = stripSessionIdFromHref(locationHref);
  if (result.changed && typeof history !== "undefined") {
    history.replaceState(history.state, "", result.next);
  }
  return result;
}