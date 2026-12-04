/**
 * Katram reālam sendSmtpMail izsaucēja formātam: to/replyTo ievade -> normalizeMailAddressField.
 * Avoti pārbaudīti 2026-12-04 (grep sendSmtpMail / notify / cron).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeMailAddressField } from "@/lib/email/mail-header-sanitize";

const sent: Record<string, unknown>[] = [];
vi.mock("nodemailer", async (importOriginal) => {
  const actual = await importOriginal<typeof import("nodemailer")>();
  return {
    default: {
      ...actual.default,
      createTransport: () => ({
        sendMail: async (opts: Record<string, unknown>) => {
          sent.push(opts);
          return { messageId: "1" };
        },
      }),
    },
  };
});

type CallerSample = {
  id: string;
  field: "to" | "replyTo";
  input: string | string[];
  expected: string | string[];
};

const CALLER_SAMPLES: CallerSample[] = [
  { id: "notify-admin-order", field: "to", input: "admin@provin.lv", expected: "admin@provin.lv" },
  { id: "notify-admin-order-env-display", field: "to", input: "Nils <admin@provin.lv>", expected: "Nils <admin@provin.lv>" },
  { id: "morning-summary-array", field: "to", input: ["nils@example.lv", "extra@provin.lv"], expected: ["nils@example.lv", "extra@provin.lv"] },
  { id: "morning-summary-env-commas", field: "to", input: "ops@example.lv, audit@provin.lv", expected: ["ops@example.lv", "audit@provin.lv"] },
  { id: "business-poga-digest", field: "to", input: "info@provin.lv", expected: "info@provin.lv" },
  { id: "partner-new-notify-to", field: "to", input: "info@provin.lv", expected: "info@provin.lv" },
  { id: "partner-new-notify-reply", field: "replyTo", input: "demo@provin.lv", expected: "demo@provin.lv" },
  { id: "partner-verify", field: "to", input: "partner@example.lv", expected: "partner@example.lv" },
  { id: "report-ready-customer", field: "to", input: "Klients@Mail.Com", expected: "Klients@Mail.Com" },
  { id: "dealer-operator", field: "to", input: "buyer@example.com", expected: "buyer@example.com" },
  { id: "listing-peek-lead-reply", field: "replyTo", input: "peek@example.lv", expected: "peek@example.lv" },
  { id: "provn-select-reply", field: "replyTo", input: "select@example.lv", expected: "select@example.lv" },
  { id: "payment-confirmation", field: "to", input: "payer@example.com", expected: "payer@example.com" },
  { id: "staff-invite", field: "to", input: "staff@example.lv", expected: "staff@example.lv" },
  { id: "csdd-sms-trigger-env", field: "to", input: "iphone-trigger@example.lv", expected: "iphone-trigger@example.lv" },
  { id: "b2b-wallet-refund", field: "to", input: "partner@firma.lv", expected: "partner@firma.lv" },
  { id: "template-test-smtp-user", field: "to", input: "tests@workspace.example", expected: "tests@workspace.example" },
  { id: "iriss-offer-admin", field: "to", input: "nils@example.test", expected: "nils@example.test" },
  { id: "dealer-alert-admin", field: "to", input: "admin@example.com", expected: "admin@example.com" },
];

describe("sendSmtpMail izsaucēju adresu formāti", () => {
  it.each(CALLER_SAMPLES)("$id ($field)", ({ field, input, expected }) => {
    expect(normalizeMailAddressField(input, field)).toEqual(expected);
  });
});

describe("sendMorningSummaryEmail (cron)", () => {
  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("SMTP_USER", "cron@example.lv");
    vi.stubEnv("SMTP_PASS", "secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("pieņem masīvu no MORNING_SUMMARY_TO", async () => {
    const { sendMorningSummaryEmail } = await import("@/lib/email/send-transactional");
    await sendMorningSummaryEmail({
      to: ["nils@example.lv", "Ops <ops@provin.lv>"],
      subject: "Kopsavilkums",
      text: "Teksts",
      html: "<p>Teksts</p>",
    });
    expect(sent[0]!.to).toEqual(["nils@example.lv", "Ops <ops@provin.lv>"]);
  });
});