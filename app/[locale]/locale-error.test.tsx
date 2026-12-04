import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { renderText } from "@/lib/test-render";
import deMisc from "@/messages/de/misc.json";
import enMisc from "@/messages/en/misc.json";
import lvMisc from "@/messages/lv/misc.json";
import ruMisc from "@/messages/ru/misc.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));

vi.mock("@/components/Footer", () => ({
  Footer: () => null,
}));

import LocaleError from "@/app/[locale]/error";

function withEn(children: ReactNode) {
  return (
    <NextIntlClientProvider locale="en" messages={enMisc}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("publiskā locale error lapa", () => {
  it("izmanto Misc error atslēgas un reset pogu", () => {
    const reset = vi.fn();
    const text = renderText(
      withEn(<LocaleError error={Object.assign(new Error("internal"), { digest: "d1" })} reset={reset} />),
    );
    expect(text).toContain(enMisc.Misc.errorHeading);
    expect(text).toContain(enMisc.Misc.errorRetry);
    expect(text).toContain("d1");
    expect(text).not.toContain("internal");
  });

  it("Misc error atslēgas ir visās valodās", () => {
    for (const misc of [lvMisc.Misc, enMisc.Misc, deMisc.Misc, ruMisc.Misc]) {
      expect(misc.errorHeading).toBeTruthy();
      expect(misc.errorLead).toBeTruthy();
      expect(misc.errorRetry).toBeTruthy();
      expect(misc.errorDigestLabel).toBeTruthy();
    }
  });
});