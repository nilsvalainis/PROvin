import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true }),
}));
vi.mock("@/lib/blog/posts", () => ({
  getBlogPost: async (slug: string) => (slug === "demo-post" ? { slug } : null),
}));
vi.mock("@/lib/blog/comment-store", () => ({
  listPublicBlogComments: async () => [],
  appendBlogComment: async (input: { slug: string; authorName: string; body: string }) => ({
    id: "c1",
    ...input,
    createdAt: "2026-01-01T00:00:00.000Z",
  }),
}));

import { POST } from "@/app/api/blog-comments/route";

describe("/api/blog-comments POST", () => {
  it("noraida pārāk lielu JSON ķermeni", async () => {
    const body = JSON.stringify({
      slug: "demo-post",
      authorName: "Anon",
      body: "x".repeat(20_000),
    });
    const res = await POST(
      new Request("http://localhost/api/blog-comments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
        body,
      }),
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error?: string };
    expect(json.error).toBe("Comment is too long.");
  });
});