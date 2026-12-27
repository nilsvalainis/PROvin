/**
 * 24.12: visu IRISS pasūtījumu lejupielāde un Google kontaktu masveida aizpilde - tikai administrators.
 * Darbinieks ar sadaļu «pasutijumi» saņem 403 un pogas neredz.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { ReactNode } from "react";

type Actor = null | { kind: "admin" } | { kind: "staff"; user: { id: string; sections: string[] } };
const state = vi.hoisted(() => ({ actor: null as Actor, exportCalls: 0, backfillReads: 0 }));

vi.mock("@/lib/staff-auth", () => {
  const forbid = (a: Actor) =>
    a ? NextResponse.json({ error: "forbidden" }, { status: 403 }) : NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return {
    requireAdminOnlyApi: async () => (state.actor?.kind === "admin" ? { ok: true, actor: state.actor } : { ok: false, response: forbid(state.actor) }),
    requireIrissSectionApi: async () =>
      state.actor ? { ok: true, actor: state.actor } : { ok: false, response: forbid(state.actor) },
  };
});
vi.mock("@/lib/admin-iriss-pasutijumi-backup", () => ({
  irissOrdersBackupFilename: () => "x.json",
  buildIrissOrdersBackupJsonString: async () => {
    state.exportCalls += 1;
    return "{}";
  },
  buildIrissOrdersBackupZipBuffer: async () => Buffer.from("z"),
  buildIrissPasutijumiListPdfBuffer: async () => new Uint8Array([1]),
}));
vi.mock("@/lib/google-contacts", () => ({
  readGoogleContactsConfig: () => null,
  getGoogleContactsAccessToken: async () => null,
  emptyGoogleContactDirectoryCache: () => ({}),
  findExistingGoogleContact: async () => null,
  linkGoogleContactForOrder: async () => ({ status: "skipped" }),
}));
vi.mock("@/lib/iriss-pasutijumi-store", () => ({
  isIrissPasutijumiStoreEnabled: () => true,
  listIrissPasutijumi: async () => {
    state.backfillReads += 1;
    return [];
  },
  readIrissPasutijums: async () => null,
  writeIrissPasutijums: async () => ({ ok: true }),
}));

const staff: Actor = { kind: "staff", user: { id: "u1", sections: ["pasutijumi"] } };

describe("IRISS eksports un Google kontaktu aizpilde - API", () => {
  beforeEach(() => {
    state.exportCalls = 0;
    state.backfillReads = 0;
  });

  it("eksports: darbinieks 403 (dati netiek būvēti), bez sesijas 401, admins 200", async () => {
    const { GET } = await import("./export/route");
    const url = "https://www.provin.lv/api/admin/iriss-pasutijumi/export?format=json";
    state.actor = staff;
    expect((await GET(new Request(url))).status).toBe(403);
    state.actor = null;
    expect((await GET(new Request(url))).status).toBe(401);
    expect(state.exportCalls).toBe(0);
    state.actor = { kind: "admin" };
    expect((await GET(new Request(url))).status).toBe(200);
    expect(state.exportCalls).toBe(1);
  });

  it("Google kontaktu aizpilde: darbinieks 403 (krātuve netiek lasīta), admins tiek tālāk", async () => {
    const { POST } = await import("./google-contacts-backfill/route");
    const url = "https://www.provin.lv/api/admin/iriss-pasutijumi/google-contacts-backfill?dryRun=1";
    state.actor = staff;
    expect((await POST(new Request(url, { method: "POST" }))).status).toBe(403);
    expect(state.backfillReads).toBe(0);
    state.actor = { kind: "admin" };
    const res = await POST(new Request(url, { method: "POST" }));
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(401);
  });
});

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/iriss/pasutijumi",
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/admin/IrissOverflowMenu", () => ({
  IrissOverflowMenu: ({ children }: { children: ReactNode }) => <div data-menu>{children}</div>,
  IrissOverflowLabel: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  IrissOverflowItem: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
// Pogas ir lapā «Darbības» (Sheet), kas serverī aizvērta - testā tās saturu rāda uzreiz.
vi.mock("@/components/admin/ios/ui", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/ios/ui")>()),
  Sheet: ({ children }: { children: ReactNode }) => <div data-sheet>{children}</div>,
}));
vi.mock("@/components/admin/AdminIrissOrdersExportButton", () => ({
  AdminIrissOrdersExportButton: () => <i data-testid="export-btn" />,
}));
vi.mock("@/components/admin/IrissGoogleContactsBackfillButton", () => ({
  IrissGoogleContactsBackfillButton: () => <i data-testid="backfill-btn" />,
}));

describe("IRISS pasūtījumu saraksts - pogas", () => {
  async function html(isAdmin?: boolean) {
    const { IrissPasutijumiListClient } = await import("@/components/admin/IrissPasutijumiListClient");
    const { renderHtml } = await import("@/lib/test-render");
    return renderHtml(<IrissPasutijumiListClient rows={[]} initialListOrder={null} {...(isAdmin === undefined ? {} : { isAdmin })} />);
  }

  it("darbinieks (un noklusējums) neredz eksporta un kontaktu pogas", async () => {
    for (const h of [await html(false), await html()]) {
      expect(h).not.toContain("export-btn");
      expect(h).not.toContain("backfill-btn");
    }
  });

  it("admins redz abas pogas", async () => {
    const h = await html(true);
    expect(h).toContain("export-btn");
    expect(h).toContain("backfill-btn");
  });
});
