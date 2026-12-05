import { existsSync, readFileSync } from "node:fs";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import enMisc from "@/messages/en/misc.json";
import lvMisc from "@/messages/lv/misc.json";
import ruMisc from "@/messages/ru/misc.json";
import { renderText } from "@/lib/test-render";
import AdminOrderNotFound from "@/app/admin/(dashboard)/orders/[sessionId]/not-found";
import LocaleNotFound from "@/app/[locale]/not-found";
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

if (!existsSync("app/admin/not-found.tsx")) {
  it.todo("P2: trūkst app/admin/not-found.tsx (admin kopējais 404)");
}
if (!existsSync("app/admin/iriss/not-found.tsx")) {
  it.todo("P2: trūkst app/admin/iriss/not-found.tsx (IRISS sadaļas 404)");
}
if (!existsSync("app/[locale]/error.tsx")) {
  it.todo("P1: trūkst app/[locale]/error.tsx (publisks error boundary)");
}
if (!existsSync("app/admin/error.tsx")) {
  it.todo("P1: trūkst app/admin/error.tsx (admin error boundary)");
}
if (!existsSync("app/admin/iriss/error.tsx")) {
  it.todo("P1: trūkst app/admin/iriss/error.tsx (IRISS error boundary)");
}
if (!existsSync("app/global-error.tsx")) {
  it.todo("P1: trūkst app/global-error.tsx (globālā avārijas lapa)");
}

function miscMessages(locale: "lv" | "en" | "ru") {
  if (locale === "en") return enMisc;
  if (locale === "ru") return ruMisc;
  return lvMisc;
}

describe("kļūdu lapu inventārs", () => {
  it("publiskais app/[locale]/not-found.tsx eksistē", () => {
    expect(existsSync("app/[locale]/not-found.tsx")).toBe(true);
  });

  it("esošās not-found lapas nerāda error.message avotā", () => {
    const existing = ["app/[locale]/not-found.tsx", "app/admin/(dashboard)/orders/[sessionId]/not-found.tsx"];
    for (const rel of existing) {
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

describe("admin order not-found", () => {
  it("teksts latviski, bez stack", () => {
    const text = renderText(<AdminOrderNotFound />);
    expect(text).toContain("Pasūtījums nav atrasts");
    expect(text).toContain("Atpakaļ uz sarakstu");
    expect(text).not.toMatch(STACK_OR_INTERNAL_RE);
  });
});

describe("admin darba zonas kļūdas UI (known P1)", () => {
  it.todo("P1: AdminOrderWorkspaceErrorBoundary nedrīkst rādīt error.message operatoram (tikai digest/vispārīgs teksts)");

  it("šobrīd boundary iekļauj error.message (regresijas tests)", () => {
    const err = new Error("BoomSecretDetail");
    const boundary = new AdminOrderWorkspaceErrorBoundary({ sessionId: "cs_test_zz999", children: null });
    boundary.state = AdminOrderWorkspaceErrorBoundary.getDerivedStateFromError(err);
    const text = renderText(boundary.render() as ReactElement);
    expect(text).toContain("BoomSecretDetail");
  });
});