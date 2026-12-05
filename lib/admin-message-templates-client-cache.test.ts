import { describe, expect, it } from "vitest";
import {
  clearAdminMessageTemplatesClientCache,
  getAdminMessageTemplatesClientCache,
  setAdminMessageTemplatesClientCache,
} from "@/lib/admin-message-templates-client-cache";

describe("admin message templates client cache (SD-002)", () => {
  it("clear drops cached doc", () => {
    setAdminMessageTemplatesClientCache({ version: 1, overrides: { x: { body: "hi", updatedAt: "t", updatedBy: "op" } } });
    expect(getAdminMessageTemplatesClientCache()?.overrides.x?.body).toBe("hi");
    clearAdminMessageTemplatesClientCache();
    expect(getAdminMessageTemplatesClientCache()).toBeNull();
  });
});