import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ admin: false, paid: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => state.admin,
}));
vi.mock("@/lib/ecsdd-paid", () => ({
  ecsddAutoSmsMode: () => null,
  requestEcsddPaidSmsLink: (...args: unknown[]) => state.paid(...args),
}));
vi.mock("@/lib/ecsdd-paid-logic", () => ({ buildSmsHref: () => "sms:" }));

import { POST } from "@/app/api/admin/ecsdd/paid/sms-link/route";

beforeEach(() => {
  state.admin = false;
  state.paid.mockReset();
});

describe("POST /api/admin/ecsdd/paid/sms-link", () => {
  it("bez admin sesijas 401 un nesauc maksas API", async () => {
    const req = new Request("http://localhost/api/admin/ecsdd/paid/sms-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "AB1234" }),
    });
    const jsonSpy = vi.spyOn(req, "json");
    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(jsonSpy).not.toHaveBeenCalled();
    expect(state.paid).not.toHaveBeenCalled();
  });

  it("ar admin sesiju var nolasīt JSON un mock atbildi", async () => {
    state.admin = true;
    state.paid.mockResolvedValue({ status: "ok", number: "1600", body: "x", price: "", vehicle: "", plate: "" });
    const res = await POST(
      new Request("http://localhost/api/admin/ecsdd/paid/sms-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "AB1234" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(state.paid).toHaveBeenCalledWith("AB1234", { login: false });
  });
});