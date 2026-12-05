import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/blog/posts", () => ({
  normalizeBlogSlug: (s: string) => s.trim().toLowerCase(),
  getBlogPost: vi.fn(async (slug: string) => (slug === "tests" ? { slug } : null)),
}));
vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: () => ({ ok: true, retryAfterSec: 0 }),
}));
vi.mock("@/lib/blog/view-store", () => ({
  incrementBlogView: vi.fn(async () => ({ views: 1 })),
}));

import { POST } from "@/app/api/blog-views/route";

describe("POST /api/blog-views", () => {
  it("nederīgs JSON -> 400", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/blog-views", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{broken",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: "invalid_body" });
  });
});