/**
 * Klienta fetch: droša JSON lasīšana un kļūdu kodi (sk. docs/audits/api-response-shape.md).
 */

export type ApiJsonBody = Record<string, unknown>;

/** HTTP 204, tukšs ķermenis, HTML kļūdlapa vai ne-JSON -> null (ne met). */
export async function readJsonSafe(res: Response): Promise<ApiJsonBody | null> {
  if (res.status === 204) return null;
  const raw = await res.text().catch(() => "");
  if (!raw.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as ApiJsonBody;
    }
    return null;
  } catch {
    return null;
  }
}

/** true, ja HTTP nav veiksmīgs vai ķermenī ir ok:false / error. */
export function apiResponseFailed(res: Response, body: ApiJsonBody | null): boolean {
  if (!res.ok) return true;
  if (!body) return false;
  if (body.ok === false) return true;
  const err = body.error;
  return typeof err === "string" && err.length > 0;
}

/** Kļūdas kods vai lūšanas teksts no atbildes (bez HTML). */
export function parseApiError(res: Response, body: ApiJsonBody | null, fallback = "request_failed"): string {
  if (body) {
    if (typeof body.error === "string" && body.error.trim()) return body.error.trim();
    if (typeof body.message === "string" && body.message.trim()) return body.message.trim();
    if (typeof body.detail === "string" && body.detail.trim()) return body.detail.trim();
  }
  if (!res.ok) return fallback;
  return fallback;
}

export async function readFetchJson(res: Response): Promise<{ body: ApiJsonBody | null }> {
  return { body: await readJsonSafe(res) };
}

export function isApiSuccess(res: Response, body: ApiJsonBody | null): boolean {
  return res.ok && !apiResponseFailed(res, body);
}