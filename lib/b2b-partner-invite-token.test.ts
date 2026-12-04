import { describe, expect, it } from "vitest";

import { newB2bInviteToken } from "@/lib/b2b-partner-invite-token";

describe("b2b-partner-invite-token", () => {
  it("ģenerē inv_ prefiksu un 32 heks simbolus", () => {
    const t = newB2bInviteToken();
    expect(t).toMatch(/^inv_[0-9a-f]{32}$/);
  });

  it("katrs token ir unikāls", () => {
    const a = newB2bInviteToken();
    const b = newB2bInviteToken();
    expect(a).not.toBe(b);
  });
});