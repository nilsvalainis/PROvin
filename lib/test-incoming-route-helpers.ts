/**
 * Palīgi ienākošo webhook un atzvanu maršrutu Vitest testiem (tikai testu imports).
 */

/** Izdomātas vērtības ar minimālo garumu kā produkcijas env prasības. */
export const FAKE_PDF_INBOX_TOKEN = "pdf-inbox-fake-token-32-characters";
export const FAKE_RELAY_TOKEN = "relay-fake-token-24ch-exact";
export const FAKE_ECSDD_PAID_TOKEN = "ecsdd-paid-fake-token-32-characters";
export const FAKE_CTR_INGEST_TOKEN = "c".repeat(40);
export const FAKE_OPERATOR_ORDER_SECRET = "operator-order-fake-secret";
export const FAKE_DROPBOX_APP_SECRET = "dropbox-fake-app-secret-val";
export const FAKE_AIVARS_TOKEN = "aivars-fake-token-16c";
export const FAKE_ORDER_SESSION = "cs_test_ZZ9999";

export function bearer(token: string): string {
  return `Bearer ${token}`;
}

export function postJson(url: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

export function postText(url: string, text: string, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: text,
  });
}

export function getUrl(path: string, query?: Record<string, string>): Request {
  const u = new URL(path, "https://www.provin.lv");
  if (query) for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
  return new Request(u.toString(), { method: "GET" });
}

/** Minimāls derīgs PDF (bytes). */
export function minimalPdfBase64(): string {
  return Buffer.from("%PDF-1.4 minimal test pdf bytes padding x").toString("base64");
}