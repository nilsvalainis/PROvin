import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cronAllowsScheduledSideEffects,
  cronScheduledGate,
  cronSecretGate,
} from "@/lib/cron-bearer";

describe("cronSecretGate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("CRON_SECRET obligāts", () => {
    expect(cronSecretGate("Bearer x", [undefined])).toMatchObject({ ok: false, status: 503 });
    expect(cronSecretGate(null, ["s3cret"])).toMatchObject({ ok: false, status: 401 });
    expect(cronSecretGate("Bearer nope", ["s3cret"])).toMatchObject({ ok: false, status: 403 });
    expect(cronSecretGate("Bearer s3cret", ["s3cret"])).toEqual({ ok: true });
  });
});

describe("cronAllowsScheduledSideEffects", () => {
  it("preview bloķē, production un lokāli atļauj", () => {
    expect(cronAllowsScheduledSideEffects({ VERCEL_ENV: "preview" })).toBe(false);
    expect(cronAllowsScheduledSideEffects({ VERCEL_ENV: "production" })).toBe(true);
    expect(cronAllowsScheduledSideEffects({})).toBe(true);
    expect(
      cronAllowsScheduledSideEffects({ VERCEL_ENV: "preview", CRON_ALLOW_NON_PRODUCTION: "1" }),
    ).toBe(true);
  });
});

describe("cronScheduledGate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("preview ar derīgu Bearer atgriež skipped", () => {
    const gate = cronScheduledGate("Bearer sec", ["sec"], { VERCEL_ENV: "preview", CRON_SECRET: "sec" });
    expect(gate).toEqual({ ok: true, skipped: "non-production" });
  });

  it("production ar derīgu Bearer atļauj izpildi", () => {
    const gate = cronScheduledGate("Bearer sec", ["sec"], { VERCEL_ENV: "production" });
    expect(gate).toEqual({ ok: true, execute: true });
  });
});