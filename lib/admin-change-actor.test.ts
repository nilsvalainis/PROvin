import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({
  adminActorLabel: () => "operators",
}));

import { adminChangeActorFromEnv, adminChangeActorFromStaff } from "@/lib/admin-change-actor";

describe("admin-change-actor", () => {
  it("env admin dod env-admin id", () => {
    expect(adminChangeActorFromEnv()).toEqual({ by: "operators", actorId: "env-admin" });
  });

  it("staff dod usr id", () => {
    expect(adminChangeActorFromStaff({ id: "usr_abcdefgh", name: "Pārvadātājs" })).toEqual({
      by: "Pārvadātājs",
      actorId: "usr_abcdefgh",
    });
  });
});