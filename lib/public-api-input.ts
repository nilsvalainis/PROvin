/**
 * Kopīga publisko API JSON ievades apstrāde: ķermeņa izmēra griesti un objekta pārbaude.
 */

export const PUBLIC_JSON_BODY_DEFAULT_MAX = 32 * 1024;

export type PublicJsonBodyError = "invalid_json" | "invalid_body" | "body_too_large";

export type PublicJsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413; error: PublicJsonBodyError };

/** Nolasa ķermeni ar izmēra griestu un parsē JSON. */
export async function readPublicJsonBody(
  req: Request,
  maxBytes = PUBLIC_JSON_BODY_DEFAULT_MAX,
): Promise<PublicJsonBodyResult> {
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400, error: "invalid_json" };
  }
  if (text.length > maxBytes) {
    return { ok: false, status: 413, error: "body_too_large" };
  }
  if (!text.trim()) {
    return { ok: false, status: 400, error: "invalid_json" };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "invalid_json" };
  }
}

export function publicJsonObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}