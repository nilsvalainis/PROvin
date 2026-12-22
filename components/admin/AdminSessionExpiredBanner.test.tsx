import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminSessionExpiredNotice } from "@/components/admin/AdminSessionExpiredBanner";
import { installAdminSessionWatch, isAdminSessionExpired, setAdminSessionExpired, subscribeAdminSession } from "@/lib/admin-session-expired";
import { renderHtml, renderText } from "@/lib/test-render";

const ORIGIN = "https://www.provin.lv";
/** Atbildes kopiju palīgs lasa fonā. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
};
const untilExpired = () => vi.waitFor(() => expect(isAdminSessionExpired()).toBe(true));

function host(respond: (url: string) => Response) {
  const original = vi.fn(async (input: RequestInfo | URL) => respond(String(input)));
  const h = { fetch: original as unknown as typeof fetch, location: { origin: ORIGIN } };
  installAdminSessionWatch(h);
  return { h, original };
}
const json = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status });

beforeEach(() => setAdminSessionExpired(false));

describe("admin sesijas uzraudzība", () => {
  it("401 «unauthorized» ieslēdz joslu, izsaucējs saņem neskartu atbildi, nākamā veiksmīgā izslēdz", async () => {
    let status = 401;
    const { h } = host(() => (status === 401 ? json(401, "Unauthorized") : json(200)));
    const seen = vi.fn();
    const off = subscribeAdminSession(seen);
    const res = await h.fetch("/api/admin/order-draft", { method: "PATCH", body: "{}" });
    expect(await res.json()).toEqual({ error: "Unauthorized" });
    await untilExpired();
    status = 200;
    await h.fetch(`${ORIGIN}/api/admin/order-draft`);
    expect(isAdminSessionExpired()).toBe(false);
    expect(seen).toHaveBeenCalledTimes(2);
    off();
  });

  it("agrāk sākts izsaukums, kas pabeidzas vēlāk, joslu neizslēdz", async () => {
    let finish = (_r: Response) => {};
    const slow = new Promise<Response>((r) => (finish = r));
    const h = { fetch: (async (u: string) => (u.endsWith("scan") ? slow : json(401, "unauthorized"))) as typeof fetch, location: { origin: ORIGIN } };
    installAdminSessionWatch(h);
    const scan = h.fetch("/api/admin/scan");
    await h.fetch("/api/admin/x");
    await untilExpired();
    finish(json(200));
    await scan;
    expect(isAdminSessionExpired()).toBe(true);
  });

  it.each([
    ["nepareiza parole", "/api/admin/login", json(401, "Nepareizs lietotājvārds vai parole")],
    ["trešās puses 401", "/api/admin/asv", json(401, "unauthorized_upstream")],
    ["nav tiesību", "/api/admin/orders", json(403, "forbidden")],
    ["cita vietne", "https://api.example.com/api/admin/x", json(401, "unauthorized")],
    ["B2B partneris", "/api/partner/me", json(401, "unauthorized")],
    ["ne-JSON", "/api/admin/x", new Response("x", { status: 401 })],
  ])("nav beigusies sesija: %s", async (_name, url, res) => {
    const { h } = host(() => res);
    expect((await h.fetch(url)).status).toBe(res.status);
    await settle();
    expect(isAdminSessionExpired()).toBe(false);
  });

  it("ietin vienreiz un nodod argumentus un kļūdas tālāk", async () => {
    const { h, original } = host(() => json(200));
    const once = h.fetch;
    installAdminSessionWatch(h);
    expect(h.fetch).toBe(once);
    const init = { method: "POST", keepalive: true };
    await h.fetch("/api/admin/x", init);
    expect(original).toHaveBeenCalledExactlyOnceWith("/api/admin/x", init);
    original.mockRejectedValueOnce(new TypeError("network"));
    await expect(h.fetch("/api/admin/x")).rejects.toThrow("network");
  });
});

describe("josla", () => {
  it("skaidrs teksts un saite uz pieslēgšanos jaunā cilnē (šī lapa paliek)", () => {
    expect(renderText(<AdminSessionExpiredNotice />)).toContain("Admin sesija beigusies");
    expect(renderText(<AdminSessionExpiredNotice />)).toContain("Ievadītais šajā lapā paliek");
    expect(renderHtml(<AdminSessionExpiredNotice />)).toMatch(/<a href="\/admin\/login" target="_blank"/);
  });
});
