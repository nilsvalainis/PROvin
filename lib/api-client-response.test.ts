import { describe, expect, it } from "vitest";
import { apiResponseFailed, isApiSuccess, parseApiError, readJsonSafe } from "@/lib/api-client-response";

function mockRes(status: number, body: string, contentType?: string): Response {
  const headers = contentType ? { "content-type": contentType } : undefined;
  return new Response(body, { status, headers });
}

describe("readJsonSafe", () => {
  it("204 atgriež null", async () => {
    const res = { status: 204, text: async () => "" } as unknown as Response;
    expect(await readJsonSafe(res)).toBeNull();
  });

  it("HTML kļūdlapa atgriež null", async () => {
    const html = "<!DOCTYPE html><html><body>502 Bad Gateway</body></html>";
    expect(await readJsonSafe(mockRes(502, html, "text/html"))).toBeNull();
  });

  it("pareizs JSON tiek parsēts", async () => {
    const body = await readJsonSafe(mockRes(200, '{"error":"rate_limited"}', "application/json"));
    expect(body).toEqual({ error: "rate_limited" });
  });
});

describe("apiResponseFailed / parseApiError", () => {
  it("HTTP 401 ar error kodu", async () => {
    const res = mockRes(401, '{"error":"unauthorized"}');
    const body = await readJsonSafe(res);
    expect(apiResponseFailed(res, body)).toBe(true);
    expect(parseApiError(res, body)).toBe("unauthorized");
  });

  it("HTTP 200 ar error lauku (load_failed)", async () => {
    const res = mockRes(200, '{"enabled":true,"rows":[],"error":"load_failed"}');
    const body = await readJsonSafe(res);
    expect(apiResponseFailed(res, body)).toBe(true);
    expect(isApiSuccess(res, body)).toBe(false);
  });

  it("HTTP 200 ar ok:false", async () => {
    const res = mockRes(200, '{"ok":false,"error":"expired"}');
    const body = await readJsonSafe(res);
    expect(apiResponseFailed(res, body)).toBe(true);
  });

  it("veiksmīga atbilde bez error", async () => {
    const res = mockRes(200, '{"ok":true,"rows":[]}');
    const body = await readJsonSafe(res);
    expect(isApiSuccess(res, body)).toBe(true);
    expect(parseApiError(res, body, "x")).toBe("x");
  });
});