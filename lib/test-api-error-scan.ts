import { existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";

/** Visi app/api route.ts faili (bez produkcijas izmaiņām, tikai testu skenēšanai). */
export function listAppApiRouteFiles(): string[] {
  const out = execSync("find app/api -name route.ts", { encoding: "utf8" }).trim();
  return out ? out.split("\n").sort() : [];
}

export type ApiErrorDebtKind = "no-error-field" | "429-no-retry-after" | "html-or-text-error";

export type ApiErrorDebtId = `${string}:L${number}:${ApiErrorDebtKind}`;

const ERROR_STATUS_RE = /status:\s*(4\d{2}|5\d{2})/;

/**
 * Vienkārša, stabilā rinda-pēc-rindas heuristika JSON atbildēm route.ts avotā.
 * Jaunus trūkumus atklāj tests pret KNOWN_API_ERROR_JSON_DEBT skaitu.
 */
export function scanApiRouteErrorDebts(relPath: string): ApiErrorDebtId[] {
  if (!existsSync(relPath)) return [];
  const lines = readFileSync(relPath, "utf8").split("\n");
  const debts: ApiErrorDebtId[] = [];

  for (let i = 0; i < lines.length; i++) {
    const inline429 = /,\s*429\s*\)/.test(lines[i]);
    const statusMatch = lines[i].match(ERROR_STATUS_RE);
    if (!statusMatch && !inline429) continue;
    const status = inline429 ? 429 : Number(statusMatch![1]);
    const block = lines.slice(Math.max(0, i - 14), Math.min(lines.length, i + 4)).join("\n");

    const plainText =
      /return\s+new\s+NextResponse\(\s*["'`]/.test(block) &&
      !/NextResponse\.json/.test(block.slice(0, block.lastIndexOf("return new NextResponse")));
    const htmlBody = /buildInvoiceUnauthorizedHtml|text\/html/i.test(block);

    if ((plainText || htmlBody) && status >= 400) {
      debts.push(`${relPath}:L${i + 1}:html-or-text-error`);
      continue;
    }

    const hasErrorField =
      /\berror\s*:/.test(block) ||
      /\{[^}]*\berror\b/.test(block) ||
      /badRequest\s*\(/.test(block);

    if (!hasErrorField) {
      debts.push(`${relPath}:L${i + 1}:no-error-field`);
    }

    if (status === 429 && !/Retry-After/i.test(block)) {
      debts.push(`${relPath}:L${i + 1}:429-no-retry-after`);
    }
  }

  return debts;
}

export function scanAllApiRouteErrorDebts(): ApiErrorDebtId[] {
  const all: ApiErrorDebtId[] = [];
  for (const f of listAppApiRouteFiles()) {
    all.push(...scanApiRouteErrorDebts(f));
  }
  return [...new Set(all)].sort();
}

/** Saskaņots ar `scanApiRouteErrorDebts` 2026-12-04; skaits nedrīkst pieaugt bez apzināta atjauninājuma. */
export const KNOWN_API_ERROR_JSON_DEBT_COUNT = 28;

export const KNOWN_API_ERROR_JSON_DEBT: readonly ApiErrorDebtId[] = [
  "app/api/ad-visit/route.ts:L17:no-error-field",
  "app/api/ad-visit/route.ts:L23:no-error-field",
  "app/api/ad-visit/route.ts:L26:no-error-field",
  "app/api/ad-visit/route.ts:L31:no-error-field",
  "app/api/admin/report-pdf/upload/route.ts:L47:html-or-text-error",
  "app/api/admin/iriss-logistics/maps-config/route.ts:L28:429-no-retry-after",
  "app/api/admin/iriss-logistics/maps-config/route.ts:L28:no-error-field",
  "app/api/admin/iriss-piedavajumi/cars/route.ts:L16:no-error-field",
  "app/api/admin/iriss-piedavajumi/cars/route.ts:L23:no-error-field",
  "app/api/admin/login/google/callback/route.ts:L42:html-or-text-error",
  "app/api/admin/login/google/callback/route.ts:L58:html-or-text-error",
  "app/api/admin/login/google/route.ts:L21:html-or-text-error",
  "app/api/admin/login/google/route.ts:L27:html-or-text-error",
  "app/api/admin/login/route.ts:L165:429-no-retry-after",
  "app/api/b2b-demo/bootstrap/route.ts:L15:429-no-retry-after",
  "app/api/blog-comments/route.ts:L30:429-no-retry-after",
  "app/api/business-link/checkout/route.ts:L57:429-no-retry-after",
  "app/api/checkout/upsell/route.ts:L94:429-no-retry-after",
  "app/api/client-link/checkout/route.ts:L50:429-no-retry-after",
  "app/api/invoice/download/route.ts:L54:html-or-text-error",
  "app/api/iriss-offer-link/respond/route.ts:L26:no-error-field",
  "app/api/iriss-piedavajums/respond/route.ts:L27:no-error-field",
  "app/api/iriss-piedavajums/respond/route.ts:L51:429-no-retry-after",
  "app/api/iriss-piedavajums/respond/route.ts:L68:429-no-retry-after",
  "app/api/iriss-piedavajums/respond/route.ts:L83:429-no-retry-after",
  "app/api/izvele/[token]/foto/[n]/route.ts:L16:no-error-field",
  "app/api/izvele/[token]/foto/[n]/route.ts:L19:429-no-retry-after",
  "app/api/izvele/[token]/foto/[n]/route.ts:L19:no-error-field",
].sort() as ApiErrorDebtId[];

export function unknownApiErrorDebts(found: readonly ApiErrorDebtId[]): ApiErrorDebtId[] {
  const known = new Set(KNOWN_API_ERROR_JSON_DEBT);
  return found.filter((id) => !known.has(id));
}