import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CLIENT_FETCH_DEFAULT_TIMEOUT_MS,
  clientFetchTransportFailed,
  clientFetchWithTimeout,
} from "@/lib/client-fetch-timeout";

describe("clientFetchWithTimeout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults timeout to 20 seconds", () => {
    expect(CLIENT_FETCH_DEFAULT_TIMEOUT_MS).toBe(20_000);
  });

  it("returns response on success", async () => {
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));
    const result = await clientFetchWithTimeout("/api/example", { fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) expect(await result.response.text()).toBe("ok");
  });

  it("returns response for HTTP errors without throwing", async () => {
    const fetchImpl = vi.fn(async () => new Response("nope", { status: 502 }));
    const result = await clientFetchWithTimeout("/api/example", { fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.response.status).toBe(502);
    expect(clientFetchTransportFailed(result)).toBe(true);
  });

  it("maps network failure to kind network", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const result = await clientFetchWithTimeout("/api/example", { fetchImpl, timeoutMs: 5_000 });
    expect(result).toEqual({ ok: false, kind: "network" });
  });

  it("times out when fetch never settles", async () => {
    vi.useFakeTimers();
    const hang = new Promise<Response>(() => undefined);
    const fetchImpl = vi.fn(() => hang);
    const started = Date.now();
    const promise = clientFetchWithTimeout("/api/example", { fetchImpl, timeoutMs: 50 });
    await vi.advanceTimersByTimeAsync(60);
    const result = await promise;
    expect(Date.now() - started).toBeLessThan(2000);
    expect(result).toEqual({ ok: false, kind: "timeout" });
  });
});