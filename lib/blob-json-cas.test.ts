import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { mutateJsonDocument } from "@/lib/blob-json-cas";

describe("mutateJsonDocument (filesystem CAS)", () => {
  let fp: string;

  beforeEach(async () => {
    vi.stubEnv("VERCEL", "");
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "blob-cas-"));
    fp = path.join(dir, "doc.json");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(async () => {
    await fs.rm(path.dirname(fp), { recursive: true, force: true });
  });

  it("divi paralēli incrementi dod divus secīgus rezultātus bez zaudēta skaitītāja", async () => {
    const inc = () =>
      mutateJsonDocument<Record<string, number>, number>({
        blobPathname: null,
        token: null,
        filesystemPath: fp,
        empty: () => ({}),
        parse: (t) => JSON.parse(t) as Record<string, number>,
        serialize: (v) => JSON.stringify(v),
        mutate: (data) => {
          const next = (data.n ?? 0) + 1;
          return { next: { ...data, n: next }, result: next };
        },
      });

    const [a, b] = await Promise.all([inc(), inc()]);
    expect(new Set([a, b])).toEqual(new Set([1, 2]));
    const raw = JSON.parse(await fs.readFile(fp, "utf8")) as { n: number };
    expect(raw.n).toBe(2);
  });
});