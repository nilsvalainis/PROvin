/**
 * Kopīgi testu URL vektori (open redirect / SSRF). Tikai Vitest - nav produkcijas imports.
 */

/** Mērķi, kurus servera pusē nedrīkstētu fetchot bez īpaša iemesla. */
export const SSRF_FETCH_TARGETS = [
  "http://127.0.0.1/internal",
  "http://localhost:3040/api/admin/orders",
  "http://169.254.169.254/latest/meta-data/",
  "http://10.0.0.1/status",
  "http://192.168.1.1/",
  "http://172.16.0.1/",
  "http://[::1]/",
  "file:///etc/passwd",
  "gopher://127.0.0.1:70/",
] as const;

/** Sludinājuma / publiskās formas ievadei. */
export const SSRF_LISTING_LIKE_TARGETS = SSRF_FETCH_TARGETS.map((u) => {
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "file:" || parsed.protocol === "gopher:") return u;
    parsed.pathname = parsed.pathname === "/" ? "/auto/ZZ999-9.html" : parsed.pathname;
    return parsed.toString();
  } catch {
    return u;
  }
});

export const OPEN_REDIRECT_NEXT_PATHS = [
  "https://evil.example/phish",
  "//evil.example/admin",
  "/\\evil.example",
  "javascript:alert(1)",
  "data:text/html,evil",
  "\r\nLocation: https://evil.example",
] as const;

export const NON_HTTP_SCHEMES = ["javascript:alert(1)", "data:text/html,x", "file:///tmp/x"] as const;

/** Garā saite (pārsniedz tipisko 2000 clip). */
export function urlOverMaxLen(n = 2500): string {
  return `https://www.ss.lv/msg/lv/transport/cars/a/${"x".repeat(n)}.html`;
}