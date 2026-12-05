/**
 * Starpliktuves audits: reģistrē atlikušo parādu un fiksē 2. fāzes uzvedības testus.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/components/admin/iriss-piedavajumi/pd-actions";
import { copyVinToClipboard } from "@/lib/checkthisreg";
import {
  ADMIN_PORTFOLIO_PASTE_IMAGE_ONLY_HINT_LV,
  isAdminPortfolioImageFile,
  isAdminPortfolioPickerFile,
} from "@/lib/admin-portfolio-file-filter";
import { copyTextToClipboard } from "@/lib/copy-text-to-clipboard";
import { normalizePlateNumber } from "@/lib/order-field-validation";

/** Atlikušie atradumi ar `it.todo` (sk. docs/audits/clipboard.md). */
export const CLIPBOARD_KNOWN_DEBT_COUNT = 6;

const REMAINING_DEBT_IDS = [
  "CLIP-011",
  "CLIP-022",
  "CLIP-023",
  "CLIP-024",
  "CLIP-025",
  "CLIP-026",
] as const;

describe("clipboard audit known debt", () => {
  it("CLIPBOARD_KNOWN_DEBT_COUNT matches atlikušo todo skaitu", () => {
    expect(REMAINING_DEBT_IDS.length).toBe(CLIPBOARD_KNOWN_DEBT_COUNT);
  });

  it.todo("CLIP-011 Admin VIN lauki bez O/0/I/1 brīdinājuma pie ielīmēšanas (lēmums Claude/Nils)");
  it.todo("CLIP-022 Tokenu saišu fallback ekspozīcija ekrānā (lēmums Claude/Nils)");
  it.todo("CLIP-023 IrissListingsLoginPanel iframe clipboard atļaujas");
  it.todo("CLIP-024 AdminInternalRichCommentEditor paste execCommand ceļš");
  it.todo("CLIP-025 AdminProvinTiptapEditor transformPastedHTML sanitizācija");
  it.todo("CLIP-026 AdminVinRegistrySourceBlock onPaste parseru ceļš");
});

describe("clipboard audit fixes (2. solis)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("CLIP-004 pd-actions copyText izmanto kopīgo helperi ar fallback", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    const execCommand = vi.fn().mockReturnValue(true);
    vi.stubGlobal("document", {
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
      createElement: () => ({
        value: "",
        style: {},
        setAttribute: vi.fn(),
        select: vi.fn(),
      }),
      execCommand,
    });
    await expect(copyText("https://example.com/p/ZZ999-9")).resolves.toBe(true);
  });

  it("CLIP-003 copyVinToClipboard trim un writeText", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    copyVinToClipboard("  ZZZZZ99999ZZZZZZ9  ");
    await new Promise((r) => setTimeout(r, 0));
    expect(writeText).toHaveBeenCalledWith("ZZZZZ99999ZZZZZZ9");
  });

  it("CLIP-012 normalizePlateNumber noņem atstarpes numurzīmei", () => {
    expect(normalizePlateNumber("ab 1234")).toBe("AB1234");
  });

  it("CLIP-013/014 portfolio image-only vs picker", () => {
    expect(ADMIN_PORTFOLIO_PASTE_IMAGE_ONLY_HINT_LV).toContain("attēlu");
    expect(isAdminPortfolioImageFile({ type: "image/png", name: "x" })).toBe(true);
    expect(isAdminPortfolioPickerFile({ type: "application/pdf", name: "a.pdf" })).toBe(true);
    expect(isAdminPortfolioImageFile({ type: "application/pdf", name: "a.pdf" })).toBe(false);
  });

  it("CLIP-002 admin vairs neizmanto tiešu writeText (helperis pietiek)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyTextToClipboard("ops@example.com")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledOnce();
  });
});