import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOST_WORK_KNOWN_DEBT, LOST_WORK_KNOWN_DEBT_COUNT } from "@/lib/lost-work-known-debt";

const ROOT = join(import.meta.dirname, "..");

/** Route / server palīgi, kurus serverless kontekstā parasti nedrīkst izsaukt bez await vai after(). */
const SERVERLESS_SEND_HELPERS = [
  "sendAdminPush",
  "saveOrderDocumentToDropboxSafe",
  "ensureOrderDropboxFolderSafe",
  "ensureWaybillRequestInDropbox",
  "trySendDealerDataOperatorEmail",
  "trySendUnpaidOrderReminderEmail",
  "trySendReviewAskEmail",
  "sendPaymentConfirmationEmail",
  "sendB2bWalletTopupInvoiceEmail",
  "notifyAdminEmail",
  "notifyAdminTelegram",
  "recordAuditSendOnServer",
  "appendStaffAudit",
] as const;

/** Faili, kur statiski meklējam acīmredzamas floating promises (paplašināt, kad audita apjoms aug). */
const WATCHED_ROUTE_FILES = [
  "app/api/ecsdd/pdf-inbox/route.ts",
  "app/api/webhooks/stripe/route.ts",
  "app/api/operator-order/route.ts",
  "app/api/admin/dealer-data/send-pdf/route.ts",
  "app/api/admin/manual-orders/route.ts",
  "app/api/iriss/aivars/waybill-requests/[id]/result/route.ts",
] as const;

function readRepoFile(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

/** Vienas rindas heuristika: izsaukums uz palīgu bez await / after / void (tīšs void reģistrē parādā). */
function lineHasUnawaitedHelperCall(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("*")) return false;
  if (/\bawait\s+/.test(line)) return false;
  if (/\bafter\s*\(/.test(line)) return false;
  if (/\bvoid\s+/.test(line)) return false;
  // Atgriež Promise izsaucējam (piem. Stripe charge handler `push: (msg) => sendAdminPush(msg)`).
  if (/=>\s*sendAdminPush\s*\(/.test(line)) return false;
  return SERVERLESS_SEND_HELPERS.some((h) => new RegExp(`\\b${h}\\s*\\(`).test(line));
}

describe("lost-work known debt registry", () => {
  it("LOST_WORK_KNOWN_DEBT_COUNT atbilst masīvam", () => {
    expect(LOST_WORK_KNOWN_DEBT_COUNT).toBe(LOST_WORK_KNOWN_DEBT.length);
    expect(LOST_WORK_KNOWN_DEBT_COUNT).toBeGreaterThan(0);
  });

  it("katram parādam ar anchor fragments vēl ir avotā (kā līdz labošanai)", () => {
    for (const item of LOST_WORK_KNOWN_DEBT) {
      if (!item.anchor) continue;
      const src = readRepoFile(item.file);
      expect(src, item.id).toContain(item.anchor);
    }
  });

  it("repozitorijā nav process.on('unhandledRejection') (parāds: globāla apstrāde trūkst)", () => {
    const hits = execSync(
      'rg "process\\.on\\([\'\\"]unhandledRejection" app lib --glob "*.ts" -g "!lost-work-floating-promises.test.ts" -l || true',
      { cwd: ROOT, encoding: "utf8" },
    ).trim();
    expect(hits).toBe("");
  });
});

describe("lost-work floating promises (statiska heuristika route failos)", () => {
  it("zināmie route faili: negaidīti palīgu izsaukumi ir tikai dokumentētajā parādā", () => {
    const allowedAnchors = new Set(
      LOST_WORK_KNOWN_DEBT.filter((d) => d.anchor).map((d) => d.anchor as string),
    );

    const violations: { file: string; line: number; text: string }[] = [];

    for (const rel of WATCHED_ROUTE_FILES) {
      const lines = readRepoFile(rel).split("\n");
      lines.forEach((text, i) => {
        if (!lineHasUnawaitedHelperCall(text)) return;
        const known = [...allowedAnchors].some((anchor) => text.includes(anchor) || readRepoFile(rel).includes(anchor));
        if (!known) violations.push({ file: rel, line: i + 1, text: text.trim() });
      });
    }

    expect(violations).toEqual([]);
  });

  it("ecsdd pdf-inbox: sendAdminPush bez await ir zināms P1 parāds", () => {
    const src = readRepoFile("app/api/ecsdd/pdf-inbox/route.ts");
    const debt = LOST_WORK_KNOWN_DEBT.find((d) => d.id === "ecsdd-pdf-inbox-push-floating");
    expect(debt?.priority).toBe("P1");
    expect(src).toMatch(/sendAdminPush\(\{/);
    expect(src).not.toMatch(/await\s+sendAdminPush/);
  });
});