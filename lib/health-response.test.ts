import { describe, expect, it } from "vitest";

import { buildHealthResponseBody, resolveHealthCommitSha } from "@/lib/health-response";

describe("health-response", () => {
  it("commitSha nāk no VERCEL_GIT_COMMIT_SHA", () => {
    expect(resolveHealthCommitSha({ VERCEL_GIT_COMMIT_SHA: "AbCdEf1234567" })).toBe("abcdef1234567");
    expect(resolveHealthCommitSha({})).toBe("unknown");
  });

  it("atgriež ok, commitSha un laiks", () => {
    const body = buildHealthResponseBody(1_000, { VERCEL_GIT_COMMIT_SHA: "deadbeef" });
    expect(body).toEqual({ ok: true, commitSha: "deadbeef", laiks: new Date(1_000).toISOString() });
  });
});