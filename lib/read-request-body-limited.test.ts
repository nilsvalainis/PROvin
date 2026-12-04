import { describe, expect, it } from "vitest";
import {
  readJsonBodyLimited,
  readRawBodyLimited,
  REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES,
} from "@/lib/read-request-body-limited";

describe("readRawBodyLimited", () => {
  it("atgriež identisku tekstu zem griesta", async () => {
    const body = '{"a":1}';
    const r = await readRawBodyLimited(
      new Request("http://localhost/t", { method: "POST", body }),
      REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES,
    );
    expect(r).toEqual({ ok: true, text: body });
  });

  it("noraida pēc Content-Length", async () => {
    const r = await readRawBodyLimited(
      new Request("http://localhost/t", {
        method: "POST",
        headers: { "Content-Length": String(REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES + 1) },
        body: "{}",
      }),
      REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES,
    );
    expect(r).toEqual({ ok: false, reason: "too_large" });
  });

  it("noraida pēc faktiskā byteLength", async () => {
    const big = "x".repeat(2_000);
    const r = await readRawBodyLimited(
      new Request("http://localhost/t", { method: "POST", body: big }),
      1_000,
    );
    expect(r).toEqual({ ok: false, reason: "too_large" });
  });
});

describe("readJsonBodyLimited", () => {
  it("parsē derīgu JSON", async () => {
    const r = await readJsonBodyLimited(
      new Request("http://localhost/t", { method: "POST", body: '{"vin":"ZZ999ZZZZZZZZZZZZZ"}' }),
      10_000,
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ vin: "ZZ999ZZZZZZZZZZZZZ" });
  });

  it("atgriež invalid_json", async () => {
    const r = await readJsonBodyLimited(
      new Request("http://localhost/t", { method: "POST", body: "not-json" }),
      10_000,
    );
    expect(r).toEqual({ ok: false, reason: "invalid_json" });
  });
});