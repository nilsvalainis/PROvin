import { expect } from "vitest";

const LEAK_PATTERNS = [
  /\bat\s+[\w./]+\s+\(/,
  /node_modules[\\/]/,
  /\/agent\/repos\//,
  /vitest/i,
  /\bstack\s*:/i,
  /"stack"\s*:/,
  /\.tsx:\d+/,
  /\.ts:\d+/,
] as const;

/** JSON vai teksts - bez stack trace un iekšējiem ceļiem. */
export function assertResponseBodyNoLeak(body: string): void {
  for (const re of LEAK_PATTERNS) {
    expect(body, `aizdomīgs fragments (${re})`).not.toMatch(re);
  }
}

export async function readResponseBodySafe(res: Response): Promise<string> {
  const ct = (res.headers.get("content-type") ?? "").toLowerCase();
  if (ct.includes("application/pdf")) {
    return "";
  }
  try {
    return await res.text();
  } catch {
    return "";
  }
}

export async function assertHttpResponseNoLeak(res: Response): Promise<void> {
  const body = await readResponseBodySafe(res);
  if (body) assertResponseBodyNoLeak(body);
}

export function jsonRequest(url: string, body?: unknown, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  if (body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return new Request(url, {
    method: init.method ?? (body === undefined ? "GET" : "POST"),
    ...init,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** Pārāk liels JSON POST (parsēšanas kļūda). */
export function oversizedJsonBody(byteLength: number): string {
  return `{"pad":"${"x".repeat(Math.max(0, byteLength - 20))}"}`;
}