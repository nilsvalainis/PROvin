import { describe, expect, it } from "vitest";
import { adminSaveLabel } from "@/lib/admin-save-state";
import { ADMIN_UI_RETRY, ADMIN_UI_SAVE_BUSY } from "@/lib/admin-ui-copy";

describe("admin UI copy", () => {
  it("saglabāšanas un atkārtot pogas lieto kopīgās konstantes", () => {
    expect(ADMIN_UI_SAVE_BUSY).toBe("Saglabā…");
    expect(ADMIN_UI_RETRY).toBe("Mēģināt vēlreiz");
    expect(adminSaveLabel("saving", true)).toBe(ADMIN_UI_SAVE_BUSY);
    expect(adminSaveLabel("error", false)).toBe(ADMIN_UI_RETRY);
  });
});