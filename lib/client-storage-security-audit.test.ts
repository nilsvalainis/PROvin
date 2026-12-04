import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CLIENT_STORAGE_KNOWN_DEBT_COUNT,
  CLIENT_STORAGE_KEY_RULES,
  classifyClientStorageKey,
  logoutRouteClearsBrowserStorage,
  sensitiveKeysSurvivingLogout,
} from "@/lib/client-storage-security-audit";

const THIS_FILE = fileURLToPath(import.meta.url);
const repoRoot = new URL("../", import.meta.url);

function readRepo(rel: string): string {
  return readFileSync(new URL(rel, repoRoot), "utf8");
}

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe("klienta krātuves drošība", () => {
  it("CLIENT_STORAGE_KNOWN_DEBT_COUNT atbilst it.todo skaitam šajā failā", () => {
    const src = readFileSync(THIS_FILE, "utf8");
    const todos = [...src.matchAll(/^\s*it\.todo\(/gm)];
    expect(todos.length).toBe(CLIENT_STORAGE_KNOWN_DEBT_COUNT);
  });

  it("zināmas sensitīvas atslēgas klasificējas kā workspace vai pii", () => {
    expect(classifyClientStorageKey("provin-admin-workspace-v3-cs_ZZ9999")).toBe("workspace");
    expect(classifyClientStorageKey("provin-admin-copilot-chat-v1:cs_ZZ9999")).toBe("pii");
    expect(classifyClientStorageKey("provin-vin-scan-history-v1")).toBe("pii");
    expect(classifyClientStorageKey("provin-admin-client-id")).toBe("pref");
    expect(CLIENT_STORAGE_KEY_RULES.length).toBeGreaterThan(5);
  });

  it("admin logout neiztīra pārlūka krātuvi", () => {
    const logoutSrc = readRepo("app/api/admin/logout/route.ts");
    expect(logoutRouteClearsBrowserStorage(logoutSrc)).toBe(false);
  });

  it("pēc logout simulācijas sensitīvās atslēgas paliek localStorage", () => {
    const ls = makeMemoryStorage();
    const sessionId = "cs_ZZ9999";
    ls.setItem(`provin-admin-workspace-v3-${sessionId}`, JSON.stringify({ vin: "ZZ999ZZ999ZZZZZ99", customerEmail: "klients@example.com" }));
    ls.setItem("provin-vin-scan-history-v1", JSON.stringify([{ vin: "ZZ999ZZ999ZZZZZ99", at: "2026-01-01" }]));
    ls.setItem("provin-admin-search-recent", JSON.stringify([{ title: "ZZ999", subtitle: "klients@example.com" }]));
    ls.setItem("provin-admin-client-id", "abcd1234");

    const surviving = sensitiveKeysSurvivingLogout([...Array(ls.length)].map((_, i) => ls.key(i)!));
    expect(surviving).toEqual(
      expect.arrayContaining([
        `provin-admin-workspace-v3-${sessionId}`,
        "provin-vin-scan-history-v1",
        "provin-admin-search-recent",
      ]),
    );
    expect(surviving).not.toContain("provin-admin-client-id");
  });

  it("publiskā vietnē nav auth tokenu localStorage ierakstu (grep inventārs)", () => {
    const publicRoots = ["components/CookieConsent.tsx", "components/RootHtml.tsx", "lib/site-theme.ts", "lib/cookie-consent.ts"];
    const blob = publicRoots.map((f) => readRepo(f)).join("\n");
    expect(blob).not.toMatch(/localStorage\.setItem\([^)]*token/i);
    expect(blob).not.toMatch(/sessionStorage\.setItem\([^)]*token/i);
  });

  it("admin OrderDetailWorkspace izmanto localStorage darba zonai", () => {
    const src = readRepo("components/admin/OrderDetailWorkspace.tsx");
    expect(src).toMatch(/storageKeyWorkspace/);
    expect(src).toMatch(/localStorage\.setItem\(storageKeyWorkspace/);
    expect(src).not.toMatch(/logout.*localStorage\.clear/);
  });

  it("IndexedDB portfelim ir atsevišķs modulis", () => {
    const idb = readRepo("lib/admin-portfolio-idb.ts");
    expect(idb).toMatch(/indexedDB\.open/);
    expect(idb).not.toMatch(/logout/);
  });

  it.todo("P1: admin logout neiztīra localStorage darba zonas un VIN SCAN — kopīgā datorā redzami iepriekšējā lietotāja dati");
  it.todo("P1: provin-admin-search-recent glabā nesen meklētos VIN un klientu subtitrus bez sesijas saites");
  it.todo("P2: Copilot čats (provin-admin-copilot-chat-v1:) paliek localStorage pēc iziešanas");
});