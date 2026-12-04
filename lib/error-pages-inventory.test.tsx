import { existsSync, readFileSync } from "node:fs";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import enMisc from "@/messages/en/misc.json";
import lvMisc from "@/messages/lv/misc.json";
import ruMisc from "@/messages/ru/misc.json";
import { renderHtml, renderText } from "@/lib/test-render";
import AdminOrderNotFound from "@/app/admin/(dashboard)/orders/[sessionId]/not-found";
import LocaleNotFound from "@/app/[locale]/not-found";
import LocaleError from "@/app/[locale]/error";
import AdminError from "@/app/admin/error";
import AdminNotFound from "@/app/admin/not-found";
import IrissAdminError from "@/app/admin/iriss/error";
import IrissAdminNotFound from "@/app/admin/iriss/not-found";
import GlobalError from "@/app/global-error";
import { AdminOrderWorkspaceErrorBoundary } from "@/components/admin/AdminOrderWorkspaceErrorBoundary";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/blog/BlogPageShell", () => ({
  BlogPageShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/Footer", () => ({
  Footer: () => <footer>Footer</footer>,
}));

const STACK_OR_INTERNAL_RE =
  /at\s+\S+\s+\(|Error:\s|\.tsx:|\.ts:|node_modules|digest\s*:|NEXT_PUBLIC_|ADMIN_SECRET|stack/i;

const ERROR_PAGE_SOURCES = [
  "app/[locale]/error.tsx",
  "app/admin/error.tsx",
  "app/admin/iriss/error.tsx",
  "app/global-error.tsx",
  "app/admin/not-found.tsx",
  "app/admin/iriss/not-found.tsx",
];

function miscMessages(locale: "lv" | "en" | "ru") {
  if (locale === "en") return enMisc;
  if (locale === "ru") return ruMisc;
  return lvMisc;
}

describe("kļūdu lapu inventārs", () => {
  it.each([
    "app/[locale]/error.tsx",
    "app/admin/error.tsx",
    "app/admin/iriss/error.tsx",
    "app/global-error.tsx",
    "app/admin/not-found.tsx",
    "app/admin/iriss/not-found.tsx",
  ])("%s eksistē", (rel) => {
    expect(existsSync(rel)).toBe(true);
  });

  it("esošās un jaunās kļūdu lapas nerāda error.message avotā", () => {
    const existing = ["app/[locale]/not-found.tsx", "app/admin/(dashboard)/orders/[sessionId]/not-found.tsx"];
    for (const rel of [...existing, ...ERROR_PAGE_SOURCES]) {
      const src = readFileSync(rel, "utf8");
      expect(src, rel).not.toMatch(/error\.message/);
      expect(src, rel).not.toMatch(/componentStack/);
    }
  });
});

describe("publiskā locale not-found (uzvedība)", () => {
  it.each([
    ["lv", lvMisc.Misc.notFoundHeading],
    ["en", enMisc.Misc.notFoundHeading],
    ["ru", ruMisc.Misc.notFoundHeading],
  ] as const)("valoda %s: virsraksts no tulkojumiem, bez tehniskām noplūdēm", (locale, heading) => {
    const text = renderText(
      <NextIntlClientProvider locale={locale} messages={miscMessages(locale)}>
        <LocaleNotFound />
      </NextIntlClientProvider>,
    );
    expect(text).toContain(heading);
    expect(text).not.toMatch(STACK_OR_INTERNAL_RE);
    expect(text).toContain("404");
  });
});

describe("publiskā locale error (uzvedība)", () => {
  it.each([
    ["lv", lvMisc.Misc.errorHeading],
    ["en", enMisc.Misc.errorHeading],
    ["ru", ruMisc.Misc.errorHeading],
  ] as const)("valoda %s: vispārīgs teksts, reset un digest, bez message", (locale, heading) => {
    const err = Object.assign(new Error("SecretLeak"), { digest: "digest_abc123" });
    const text = renderText(
      <NextIntlClientProvider locale={locale} messages={miscMessages(locale)}>
        <LocaleError error={err} reset={() => undefined} />
      </NextIntlClientProvider>,
    );
    expect(text).toContain(heading);
    expect(text).toContain("digest_abc123");
    expect(text).not.toContain("SecretLeak");
    expect(text).not.toMatch(STACK_OR_INTERNAL_RE);
  });
});

describe("admin order not-found", () => {
  it("teksts latviski, bez stack", () => {
    const text = renderText(<AdminOrderNotFound />);
    expect(text).toContain("Pasūtījums nav atrasts");
    expect(text).toContain("Atpakaļ uz sarakstu");
    expect(text).not.toMatch(STACK_OR_INTERNAL_RE);
  });
});

describe("admin kopējais not-found", () => {
  it("teksts latviski, bez stack", () => {
    const text = renderText(<AdminNotFound />);
    expect(text).toContain("Lapa nav atrasta");
    expect(text).toContain("Atpakaļ uz sarakstu");
    expect(text).not.toMatch(STACK_OR_INTERNAL_RE);
  });
});

describe("IRISS admin not-found", () => {
  it("teksts latviski, bez stack", () => {
    const text = renderText(<IrissAdminNotFound />);
    expect(text).toContain("Lapa nav atrasta");
    expect(text).toContain("Atpakaļ uz IRISS");
    expect(text).not.toMatch(STACK_OR_INTERNAL_RE);
  });
});

describe("admin error lapas", () => {
  it("admin error: reset, digest, bez message", () => {
    const err = Object.assign(new Error("AdminSecret"), { digest: "d_admin_1" });
    const text = renderText(<AdminError error={err} reset={() => undefined} />);
    expect(text).toContain("Kaut kas nogāja greizi");
    expect(text).toContain("Mēģināt vēlreiz");
    expect(text).toContain("d_admin_1");
    expect(text).not.toContain("AdminSecret");
  });

  it("IRISS admin error: reset, digest, bez message", () => {
    const err = Object.assign(new Error("IrissSecret"), { digest: "d_iriss_1" });
    const text = renderText(<IrissAdminError error={err} reset={() => undefined} />);
    expect(text).toContain("IRISS");
    expect(text).toContain("d_iriss_1");
    expect(text).not.toContain("IrissSecret");
  });
});

describe("globālā avārijas lapa", () => {
  it("html ar lang, reset un digest, bez message", () => {
    const err = Object.assign(new Error("RootSecret"), { digest: "d_root_9" });
    const html = renderHtml(<GlobalError error={err} reset={() => undefined} />);
    expect(html).toMatch(/<html[^>]*\slang="lv"/);
    const text = renderText(<GlobalError error={err} reset={() => undefined} />);
    expect(text).toContain("d_root_9");
    expect(text).toContain("Mēģināt vēlreiz");
    expect(text).not.toContain("RootSecret");
  });
});

describe("admin darba zonas kļūdas UI", () => {
  const prevNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    vi.stubEnv("NODE_ENV", prevNodeEnv ?? "test");
  });

  it("produkcijā boundary nerāda error.message operatoram", () => {
    vi.stubEnv("NODE_ENV", "production");
    const err = Object.assign(new Error("BoomSecretDetail"), { digest: "ws_digest" });
    const boundary = new AdminOrderWorkspaceErrorBoundary({ sessionId: "cs_test_zz999", children: null });
    boundary.state = AdminOrderWorkspaceErrorBoundary.getDerivedStateFromError(err);
    const text = renderText(boundary.render() as ReactElement);
    expect(text).not.toContain("BoomSecretDetail");
    expect(text).toContain("ws_digest");
    expect(text).toContain("Neizdevās ielādēt pasūtījuma darba zonu");
  });

  it("development režīmā boundary rāda error.message", () => {
    vi.stubEnv("NODE_ENV", "development");
    const err = new Error("BoomSecretDetail");
    const boundary = new AdminOrderWorkspaceErrorBoundary({ sessionId: "cs_test_zz999", children: null });
    boundary.state = AdminOrderWorkspaceErrorBoundary.getDerivedStateFromError(err);
    const text = renderText(boundary.render() as ReactElement);
    expect(text).toContain("BoomSecretDetail");
  });
});