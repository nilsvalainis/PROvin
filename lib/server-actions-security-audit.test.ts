import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** P1+P2 atvērtie defekti (it.todo zemāk). Jāsaskan ar docs/audits/server-actions.md. */
export const SERVER_ACTIONS_KNOWN_DEBT_COUNT = 1;

vi.mock("server-only", () => ({}));

const mock = vi.hoisted(() => {
  const revalidatePath = vi.fn();
  const redirect = vi.fn((url: string) => {
    throw Object.assign(new Error(`REDIRECT:${url}`), { digest: url });
  });
  const getAdminSession = vi.fn<() => Promise<boolean>>();
  const updateListingPeekStatus = vi.fn();
  const updateListingPeekContact = vi.fn();
  return {
    revalidatePath,
    redirect,
    getAdminSession,
    updateListingPeekStatus,
    updateListingPeekContact,
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mock.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mock.redirect }));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: mock.getAdminSession }));
vi.mock("@/lib/listing-peek-store", () => ({
  updateListingPeekStatus: mock.updateListingPeekStatus,
  updateListingPeekContact: mock.updateListingPeekContact,
}));

const { revalidatePath, getAdminSession, updateListingPeekStatus, updateListingPeekContact } = mock;

import {
  saveQuickEvalContact,
  setQuickEvalStatus,
} from "@/app/admin/(dashboard)/atras-vertesanas/actions";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

/** Derīgs UUID formāts testiem (nav reāla ieraksta). */
const PEEK_ID = "a0000000-0000-4000-8000-000000000099";

function form(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

describe("server actions inventārs", () => {
  it("repozitorijā ir tieši viens use server fails ar zināmajām darbībām", () => {
    const actionsPath = "app/admin/(dashboard)/atras-vertesanas/actions.ts";
    const src = read(actionsPath);
    expect(src).toMatch(/^\s*"use server";/m);
    const exportNames = [...src.matchAll(/export async function (\w+)/g)].map((m) => m[1]);
    expect(exportNames.sort()).toEqual(["saveQuickEvalContact", "setQuickEvalStatus"]);
    expect(src).toMatch(/adminLoginRedirectTarget/);
    expect(src).toMatch(/isSafeListingPeekId/);
  });

  it("next.config nav explicit serverActions.allowedOrigins (SA-02 — lēmums atsevišķi)", () => {
    const cfg = read("next.config.ts");
    expect(cfg).toMatch(/serverActions:\s*\{/);
    expect(cfg).not.toMatch(/allowedOrigins/);
  });
});

describe("ātrie vērtējumi — server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateListingPeekStatus.mockResolvedValue({ id: PEEK_ID, status: "completed" });
    updateListingPeekContact.mockResolvedValue({ id: PEEK_ID, email: "test@example.com", phone: "" });
  });

  it("setQuickEvalStatus bez sesijas redirect uz login un nemaina datus", async () => {
    getAdminSession.mockResolvedValue(false);
    await expect(
      setQuickEvalStatus(
        form({ id: PEEK_ID, status: "completed", back: "/admin/atras-vertesanas" }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/login?next=%2Fadmin%2Fatras-vertesanas");
    expect(updateListingPeekStatus).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("setQuickEvalStatus ar admin sesiju atjaunina statusu", async () => {
    getAdminSession.mockResolvedValue(true);
    await setQuickEvalStatus(form({ id: PEEK_ID, status: "completed" }));
    expect(updateListingPeekStatus).toHaveBeenCalledWith(PEEK_ID, "completed");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/atras-vertesanas");
  });

  it("setQuickEvalStatus ar nederīgu statusu vai id neizsauc store", async () => {
    getAdminSession.mockResolvedValue(true);
    await setQuickEvalStatus(form({ id: PEEK_ID, status: "hacked" }));
    expect(updateListingPeekStatus).not.toHaveBeenCalled();
    await setQuickEvalStatus(form({ id: "not-a-uuid", status: "completed" }));
    expect(updateListingPeekStatus).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("saveQuickEvalContact bez sesijas redirect uz login", async () => {
    getAdminSession.mockResolvedValue(false);
    await expect(
      saveQuickEvalContact(
        form({
          id: PEEK_ID,
          email: "test@example.com",
          phone: "+37120000000",
          back: "/admin/atras-vertesanas",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/login?next=%2Fadmin%2Fatras-vertesanas");
    expect(updateListingPeekContact).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("saveQuickEvalContact ar sesiju un nederīgu e-pastu redirect uz contact=invalid", async () => {
    getAdminSession.mockResolvedValue(true);
    await expect(
      saveQuickEvalContact(
        form({
          id: PEEK_ID,
          email: "not-an-email",
          phone: "",
          back: "/admin/atras-vertesanas",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/atras-vertesanas?contact=invalid");
    expect(updateListingPeekContact).not.toHaveBeenCalled();
  });

  it("saveQuickEvalContact ar nederīgu id redirect uz contact=invalid", async () => {
    getAdminSession.mockResolvedValue(true);
    await expect(
      saveQuickEvalContact(
        form({
          id: "peek-zz999",
          email: "ops@example.com",
          phone: "",
          back: "/admin/atras-vertesanas",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/atras-vertesanas?contact=invalid");
    expect(updateListingPeekContact).not.toHaveBeenCalled();
  });

  it("saveQuickEvalContact ar sesiju saglabā derīgu kontaktu", async () => {
    getAdminSession.mockResolvedValue(true);
    await expect(
      saveQuickEvalContact(
        form({
          id: PEEK_ID,
          email: "ops@example.com",
          phone: "+37120000001",
          back: "/admin/atras-vertesanas/zz999",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/atras-vertesanas/zz999?contact=saved");
    expect(updateListingPeekContact).toHaveBeenCalledWith(PEEK_ID, {
      email: "ops@example.com",
      phone: "+37120000001",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/atras-vertesanas");
  });

  it("saveQuickEvalContact noraida open redirect back URL", async () => {
    getAdminSession.mockResolvedValue(true);
    await expect(
      saveQuickEvalContact(
        form({
          id: PEEK_ID,
          email: "ops@example.com",
          phone: "",
          back: "https://evil.example/phish",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/atras-vertesanas?contact=saved");
  });
});

describe("server actions — zināmais parāds (P1/P2)", () => {
  it("SERVER_ACTIONS_KNOWN_DEBT_COUNT atbilst P1/P2 it.todo skaitam", () => {
    expect(SERVER_ACTIONS_KNOWN_DEBT_COUNT).toBe(1);
  });

  it.todo("lēmums Claude/Nils SA-02: next.config experimental.serverActions.allowedOrigins (šodien Next same-origin noklusējums)");
});

describe("server actions — produkta lēmumi", () => {
  it.todo("lēmums Claude/Nils: vai staff lomām kadreiz jāļauj ātro vērtējumu server actions (šodien tikai getAdminSession)");
});