/** 22.12.2026: releju plūsmas neatkrīt no vienas nejaušas kļūmes (LTAB ķeksītis, AutoDNA lapa, e.csdd sesija). */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/relay/provin-ecsdd/lib/viss-sso.mjs", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  chooseSmartId: vi.fn(async () => true),
  collectSsoExtras: () => ({}),
  submitPersonalCode: vi.fn(async () => true),
  waitForSmartId: vi.fn(async () => ({ status: "redirected", codeSent: true })),
}));

import { settlePrecheckPage } from "@/relay/provin-autodna/lib/dna-flow.mjs";
import { createEcsddBrowser } from "@/relay/provin-ecsdd/lib/ecsdd-flow.mjs";
import { tickConsentBox } from "@/relay/provin-ltab/lib/ltab-flow.mjs";

describe("LTAB piekrišanas ķeksītis", () => {
  function page(ticksAfter: number, via: "box" | "label" = "box") {
    let clicks = 0;
    const hit = (kind: string) => {
      if (kind !== via) throw new Error("Clicking the checkbox did not change its state");
      clicks++;
      if (clicks < ticksAfter) throw new Error("Clicking the checkbox did not change its state");
    };
    return {
      locator: (sel: string) => {
        const label = sel.startsWith("label");
        const api = {
          first: () => api,
          isChecked: async () => clicks >= ticksAfter,
          check: async () => hit("box"),
          click: async () => (label ? hit("label") : undefined),
        };
        return api;
      },
    } as never;
  }
  const wait = vi.fn(async () => undefined);

  it("izdodas otrajā reizē vai caur etiķeti; ja nekad - false, ne izņēmums", async () => {
    expect(await tickConsentBox(page(1), "#vdar", { wait })).toBe(true);
    expect(await tickConsentBox(page(2), "#vdar", { wait })).toBe(true);
    expect(await tickConsentBox(page(1, "label"), "#vdar", { wait })).toBe(true);
    expect(await tickConsentBox(page(99), "#vdar", { wait })).toBe(false);
  });
});

describe("AutoDNA priekšpārbaudes lapa", () => {
  const run = (snaps: { pending: boolean; turnstile?: boolean }[], afterReload: { pending: boolean }) => {
    let reloads = 0;
    let i = 0;
    return settlePrecheckPage({
      read: async () => (reloads ? afterReload : snaps[Math.min(i++, snaps.length - 1)]!),
      wait: async () => undefined,
      reload: async () => {
        reloads++;
      },
      polls: 2,
      pollsAfterReload: 1,
    }).then((snap) => ({ snap, reloads }));
  };

  it("iestrēgušu lapu pārlādē vienu reizi; gatavu un Turnstile - ne", async () => {
    expect(await run([{ pending: true }], { pending: false })).toEqual({ snap: { pending: false }, reloads: 1 });
    expect(await run([{ pending: true }], { pending: true })).toEqual({ snap: { pending: true }, reloads: 1 });
    expect((await run([{ pending: true }, { pending: false }], { pending: true })).reloads).toBe(0);
    expect((await run([{ pending: true, turnstile: true }], { pending: false })).reloads).toBe(0);
  });
});

describe("e.csdd pieteikšanās: sesija pēc Smart-ID", () => {
  const SSO = "https://vpm.viss.gov.lv/sts";
  const HOME = "https://e.csdd.lv/";
  const pages = {
    code: { url: SSO, data: { text: "Personas kods", inputs: [{ label: "Personas kods", type: "text", id: "pk", visible: true }] } },
    waiting: { url: SSO, data: { text: "Pārbaudes kods Smart-ID 1234. Gaidām apstiprinājumu", inputs: [] } },
    out: { url: HOME, data: { text: "Autorizēties visām darbībām. Izvēlieties pieteikšanās veidu" } },
    in: { url: HOME, data: { text: "Mani dati", hasLogout: true } },
  } as const;

  /** `flows[n]` - lapas, ko redz pēc n-tās ieejas caur SSO adresi. */
  function browser(flows: (keyof typeof pages)[][]) {
    let entry = -1;
    let at = 0;
    const cur = () => pages[flows[entry]![Math.min(at, flows[entry]!.length - 1)]!];
    const page = {
      goto: async () => {
        entry = Math.min(entry + 1, flows.length - 1);
        at = 0;
      },
      url: () => cur().url,
      evaluate: async (fn: unknown) => {
        const first = String(fn).includes("personNames");
        if (!first) return {};
        const data = { accounts: [], personNames: [], buttons: [], links: [], inputs: [], path: "/", hasLogout: false, ...cur().data };
        at++;
        return data;
      },
      waitForLoadState: async () => undefined,
      close: async () => undefined,
      locator: () => ({ count: async () => 0, first: () => ({ isVisible: async () => false }) }),
    };
    return createEcsddBrowser({ getContext: async () => ({ newPage: async () => page }) as never, personalCode: "000000-00000", log: () => undefined });
  }

  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout"], shouldAdvanceTime: true, advanceTimeDelta: 1000 }));

  it("nav ielogots pēc koda -> vienreiz ieiet caur SSO vēlreiz un ielogojas", async () => {
    await expect(browser([["code", "waiting", "out"], ["in"]]).login({ onCode: async () => undefined })).resolves.toBeUndefined();
  });

  it("arī pēc atkārtotas ieejas nav ielogots vai prasa jaunu kodu -> login_not_kept", async () => {
    await expect(browser([["code", "waiting", "out"], ["out"]]).login({ onCode: async () => undefined })).rejects.toMatchObject({ code: "login_not_kept" });
    await expect(browser([["code", "waiting", "out"], ["code"]]).login({ onCode: async () => undefined })).rejects.toMatchObject({ code: "login_not_kept" });
  });
});
