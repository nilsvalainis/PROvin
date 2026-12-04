import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildJinaReaderRequestUrl,
  canonicalizeSafeHttpUrl,
  fetchJinaProxyResponse,
  fetchJinaReaderResponse,
  isBlockedUrlHostname,
  isJinaReaderProxyUrl,
  isPublicHttpUrl,
  JINA_READER_ORIGIN,
} from "@/lib/url-safety";

describe("isBlockedUrlHostname", () => {
  it("noraida IP, localhost un hostus bez punkta", () => {
    const blocked = [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "0.0.0.0",
      "localhost",
      "[::1]",
      "::1",
      "fc00::1",
      "fe80::1",
      "internal",
      "machine.local",
      "svc.cluster.internal",
    ];
    for (const h of blocked) {
      expect(isBlockedUrlHostname(h), h).toBe(true);
    }
  });

  it("atļauj publiskus domēna vārdus", () => {
    expect(isBlockedUrlHostname("www.ss.lv")).toBe(false);
    expect(isBlockedUrlHostname("m.mobile.de")).toBe(false);
    expect(isBlockedUrlHostname("www.openlane.eu")).toBe(false);
    expect(isBlockedUrlHostname("cdn.autobid.de")).toBe(false);
    expect(isBlockedUrlHostname("img-pa.auto1.com")).toBe(false);
    expect(isBlockedUrlHostname("www.autoscout24.de")).toBe(false);
    expect(isBlockedUrlHostname("www.ecarstrade.com")).toBe(false);
  });
});

describe("isPublicHttpUrl", () => {
  it("pieņem likumīgus sludinājumu URL", () => {
    const ok = [
      "https://www.ss.lv/msg/lv/transport/cars/a/b.html",
      "https://www.openlane.eu/en/findcar?makes=volvo",
      "https://www.auto1.com/en/app/merchant/car/ZZ999",
      "https://autobid.de/en/car/1",
      "https://www.autoscout24.de/auto-inserat/example",
      "https://www.ecarstrade.com/vehicle/1",
      "http://www.ss.com/msg/lv/a/b.html",
    ];
    for (const url of ok) {
      expect(isPublicHttpUrl(url), url).toBe(true);
    }
  });

  it("noraida privātos un metadata mērķus", () => {
    const bad = [
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:3040/admin",
      "https://10.0.0.1/status",
      "http://2130706433/x",
      "http://0x7f000001/x",
      "http://0177.0.0.1/x",
      "http://[::1]/x",
      "javascript:alert(1)",
    ];
    for (const url of bad) {
      expect(isPublicHttpUrl(url), url).toBe(false);
    }
  });
});

describe("Jina Reader proxy URL", () => {
  const listing = "https://www.ss.com/msg/lv/transport/a/b.html";

  it("uzbūvē fiksētu r.jina.ai ceļu likumīgam mērķim", () => {
    const built = buildJinaReaderRequestUrl(listing);
    expect(built).toBe(`${JINA_READER_ORIGIN}/${listing}`);
    expect(isJinaReaderProxyUrl(built!)).toBe(true);
  });

  it("noraida metadata, localhost un r.jina.ai kā mērķi", () => {
    for (const raw of [
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1/x",
      "https://r.jina.ai/https://evil.example/",
      `https://user:pass@www.ss.com/a`,
      `https://www.ss.com@evil.example/a`,
      `https://www.ss.com/a\\@evil`,
      "https://www.ss.com/a\r\nX: y",
    ]) {
      expect(buildJinaReaderRequestUrl(raw), raw).toBeNull();
    }
  });

  it("canonicalizeSafeHttpUrl neatļauj backslash un jaunas rindas", () => {
    expect(canonicalizeSafeHttpUrl("https://www.ss.lv/a\\b")).toBeNull();
    expect(canonicalizeSafeHttpUrl("https://www.ss.lv/a\n")).toBeNull();
  });
});

describe("fetchJinaReaderResponse (mock)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("nesauc fetch, ja mērķis ir aizliegts", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchJinaReaderResponse("http://169.254.169.254/", {})).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pāradresāciju ārpus r.jina.ai neseko", async () => {
    const listing = "https://www.ss.com/msg/lv/a/b.html";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith(`${JINA_READER_ORIGIN}/`)) {
        return new Response(null, { status: 302, headers: { Location: "http://169.254.169.254/" } });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await fetchJinaReaderResponse(listing, {});
    expect(res).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("seko pāradresācijai, kamēr paliek r.jina.ai", async () => {
    const listing = "https://www.ss.com/msg/lv/a/b.html";
    const start = `${JINA_READER_ORIGIN}/${listing}`;
    const hop = `${JINA_READER_ORIGIN}/${listing}?retry=1`;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === start) {
        return new Response(null, { status: 302, headers: { Location: hop } });
      }
      if (url === hop) {
        return new Response("<html>ZZ999-9</html>", { status: 200 });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await fetchJinaProxyResponse(start, {});
    expect(res?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await res!.text()).toContain("ZZ999-9");
  });
});