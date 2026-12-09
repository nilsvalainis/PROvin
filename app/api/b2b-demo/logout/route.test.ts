import { beforeEach, describe, expect, it, vi } from "vitest";
import { B2B_DEMO_SESSION_COOKIE } from "@/lib/b2b-demo-session-token";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") jar.delete(name);
      else jar.set(name, value);
    },
  }),
  headers: async () => new Headers(),
}));

describe("POST /api/b2b-demo/logout", () => {
  beforeEach(() => {
    jar.clear();
    jar.set(B2B_DEMO_SESSION_COOKIE, "signed.demo.token");
  });

  it("notīra demo sesijas sīkdatni", async () => {
    const { POST } = await import("@/app/api/b2b-demo/logout/route");
    const res = await POST();
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
    expect(jar.has(B2B_DEMO_SESSION_COOKIE)).toBe(false);
  });
});