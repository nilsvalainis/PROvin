import { describe, expect, it } from "vitest";
import { NO_STORE, noStoreJson, PRIVATE_NO_STORE_HEADERS } from "@/lib/http-private-cache";

describe("http-private-cache", () => {
  it("noStoreJson liek private, no-store", async () => {
    const res = noStoreJson({ ok: true });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    await expect(res.json()).resolves.toEqual({ ok: true });
  });

  it("noStoreJson saglabā papildu galvenes", () => {
    const res = noStoreJson({ error: "x" }, { status: 429, headers: { "Retry-After": "60" } });
    expect(res.status).toBe(429);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("NO_STORE init atbilst PRIVATE_NO_STORE_HEADERS", () => {
    expect(NO_STORE.headers["Cache-Control"]).toBe(PRIVATE_NO_STORE_HEADERS["Cache-Control"]);
  });
});