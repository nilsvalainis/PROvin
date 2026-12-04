import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") jar.delete(name);
      else jar.set(name, value);
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
  headers: async () => new Headers(),
}));

describe("DELETE /api/partner/session", () => {
  beforeEach(() => {
    jar.clear();
    jar.set("provin_b2b_partner", "fake.session.token");
    vi.stubEnv("NODE_ENV", "development");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("notīra partnera sesijas sīkdatni", async () => {
    const { DELETE } = await import("@/app/api/partner/session/route");
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
    expect(jar.has("provin_b2b_partner")).toBe(false);
  });

  it("POST atgriež 405 ar Allow DELETE", async () => {
    const { POST } = await import("@/app/api/partner/session/route");
    const res = await POST();
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("DELETE");
  });
});