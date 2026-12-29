import { mkdtemp, mkdir, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LISTING_PEEK_DRAFT_MAX_LEN,
  formatDraftSavedLabel,
  parseListingPeekDraftInput,
  pickInitialComment,
} from "@/lib/listing-peek-draft";
import {
  getListingPeekById,
  markListingPeekCommentSent,
  setListingPeekCommentDraft,
  updateListingPeekStatus,
} from "@/lib/listing-peek-store";

const base = {
  id: "p1",
  email: "a@example.com",
  phone: "",
  listingUrl: "https://www.ss.lv/msg/lv/transport/cars/x/abc.html",
  createdAt: "2026-12-01T10:00:00.000Z",
  status: "in_progress",
  source: "listing_peek",
};

let dir: string;
beforeEach(async () => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
  dir = await mkdtemp(path.join(os.tmpdir(), "peek-draft-"));
  await mkdir(path.join(dir, ".data/listing-peeks"), { recursive: true });
  await writeFile(
    path.join(dir, ".data/listing-peeks/index.json"),
    JSON.stringify({ version: 1, updatedAt: "2026-12-01T10:00:00.000Z", entries: [base] }),
  );
  vi.spyOn(process, "cwd").mockReturnValue(dir);
});
afterEach(() => vi.restoreAllMocks());

describe("melnraksta krātuve", () => {
  it("vecs ieraksts bez melnraksta paliek nemainīts", async () => {
    const e = await getListingPeekById("p1");
    expect(e?.commentDraft).toBeUndefined();
    expect(e?.commentDraftAt).toBeUndefined();
  });

  it("saglabā melnrakstu, nemaina statusu un nenosūta", async () => {
    const saved = await setListingPeekCommentDraft("p1", "Labdien, redzu problēmu.", "asistents");
    expect(saved?.commentDraft).toBe("Labdien, redzu problēmu.");
    expect(saved?.commentDraftBy).toBe("asistents");
    expect(saved?.commentDraftAt).toBeTruthy();
    expect(saved?.status).toBe("in_progress");
    expect(saved?.comment).toBeUndefined();
    expect(saved?.commentSentAt).toBeUndefined();
  });

  it("tukšs teksts dzēš melnrakstu", async () => {
    await setListingPeekCommentDraft("p1", "Teksts teksts");
    const cleared = await setListingPeekCommentDraft("p1", "   ");
    expect(cleared?.commentDraft).toBeUndefined();
    expect(cleared?.commentDraftAt).toBeUndefined();
    expect(cleared?.commentDraftBy).toBeUndefined();
  });

  it("nosūtot komentāru melnraksts tiek notīrīts", async () => {
    await setListingPeekCommentDraft("p1", "Melnraksts klientam", "admins");
    const sent = await markListingPeekCommentSent("p1", "Gala vēstule klientam");
    expect(sent?.status).toBe("completed");
    expect(sent?.comment).toBe("Gala vēstule klientam");
    expect(sent?.commentDraft).toBeUndefined();
    expect(sent?.commentDraftBy).toBeUndefined();
  });

  it("nezināms id = null; pabeigtu ierakstu var atvērt atkal", async () => {
    expect(await setListingPeekCommentDraft("nav", "teksts")).toBeNull();
    await updateListingPeekStatus("p1", "completed");
    expect((await updateListingPeekStatus("p1", "in_progress"))?.status).toBe("in_progress");
  });
});

describe("parseListingPeekDraftInput", () => {
  it("pieņem id + tekstu (arī tukšu) + by", () => {
    expect(parseListingPeekDraftInput({ id: " x ", text: "", by: " admins " })).toEqual({
      ok: true,
      value: { id: "x", text: "", by: "admins" },
    });
  });
  it("noraida bez id, ne-tekstu un pārāk garu tekstu", () => {
    expect(parseListingPeekDraftInput(null).ok).toBe(false);
    expect(parseListingPeekDraftInput({ id: "", text: "a" }).ok).toBe(false);
    expect(parseListingPeekDraftInput({ id: "x", text: 5 }).ok).toBe(false);
    expect(parseListingPeekDraftInput({ id: "x", text: "a".repeat(LISTING_PEEK_DRAFT_MAX_LEN + 1) }).ok).toBe(false);
    expect(parseListingPeekDraftInput({ id: "x", text: "a".repeat(LISTING_PEEK_DRAFT_MAX_LEN) }).ok).toBe(true);
  });
});

describe("pickInitialComment", () => {
  const fallback = { text: "Šablons", at: null, source: "template" as const };
  it("melnraksts uzvar AI/šablonu, kamēr nav nosūtīts", () => {
    expect(pickInitialComment({ draft: { text: "Mans teksts", at: "t" }, fallback, sent: false })).toEqual({
      text: "Mans teksts",
      at: "t",
      source: "manual",
    });
  });
  it("tukšs melnraksts vai nosūtīts - paliek esošais", () => {
    expect(pickInitialComment({ draft: { text: "  " }, fallback, sent: false })).toBe(fallback);
    expect(pickInitialComment({ draft: { text: "x" }, fallback, sent: true })).toBe(fallback);
    expect(pickInitialComment({ draft: null, fallback, sent: false })).toBe(fallback);
  });
});

describe("formatDraftSavedLabel", () => {
  it("HH:MM pēc Rīgas laika", () => {
    expect(formatDraftSavedLabel("2026-12-30T10:05:00.000Z")).toMatch(/^Melnraksts saglabāts 12:05$/);
    expect(formatDraftSavedLabel("nav")).toBe("");
  });
});
