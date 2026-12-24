/**
 * Admina loga platuma norāde serverim (sīkdatne). Serveris nezina ekrāna platumu, tāpēc pārlūks to pieraksta
 * katrā admina lapā (`ADMIN_VIEWPORT_HINT_SCRIPT`), un nākamā lapa jau serverī tiek uzzīmēta telefona vai datora
 * izkārtojumā - tāpat kā pārlūkā. Sīkdatnē ir tikai skaitlis (px), nekādu personas datu.
 */

export const ADMIN_VIEWPORT_COOKIE = "admin_vw";
/** Pārlūka gaišais/tumšais režīms (`prefers-color-scheme`), ko serveris arī nezina. */
export const ADMIN_COLOR_SCHEME_COOKIE = "admin_cs";

const MIN_PX = 200;
const MAX_PX = 8000;

/** Sīkdatnes vērtība -> platums px vai `null`, ja nav derīga. */
export function parseAdminViewportHint(raw: string | undefined | null): number | null {
  if (!raw || !/^\d{3,4}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= MIN_PX && n <= MAX_PX ? n : null;
}

/** Sīkdatnes vērtība -> "dark" / "light" vai `null`. */
export function parseAdminColorSchemeHint(raw: string | undefined | null): "dark" | "light" | null {
  return raw === "dark" || raw === "light" ? raw : null;
}

/**
 * Vai `(max-width: Npx)` / `(min-width: Npx)` vaicājums der platumam. Citi vaicājumi (piem. ar `pointer`) - `false`,
 * tāpat kā bez norādes, lai serveris nekad neuzmin vairāk, nekā zina.
 */
export function adminViewportMatches(query: string, width: number): boolean {
  const parts = query.split(/\s+and\s+/i).map((p) => p.trim());
  if (parts.length === 0) return false;
  for (const part of parts) {
    const m = /^\((max|min)-width:\s*(\d+(?:\.\d+)?)px\)$/i.exec(part);
    if (!m) return false;
    const px = Number(m[2]);
    if (m[1].toLowerCase() === "max" ? width > px : width < px) return false;
  }
  return true;
}

/**
 * Mazs skripts (pirms React): pieraksta `innerWidth` un krāsu režīmu sīkdatnēs un atjauno pēc loga izmēra maiņas.
 * Tikai `/admin` ceļam; bez ārējiem pieprasījumiem.
 */
export const ADMIN_VIEWPORT_HINT_SCRIPT = `(function(){try{var t=0,a=";path=/admin;max-age=31536000;samesite=lax"+(location.protocol==="https:"?";secure":"");function w(){document.cookie="${ADMIN_VIEWPORT_COOKIE}="+Math.round(window.innerWidth)+a;document.cookie="${ADMIN_COLOR_SCHEME_COOKIE}="+(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")+a}w();window.addEventListener("resize",function(){clearTimeout(t);t=setTimeout(w,250)});matchMedia("(prefers-color-scheme: dark)").addEventListener("change",w)}catch(e){}})();`;
