import { describe, expect, it, vi } from "vitest";
import { blobIfMatchPutFields } from "@/lib/blob-etag";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { compareAndSwap, createMemoryConditionalStore, isConditionalWriteConflict } from "@/lib/conditional-write";
import { parseJsonDocObject } from "@/lib/b2b-json-doc-store";
import { BlobReadFailedError } from "@/lib/blob-read";
import { isSafeOrderDraftBackupJsonName } from "@/lib/admin-orders-backup";
import {
  DATA_DURABILITY_KNOWN_DEBT,
  DATA_DURABILITY_KNOWN_DEBT_COUNT,
  DATA_DURABILITY_P1_COUNT,
  DATA_DURABILITY_P2_COUNT,
} from "@/lib/data-durability-known-debt";
import { planRestore } from "../scripts/admin-daily-backup-restore.mjs";

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (_pathname: string, _body: string, opts: { allowOverwrite?: boolean; ifMatch?: string }) => ({
    etag: opts.ifMatch ? '"next"' : '"new"',
  })),
}));

describe("datu noturības audits: zināmais parāds", () => {
  it("saskaita zināmo parādu un P1/P2 sadalījumu", () => {
    expect(DATA_DURABILITY_KNOWN_DEBT_COUNT).toBe(DATA_DURABILITY_KNOWN_DEBT.length);
    expect(DATA_DURABILITY_KNOWN_DEBT_COUNT).toBeGreaterThan(0);
    expect(DATA_DURABILITY_P1_COUNT + DATA_DURABILITY_P2_COUNT).toBe(DATA_DURABILITY_KNOWN_DEBT_COUNT);
    expect(new Set(DATA_DURABILITY_KNOWN_DEBT.map((d) => d.id)).size).toBe(DATA_DURABILITY_KNOWN_DEBT.length);
  });

  for (const debt of DATA_DURABILITY_KNOWN_DEBT.filter((d) => d.priority === "P1")) {
    const suffix =
      debt.id === "p1-backup-colocation" || debt.id === "p1-daily-backup-blob-default-off"
        ? " - lēmums Claude/Nils"
        : "";
    it.todo(`[P1] ${debt.id}: ${debt.title}${suffix}`);
  }
  for (const debt of DATA_DURABILITY_KNOWN_DEBT.filter((d) => d.priority === "P2")) {
    it.todo(`[P2] ${debt.id}: ${debt.title}`);
  }
});

describe("droša uzvedība: JSON lasīšana nedrīkst kļūt par tukšu dokumentu", () => {
  it("masīvs nav derīga sakne", () => {
    expect(() => parseJsonDocObject("[]")).toThrow(BlobReadFailedError);
  });

  it("null nav derīga sakne", () => {
    expect(() => parseJsonDocObject("null")).toThrow(BlobReadFailedError);
  });
});

describe("droša uzvedība: Blob ifMatch", () => {
  it("pirmā rakstīšana atļauj overwrite tikai kad nav redzēts objekts", () => {
    expect(blobIfMatchPutFields(null)).toEqual({ allowOverwrite: false });
  });

  it("pēc nolasīšanas liek ifMatch", () => {
    expect(blobIfMatchPutFields('W/"abc"')).toEqual({ allowOverwrite: true, ifMatch: '"abc"' });
  });

  it("putBlobBodyIfMatch ar redzētu etag liek ifMatch", async () => {
    const { put } = await import("@vercel/blob");
    vi.mocked(put).mockClear();
    await putBlobBodyIfMatch({
      pathname: "test/doc.json",
      body: "{}",
      token: "tok",
      etag: '"abc"',
      seen: true,
    });
    const opts = vi.mocked(put).mock.calls[0]?.[2] as { ifMatch?: string };
    expect(opts.ifMatch).toBe('"abc"');
  });
});

describe("droša uzvedība: compare-and-swap", () => {
  it("divi paralēli debeti neaizved atlikumu negatīvā", async () => {
    type Wallet = { credits: number; keys: string[] };
    type DebitResult = { ok: boolean; duplicate: boolean };
    const store = createMemoryConditionalStore<Wallet>();
    await store.write("p1", { credits: 1, keys: [] }, null);
    async function debit(idempotencyKey: string) {
      return compareAndSwap<Wallet, DebitResult>({
        read: () => store.read("p1"),
        write: (next, etag) => store.write("p1", next, etag),
        update: (current) => {
          const wallet = current ?? { credits: 0, keys: [] };
          if (wallet.keys.includes(idempotencyKey)) {
            return { result: { ok: true as const, duplicate: true } };
          }
          if (wallet.credits < 1) {
            return { result: { ok: false as const, duplicate: false } };
          }
          return {
            next: { credits: wallet.credits - 1, keys: [...wallet.keys, idempotencyKey] },
            result: { ok: true as const, duplicate: false },
          };
        },
      });
    }
    const [a, b] = await Promise.all([debit("order-a"), debit("order-b")]);
    expect([a, b].filter((r) => r.ok && !r.duplicate)).toHaveLength(1);
    expect(store.peek("p1")?.credits).toBe(0);
  });

  it("atpazīst Blob precondition kļūdu", () => {
    expect(isConditionalWriteConflict({ name: "BlobPreconditionFailedError" })).toBe(true);
  });
});

describe("droša uzvedība: backup atjaunošanas plāns", () => {
  it("noraida ceļa traversāciju atslēgās", () => {
    const { files, report } = planRestore({ "order-drafts-blob": { "../../secret.json": "{}", "cs_ZZ9999.json": "{}" } });
    expect([...files.keys()]).toEqual(["admin-order-drafts/cs_ZZ9999.json"]);
    expect(report.unsafePaths).toContain("order-drafts-blob:../../secret.json");
  });

  it("backup JSON nosaukumi bez slinkšanas", () => {
    expect(isSafeOrderDraftBackupJsonName("../x.json")).toBe(false);
    expect(isSafeOrderDraftBackupJsonName("cs_ZZ9999.json")).toBe(true);
    expect(isSafeOrderDraftBackupJsonName("manual_orders_index.json")).toBe(true);
  });
});