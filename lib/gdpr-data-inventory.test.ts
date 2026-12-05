/**
 * Statisks personas datu glabāšanas inventārs (GDPR audits, 2026-12-04).
 * Avots: lib/gdpr-data-inventory.fixture.json + docs/gdpr-datu-inventars.md
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO = path.resolve(import.meta.dirname, "..");
const FIXTURE = path.join(import.meta.dirname, "gdpr-data-inventory.fixture.json");

type InventoryEntry = {
  id: string;
  dataTypes: string[];
  location: string;
  anchorFiles: string[];
  markers: string[];
  retention: string;
  deletionPath: string;
  exportPath: string;
};

type KnownDebt = {
  id: string;
  priority: "P1" | "P2";
  title: string;
  summary: string;
};

type Invariant = {
  id: string;
  description: string;
  anchorFiles?: string[];
  markers?: string[];
  scanGlobs?: string[];
  forbidden?: string;
};

type Fixture = {
  version: number;
  entries: InventoryEntry[];
  knownDebt: KnownDebt[];
  invariants: Invariant[];
};

function readFixture(): Fixture {
  const raw = JSON.parse(fs.readFileSync(FIXTURE, "utf8")) as Fixture;
  return raw;
}

function readRepoFile(rel: string): string {
  const abs = path.join(REPO, rel);
  expect(fs.existsSync(abs), `trūkst ${rel}`).toBe(true);
  return fs.readFileSync(abs, "utf8");
}

function listTsFilesUnder(relDir: string): string[] {
  const base = path.join(REPO, relDir);
  if (!fs.existsSync(base)) return [];
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(p);
    }
  };
  walk(base);
  return out;
}

describe("GDPR datu inventārs (statisks)", () => {
  const fx = readFixture();

  it("fixture ir strukturēts un dokumentācija pastāv", () => {
    expect(fx.version).toBe(1);
    expect(fx.entries.length).toBeGreaterThan(10);
    expect(fs.existsSync(path.join(REPO, "docs/gdpr-datu-inventars.md"))).toBe(true);
  });

  it("katram inventāra ierakstam repozitorijā ir enkura faili un atzīmes", () => {
    for (const entry of fx.entries) {
      const blobs = entry.anchorFiles.map((f) => readRepoFile(f)).join("\n");
      const hit = entry.markers.some((m) => blobs.includes(m));
      expect(hit, `${entry.id}: nav ne vienas atzīmes starp ${entry.markers.join(", ")}`).toBe(true);
    }
  });

  it("invariantes: Blob nekad nav public", () => {
    const inv = fx.invariants.find((i) => i.id === "blob-never-public");
    expect(inv?.forbidden).toBe("access: \"public\"");
    for (const dir of ["lib", "app"]) {
      for (const file of listTsFilesUnder(dir)) {
        const text = fs.readFileSync(file, "utf8");
        expect(text.includes(inv!.forbidden!), file.slice(REPO.length + 1)).toBe(false);
      }
    }
  });

  it("invariantes: rate limit Redis izmanto hash prefiksu", () => {
    const inv = fx.invariants.find((i) => i.id === "rate-limit-hashes-keys");
    const text = (inv?.anchorFiles ?? []).map((f) => readRepoFile(f)).join("\n");
    for (const m of inv?.markers ?? []) {
      expect(text.includes(m)).toBe(true);
    }
  });

  it("known-debt saraksts sakrīt ar dokumentāciju (P1/P2 virsraksti)", () => {
    const doc = readRepoFile("docs/gdpr-datu-inventars.md");
    for (const debt of fx.knownDebt) {
      expect(doc.includes(debt.id) || doc.includes(debt.title)).toBe(true);
    }
  });
});

const knownDebt = readFixture().knownDebt;

for (const debt of knownDebt.filter((d) => d.priority === "P1")) {
  it.todo(`[P1] ${debt.id}: ${debt.title}`);
}

for (const debt of knownDebt.filter((d) => d.priority === "P2")) {
  it.todo(`[P2] ${debt.id}: ${debt.title}`);
}