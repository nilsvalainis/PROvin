import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.fn();
const setDraft = vi.fn();
const getById = vi.fn();
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: () => session() }));
vi.mock("@/lib/listing-peek-store", () => ({
  setListingPeekCommentDraft: (...a: unknown[]) => setDraft(...a),
  getListingPeekById: (...a: unknown[]) => getById(...a),
}));

import { GET, PUT } from "./route";

const put = (body: unknown) =>
  PUT(new Request("http://x/api/admin/listing-peek-comment/draft", { method: "PUT", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  session.mockResolvedValue({ ok: true } as never);
});

describe("listing-peek-comment/draft", () => {
  it("bez sesijas 401 un nekas netiek saglabāts", async () => {
    session.mockResolvedValue(null);
    expect((await put({ id: "a", text: "x" })).status).toBe(401);
    expect(setDraft).not.toHaveBeenCalled();
  });
  it("nederīga ievade 400", async () => {
    expect((await put({ text: "x" })).status).toBe(400);
    expect((await put({ id: "a", text: "a".repeat(8001) })).status).toBe(400);
    expect(setDraft).not.toHaveBeenCalled();
  });
  it("saglabā un atgriež ok; nezināms id 404", async () => {
    setDraft.mockResolvedValueOnce({ commentDraft: "teksts", commentDraftAt: "2026-12-30T10:00:00.000Z" });
    const r = await put({ id: "a", text: "teksts", by: "asistents" });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, cleared: false, at: "2026-12-30T10:00:00.000Z" });
    expect(setDraft).toHaveBeenCalledWith("a", "teksts", "asistents");
    setDraft.mockResolvedValueOnce(null);
    expect((await put({ id: "b", text: "" })).status).toBe(404);
  });
  it("GET atgriež melnrakstu", async () => {
    getById.mockResolvedValueOnce({ commentDraft: "abc", commentDraftAt: "t", commentDraftBy: "admins" });
    const r = await GET(new Request("http://x/api/admin/listing-peek-comment/draft?id=a"));
    expect(await r.json()).toEqual({ ok: true, text: "abc", at: "t", by: "admins" });
    expect((await GET(new Request("http://x/api/admin/listing-peek-comment/draft"))).status).toBe(400);
  });
});
