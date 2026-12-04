import { describe, expect, it } from "vitest";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

describe("respondCronScheduledGate", () => {
  it("production execute: nav atbildes, drīkst turpināt cron darbu", () => {
    expect(respondCronScheduledGate({ ok: true, execute: true })).toBeNull();
  });

  it("preview skipped: JSON ar non-production", async () => {
    const res = respondCronScheduledGate({ ok: true, skipped: "non-production" });
    expect(res).not.toBeNull();
    expect(res!.status).toBe(200);
    expect(await res!.json()).toEqual({ ok: true, skipped: "non-production" });
  });
});