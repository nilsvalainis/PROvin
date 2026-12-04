import { describe, expect, it } from "vitest";
import { publicJsonObject, readPublicJsonBody } from "@/lib/public-api-input";

describe("readPublicJsonBody", () => {
  it("parsē derīgu JSON objektu", async () => {
    const req = new Request("http://localhost/api/x", {
      method: "POST",
      body: JSON.stringify({ a: 1 }),
    });
    const r = await readPublicJsonBody(req, 100);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ a: 1 });
  });

  it("pārāk liels ķermenis → 413", async () => {
    const req = new Request("http://localhost/api/x", {
      method: "POST",
      body: '{"x":"' + "a".repeat(200) + '"}',
    });
    const r = await readPublicJsonBody(req, 50);
    expect(r).toEqual({ ok: false, status: 413, error: "body_too_large" });
  });

  it("ne-JSON → 400", async () => {
    const req = new Request("http://localhost/api/x", { method: "POST", body: "not-json" });
    const r = await readPublicJsonBody(req, 100);
    expect(r).toEqual({ ok: false, status: 400, error: "invalid_json" });
  });
});

describe("publicJsonObject", () => {
  it("atgriež tikai plain object", () => {
    expect(publicJsonObject({ ok: true })).toEqual({ ok: true });
    expect(publicJsonObject(null)).toBeNull();
    expect(publicJsonObject([])).toBeNull();
  });
});