/**
 * Audits parāds: latviešu daudzskaitlis (sk. docs/audits/plural-forms.md).
 * Uzvedības testi 2. solī; atlikušais parāds paliek `it.todo`.
 */
import partnerLv from "@/messages/lv/partner.json";
import { formatLvCount, lvPickNoun } from "@/lib/lv-plural";
import { describe, expect, it } from "vitest";

/** Jāsaskan ar aktīvo `it.todo` skaitu šajā failā. */
export const PLURAL_FORMS_KNOWN_DEBT_COUNT = 19;

const SAMPLE_NS = [0, 1, 2, 11, 21, 101] as const;

describe("plural-forms audit (2. solis - drošie labojumi)", () => {
  it.each(SAMPLE_NS)("formatLvCount atskaite n=%i", (n) => {
    const word = lvPickNoun(n, "atskaite", "atskaites");
    expect(formatLvCount(n, "atskaite", "atskaites")).toBe(`${n} ${word}`);
  });

  it("messages/lv/partner.json ICU plural bulkOrderCta, packQtyN, bulkCreditsLine", () => {
    const p = partnerLv.Partner as Record<string, string>;
    expect(p.bulkOrderCta).toContain("plural");
    expect(partnerLv.Partner.packQtyN).toContain("plural");
    expect(p.bulkCreditsLine).toContain("plural");
    expect(p.bulkWalletOrderCta).toContain("plural");
  });
});

describe("plural-forms audit debt (docs/audits/plural-forms.md)", () => {
  it.todo("PL-ARCH-001: vēl lokāli lvPlural/lvOne (PDF, dealer-review-score, e-pasti)");

  it.todo("PL-011: termini/kalendars pēc N dienām (datīvs 21, lēmums Claude/Nils)");

  it.todo("PL-013: messages partner bulkResultOk pasūtījumi (vārdu secība, lēmums Claude/Nils)");
  it.todo("PL-016: messages partner bulkSummary nederīgs (lēmums Claude/Nils)");
  it.todo("PL-017: messages partner bulkShortfall kredītu (ģenitīvs, lēmums Claude/Nils)");

  it.todo("PL-025: oil-change-intervals intervāla/intervāliem (lēmums Claude/Nils)");
  it.todo("PL-027: iriss-order-room jauni sludinājumi (akuzatīvs, lēmums Claude/Nils)");
  it.todo("PL-037: iriss-autoparks-v2-serviss-ui foto skaitlis (lēmums Claude/Nils)");
  it.todo("PL-046: IrissOfferForm bildes ielāde (lēmums Claude/Nils)");
  it.todo("PL-051: AdminDealerSendDialog failu/failiem (ģenitīvs/datīvs, lēmums Claude/Nils)");
  it.todo("PL-058: admin-push-shared neapmaksāti pasūtījumi (lēmums Claude/Nils)");

  it.todo("PL-EN-001: auction-archive EN n===1 auctions/photos");
  it.todo("PL-EN-002: auction-archive-email-i18n EN plurals");
  it.todo("PL-EN-003: client-report-i18n EN owners");
  it.todo("PL-EN-004: latvia-registration-tenure EN/DE day units");

  it.todo("PL-060: email html-templates 24 stundas fiksēts");
  it.todo("PL-061: AdminAuditSlaWarningBanner atlikušas + h/min (lēmums Claude/Nils)");
  it.todo("PL-062: dealer-review-score decimāls gadi (lēmums Claude/Nils)");
  it.todo("PL-064: nulles forma 0 pasūtījumu (lēmums Claude/Nils)");
});