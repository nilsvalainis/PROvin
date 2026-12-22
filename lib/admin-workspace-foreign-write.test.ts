/**
 * d) API / aģenta labojums, kamēr adminam atvērta cilne: autosave to nedrīkst akli pārrakstīt.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderWorkspacePersistBody } from "@/lib/admin-order-workspace-persist";
import {
  clearKnownServerWorkspace,
  clearLastOkWorkspaceRevision,
  clearOwnWorkspaceChecksums,
  isOwnWorkspaceChecksum,
  persistWorkspaceState,
} from "@/lib/admin-workspace-persist-client";
import { clearAllWorkspacePersistQueues } from "@/lib/admin-workspace-persist-queue";
import { mergeStaleLocalWithServer, staleMergeNotice } from "@/lib/admin-workspace-safety";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { mergeProvinBannerPdfInclude } from "@/lib/provin-alert-banners";

const SID = "cs_test_sveša_cilne";

function body(x: Partial<OrderWorkspacePersistBody> = {}): OrderWorkspacePersistBody {
  return {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
    vehicleAiExtraction: null,
    vehicleAiExtractionMeta: null,
    ...x,
  };
}

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

/** Serveris ar revīziju kā `patchOrderDraft`. */
function server(rev: number) {
  const s = { rev, writes: [] as { expected: number; forceRevision?: boolean }[] };
  vi.stubGlobal("fetch", async (_u: string, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body)) as { expectedWorkspaceRevision: number; keepServerRevision?: boolean };
    if (b.expectedWorkspaceRevision !== s.rev) return json({ ok: false, error: "stale_revision", currentRevision: s.rev }, 409);
    s.rev += 1;
    s.writes.push({ expected: b.expectedWorkspaceRevision, forceRevision: b.keepServerRevision });
    return json({ ok: true, durable: true, workspaceRevision: s.rev, workspaceChecksum: `srv-${s.rev}` });
  });
  return s;
}

const save = (b: OrderWorkspacePersistBody, expected: number, extra: Record<string, unknown> = {}) =>
  persistWorkspaceState({
    sessionId: SID,
    body: b,
    baseline: null,
    pdfVisibility: mergePdfVisibility(undefined),
    pdfBannerInclude: mergeProvinBannerPdfInclude(undefined),
    expectedWorkspaceRevision: expected,
    ...extra,
  });

beforeEach(() => {
  clearLastOkWorkspaceRevision();
  clearKnownServerWorkspace();
  clearOwnWorkspaceChecksums();
  clearAllWorkspacePersistQueues();
});
afterEach(() => vi.unstubAllGlobals());

describe("autosave pret svešu ierakstu", () => {
  it.each([1, 2, 3])("serveris +%i revīzijas (ierakstīja API) - konflikts, nevis klusa pārrakstīšana", async (lag) => {
    const s = server(5 + lag);
    const r = await save(body({ iriss: "Cilnes teksts" }), 5);
    expect(r).toMatchObject({ ok: false, error: "stale_revision", currentRevision: 5 + lag });
    expect(s.writes).toEqual([]);
  });

  it("vienas cilnes secīgi saglabājumi ar veco revīziju joprojām iziet bez konflikta", async () => {
    const s = server(5);
    const [a, b] = await Promise.all([save(body({ iriss: "A" }), 5), save(body({ iriss: "B" }), 5)]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(s.writes.map((w) => w.expected)).toEqual([5, 6]);
  });

  it("pašas cilnes ieraksts ir atpazīstams pēc kontrolsummas (pēc pārlādes brīdinājumu nerāda)", async () => {
    server(5);
    await save(body({ iriss: "A" }), 5);
    expect(isOwnWorkspaceChecksum(SID, "srv-6")).toBe(true);
    expect(isOwnWorkspaceChecksum(SID, "srv-7")).toBe(false);
    expect(isOwnWorkspaceChecksum(SID, null)).toBe(false);
  });

  it("apvienošana, kas aizstāj servera tekstu, prasa serverim saglabāt iepriekšējo revīziju", async () => {
    const s = server(5);
    await save(body({ iriss: "A" }), 5, { keepServerRevision: true });
    expect(s.writes[0]!.forceRevision).toBe(true);
  });
});

describe("apvienošana un brīdinājums", () => {
  const withCsdd = (csdd: Record<string, unknown>, x: Partial<OrderWorkspacePersistBody> = {}) => {
    const b = body(x);
    b.sourceBlocks = { ...b.sourceBlocks, csdd: { ...b.sourceBlocks.csdd, ...csdd } };
    return b;
  };

  it("API lauks, ko cilne nav aiztikusi, paliek; aizstāto nav", () => {
    const base = body({ iriss: "Vecs" });
    const r = mergeStaleLocalWithServer(body({ iriss: "Cilne" }), body({ iriss: "Vecs", tehniskoRiskuAnalize: "API riski" }), base);
    expect(r.body).toMatchObject({ iriss: "Cilne", tehniskoRiskuAnalize: "API riski" });
    expect(r.serverOverridden).toEqual([]);
    expect(staleMergeNotice(r, false)).toContain("apvienotas");
  });

  it("abi mainīja to pašu tekstu - brīdinājums nosauc lauku un ceļu atpakaļ, nevis «nekas nav pazaudēts»", () => {
    const r = mergeStaleLocalWithServer(body({ iriss: "Cilne" }), body({ iriss: "API" }), body({ iriss: "Vecs" }));
    expect(r.body.iriss).toBe("Cilne");
    expect(r.serverOverridden).toEqual(["iriss"]);
    const n = staleMergeNotice(r, false)!;
    expect(n).toContain("Kopsavilkums");
    expect(n).toContain("Atjaunot no rezerves");
    expect(n).not.toContain("nekas nav pazaudēts");
  });

  it("bloka lauki: dažādi lauki apvienojas klusi, tas pats lauks - brīdinājums", () => {
    const base = withCsdd({ comments: "vecs", makeModel: "" });
    const local = withCsdd({ comments: "cilne", makeModel: "" });
    const other = mergeStaleLocalWithServer(local, withCsdd({ comments: "vecs", makeModel: "Audi A4" }), base);
    expect(other.serverOverridden).toEqual([]);
    expect(other.body.sourceBlocks.csdd).toMatchObject({ comments: "cilne", makeModel: "Audi A4" });
    expect(mergeStaleLocalWithServer(local, withCsdd({ comments: "API", makeModel: "" }), base).serverOverridden).toEqual(["block:csdd"]);
  });

  it("pašas cilnes agrākais ieraksts bez aizstāšanas - brīdinājuma nav", () => {
    const r = mergeStaleLocalWithServer(body({ iriss: "Vecs" }), body({ iriss: "Jaunāks" }), body({ iriss: "Vecs" }));
    expect(staleMergeNotice(r, true)).toBeNull();
    expect(staleMergeNotice(r, false)).not.toBeNull();
  });
});
