import { afterEach, describe, expect, it, vi } from "vitest";
import { PublicUrlError, fetchPublicUrl, isPrivateIpAddress, isPublicHttpUrl } from "@/lib/public-url-fetch";

const publicLookup = async () => [{ address: "93.184.216.34" }];

describe("isPublicHttpUrl", () => {
  it("pieņem parastas sludinājumu saites", () => {
    for (const u of ["https://www.ss.lv/msg/lv/a.html", "http://autoplius.lt/x?id=1", "https://www.mobile.de:443/a"]) {
      expect(isPublicHttpUrl(u), u).toBe(true);
    }
  });

  it("noraida iekšējas adreses un IP visos pierakstos", () => {
    for (const u of [
      "http://127.0.0.1/a",
      "http://127.1/a",
      "http://2130706433/a",
      "http://0x7f.0.0.1/a",
      "http://169.254.169.254/latest/meta-data",
      "http://8.8.8.8/a",
      "http://[::1]/a",
      "http://[::ffff:127.0.0.1]/a",
      "http://localhost/a",
      "http://a.localhost/a",
      "http://svc.internal/a",
      "http://svc.internal./a",
      "http://nas.local/a",
      "http://intranet/a",
      "https://user:pw@example.com/a",
      "https://ss.lv:8443/a",
      "ftp://ss.lv/a",
      "file:///etc/passwd",
      "nav saite",
    ]) {
      expect(isPublicHttpUrl(u), u).toBe(false);
    }
  });
});

describe("isPrivateIpAddress", () => {
  it("privātie un rezervētie diapazoni", () => {
    for (const ip of ["10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "100.64.0.1", "127.0.0.1", "0.0.0.0", "169.254.1.1", "198.18.0.1", "224.0.0.1", "::1", "::", "fc00::1", "fd12::1", "fe80::1", "::ffff:10.0.0.1", "::ffff:a00:1", "64:ff9b::a00:1"]) {
      expect(isPrivateIpAddress(ip), ip).toBe(true);
    }
    for (const ip of ["93.184.216.34", "172.32.0.1", "100.128.0.1", "2606:2800:220:1::1", "::ffff:8.8.8.8"]) {
      expect(isPrivateIpAddress(ip), ip).toBe(false);
    }
  });
});

describe("fetchPublicUrl", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("seko publiskai pāradresācijai", async () => {
    const f = vi.fn(async (u: string) =>
      u.endsWith("/a") ? new Response(null, { status: 302, headers: { location: "/b" } }) : new Response("ok", { status: 200 }),
    );
    vi.stubGlobal("fetch", f);
    const res = await fetchPublicUrl("https://ss.lv/a", {}, { lookup: publicLookup });
    expect(await res.text()).toBe("ok");
    expect(f.mock.calls.map((c) => c[0])).toEqual(["https://ss.lv/a", "https://ss.lv/b"]);
  });

  it("pāradresāciju uz iekšēju adresi neizpilda", async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/x" } }));
    vi.stubGlobal("fetch", f);
    await expect(fetchPublicUrl("https://ss.lv/a", {}, { lookup: publicLookup })).rejects.toBeInstanceOf(PublicUrlError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("publisks vārds, kas DNS ved uz privātu IP, netiek atvērts", async () => {
    const f = vi.fn(async () => new Response("x"));
    vi.stubGlobal("fetch", f);
    const lookup = async () => [{ address: "93.184.216.34" }, { address: "10.0.0.5" }];
    await expect(fetchPublicUrl("https://rebind.example/a", {}, { lookup })).rejects.toBeInstanceOf(PublicUrlError);
    expect(f).not.toHaveBeenCalled();
  });

  it("papildu nosacījumu pārbauda arī pēc pāradresācijas, un ķēde ir ierobežota", async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: "https://cits.example/x" } }));
    vi.stubGlobal("fetch", f);
    const allow = (u: string) => new URL(u).hostname === "img.example";
    await expect(fetchPublicUrl("https://img.example/a", {}, { lookup: publicLookup, allow })).rejects.toThrow(/not_public/);
    await expect(fetchPublicUrl("https://img.example/a", {}, { lookup: publicLookup, maxRedirects: 2 })).rejects.toThrow(/redirects/);
  });

  it("DNS, kas neatbild, izsaucēju neaiztur un adresi neatver", async () => {
    vi.useFakeTimers();
    try {
      const f = vi.fn(async () => new Response("x"));
      vi.stubGlobal("fetch", f);
      const done = fetchPublicUrl("https://ss.lv/a", {}, { lookup: () => new Promise(() => undefined) }).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(3_100);
      expect(await done).toBeInstanceOf(PublicUrlError);
      expect(f).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
