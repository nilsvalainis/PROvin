import { NextResponse } from "next/server";

/** Privātas API atbildes: ne CDN, ne kopīgs pārlūka kešs. */
export const PRIVATE_NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  "Cache-Control": "private, no-store",
};

/** NextResponse.json init ar NO_STORE (kešošanas audits atpazīst nosaukumu). */
export const NO_STORE = { headers: { ...PRIVATE_NO_STORE_HEADERS } } as const;

export function mergePrivateNoStoreHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  headers.set("Cache-Control", "private, no-store");
  return headers;
}

export function noStoreJson<T>(body: T, init?: number | (ResponseInit & { status?: number })): NextResponse {
  if (typeof init === "number") {
    return NextResponse.json(body, { status: init, headers: PRIVATE_NO_STORE_HEADERS });
  }
  return NextResponse.json(body, {
    ...init,
    headers: mergePrivateNoStoreHeaders(init?.headers),
  });
}