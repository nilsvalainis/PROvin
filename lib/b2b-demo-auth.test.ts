import { describe, expect, it } from "vitest";
import { b2bDemoEffectiveRole, canManageB2bDemoUsers } from "@/lib/b2b-demo-users";

describe("b2b demo autorizācija (loma no servera)", () => {
  it("viltota owner loma sīkdatnē nedod tiesības, ja krātuvē ir employee", () => {
    const session = {
      tenantId: "tnt_zz01",
      userId: "usr_emp01",
      email: "emp@zz-demo.lv",
      role: "owner" as const,
    };
    const user = {
      userId: "usr_emp01",
      tenantId: "tnt_zz01",
      email: "emp@zz-demo.lv",
      name: "Emp",
      role: "employee" as const,
      createdAt: "",
      updatedAt: "",
    };
    expect(b2bDemoEffectiveRole(session, user)).toBe("employee");
    expect(canManageB2bDemoUsers(b2bDemoEffectiveRole(session, user)!)).toBe(false);
    expect(canManageB2bDemoUsers(session.role)).toBe(true);
  });
});