import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  EMAIL_HEADER_KNOWN_DEBTS,
  EMAIL_HEADER_KNOWN_DEBT_COUNT,
  assertKnownDebtCounts,
} from "@/lib/security-audit/known-debt";
import {
  EMAIL_HEADER_INJECTION_SAMPLES,
  EMAIL_SEND_SITES,
} from "@/lib/security-audit/email-send-inventory";
import {
  mailFieldContainsCrlf,
  smtpOptionsShowHeaderInjection,
} from "@/lib/security-audit/mail-header-safety";
import { isValidOrderEmail } from "@/lib/order-field-validation";
const sent: Record<string, unknown>[] = [];

vi.mock("nodemailer", async (importOriginal) => {
  const actual = await importOriginal<typeof import("nodemailer")>();
  return {
    default: {
      ...actual.default,
      createTransport: () => ({
        sendMail: async (opts: Record<string, unknown>) => {
          sent.push(opts);
          return actual.default.createTransport({ jsonTransport: true }).sendMail(
            opts as Parameters<ReturnType<typeof actual.default.createTransport>["sendMail"]>[0],
          );
        },
      }),
    },
  };
});

describe("e-pasta galviņu parāda reģistrs", () => {
  it("EMAIL_HEADER_KNOWN_DEBT_COUNT sakrīt ar reģistru", () => {
    assertKnownDebtCounts();
    expect(EMAIL_HEADER_KNOWN_DEBTS.length).toBe(EMAIL_HEADER_KNOWN_DEBT_COUNT);
  });
});

describe("isValidOrderEmail (ievade uz To)", () => {
  it("noraida CRLF un vairākas adreses", () => {
    expect(isValidOrderEmail(EMAIL_HEADER_INJECTION_SAMPLES.toCrlfBcc)).toBe(false);
    expect(isValidOrderEmail("a@example.com\nBcc: injected@evil.example")).toBe(false);
    expect(isValidOrderEmail("a@example.com,c@evil.example")).toBe(false);
  });
});

describe("nodemailer (jsonTransport, bez SMTP)", () => {
  it("interpretē \\r\\nBcc: laukā to kā papildu adresātu", async () => {
    const actual = await vi.importActual<typeof import("nodemailer")>("nodemailer");
    const transport = actual.default.createTransport({ jsonTransport: true });
    const info = await transport.sendMail({
      from: "info@provin.lv",
      to: EMAIL_HEADER_INJECTION_SAMPLES.toCrlfBcc,
      subject: "Tests",
      text: "x",
    });
    const parsed = JSON.parse(String(info.message)) as {
      envelope?: { to?: string[] };
      to?: { address?: string; group?: { address?: string }[] }[];
    };
    const envelopeTo = parsed.envelope?.to ?? [];
    const nested = (parsed.to ?? []).flatMap((row) => row.group?.map((g) => g.address ?? "") ?? []);
    const all = [...envelopeTo, ...nested].join(" ");
    expect(all).toContain("injected@evil.example");
  });
});

describe("send-transactional (mock transport)", () => {
  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("SMTP_USER", "tests@example.com");
    vi.stubEnv("SMTP_PASS", "secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("operatora subject ar CRLF tiek sanitizēts pirms sendMail", async () => {
    const { sendDealerDataOperatorEmail } = await import("@/lib/email/send-transactional");
    await sendDealerDataOperatorEmail({
      to: "klients@example.com",
      subject: EMAIL_HEADER_INJECTION_SAMPLES.subjectCrlf,
      text: "Teksts",
    });
    expect(sent.length).toBe(1);
    const mail = sent[0]!;
    expect(mail.subject).toBe("Temats X-Injected: 1");
    expect(smtpOptionsShowHeaderInjection({ subject: String(mail.subject) })).toBe(false);
  });

  it("replyTo ar CRLF met kļūdu, sendMail netiek izsaukts", async () => {
    const { sendProvinSelectConsultationLeadEmail } = await import("@/lib/email/send-transactional");
    await expect(
      sendProvinSelectConsultationLeadEmail({
        adminTo: "admin@example.com",
        name: "Tests",
        email: EMAIL_HEADER_INJECTION_SAMPLES.replyToCrlf,
        phone: "+37120000000",
        message: "Ziņa",
      }),
    ).rejects.toThrow(/invalid_mail_replyTo/);
    expect(sent.length).toBe(0);
  });

  it("partneru verifikācijas vēstules: temati kā pirms sanitizācijas slāņa", async () => {
    const { sendPartnerVerifyEmail } = await import("@/lib/email/send-transactional");
    sent.length = 0;
    await sendPartnerVerifyEmail({ to: "a@b.lv", verifyUrl: "https://www.provin.lv/x", locale: "en" });
    expect(sent[0]!.subject).toBe("PROVIN.LV: confirm your email");
    expect(smtpOptionsShowHeaderInjection({ subject: String(sent[0]!.subject) })).toBe(false);
  });

  it("derīgs to bez CRLF iet cauri bez injekcijas zīmēm subject", async () => {
    const { sendDealerDataOperatorEmail } = await import("@/lib/email/send-transactional");
    await sendDealerDataOperatorEmail({
      to: "klients@example.com",
      subject: "PROVIN tests",
      text: "Teksts",
    });
    const mail = sent[0]!;
    expect(smtpOptionsShowHeaderInjection({
      to: mail.to,
      subject: String(mail.subject),
      replyTo: typeof mail.replyTo === "string" ? mail.replyTo : undefined,
    })).toBe(false);
  });
});

describe("e-pasta sūtīšanas inventārs", () => {
  it("ir vismaz viens dokumentēts core sendSmtpMail mezgls", () => {
    expect(EMAIL_SEND_SITES.some((s) => s.fn === "sendSmtpMail")).toBe(true);
  });
});