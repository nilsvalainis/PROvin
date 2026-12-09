import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_GOOGLE_STATE_BLOB_PATH } from "@/lib/admin-google-session-live";
import { loadAdminGoogleStateForGate } from "@/lib/admin-google-state-edge";
import { readPrivateBlobTextEdge } from "@/lib/blob-read-edge";
import { testEnv } from "@/lib/test-process-env";

describe("readPrivateBlobTextEdge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns missing when list has no matching pathname", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ blobs: [] }), { status: 200 })),
    );
    const snap = await readPrivateBlobTextEdge({ pathname: ADMIN_GOOGLE_STATE_BLOB_PATH, token: "tok" });
    expect(snap).toEqual({ state: "missing" });
  });

  it("returns text when blob URL responds 200", async () => {
    const json = '{"version":1,"pinnedSub":null,"pinnedAt":null,"sessionVersion":1,"sessions":[],"audit":[]}';
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (u.includes("blob.vercel-storage.com")) {
          return new Response(
            JSON.stringify({
              blobs: [{ pathname: ADMIN_GOOGLE_STATE_BLOB_PATH, url: "https://blob.example/o" }],
            }),
            { status: 200 },
          );
        }
        return new Response(json, { status: 200 });
      }),
    );
    const snap = await readPrivateBlobTextEdge({ pathname: ADMIN_GOOGLE_STATE_BLOB_PATH, token: "tok" });
    expect(snap).toEqual({ state: "ok", text: json });
  });
});

describe("loadAdminGoogleStateForGate with edge fetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses Google state from Blob without @vercel/blob", async () => {
    const body = JSON.stringify({
      version: 1,
      pinnedSub: "sub_1",
      pinnedAt: null,
      sessionVersion: 2,
      sessions: [
        {
          id: "ags_1",
          sub: "sub_1",
          createdAt: "2026-01-01T00:00:00.000Z",
          lastSeenAt: "2026-01-01T00:00:00.000Z",
          ip: "1.1.1.1",
          userAgent: "ua",
          revokedAt: null,
        },
      ],
      audit: [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (u.includes("blob.vercel-storage.com")) {
          return new Response(
            JSON.stringify({
              blobs: [{ pathname: ADMIN_GOOGLE_STATE_BLOB_PATH, url: "https://blob.example/o" }],
            }),
            { status: 200 },
          );
        }
        return new Response(body, { status: 200 });
      }),
    );
    const state = await loadAdminGoogleStateForGate(testEnv({ BLOB_READ_WRITE_TOKEN: "tok" }));
    expect(state?.pinnedSub).toBe("sub_1");
    expect(state?.sessionVersion).toBe(2);
  });
});