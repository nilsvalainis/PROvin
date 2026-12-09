/**
 * E-pasta sūtīšanas ieejas punkti (SMTP / nodemailer caur lib/email/send-transactional.ts).
 * Atjaunināt kopā ar email-header-injection.test.ts un docs/cors-epasts-audits.md.
 */

export type EmailSendSite = {
  id: string;
  module: string;
  fn: string;
  userControlledFields: readonly ("to" | "cc" | "bcc" | "subject" | "replyTo" | "from" | "text")[];
  validationNote: string;
};

export const EMAIL_SEND_SITES: readonly EmailSendSite[] = [
  {
    id: "send-smtp-mail-core",
    module: "lib/email/send-transactional.ts",
    fn: "sendSmtpMail",
    userControlledFields: ["to", "subject", "replyTo", "from"],
    validationNote: "Visi augstākā līmeņa sūtījumi iet cauri šeit; subject/replyTo/to tikai trim().",
  },
  {
    id: "report-ready-custom",
    module: "lib/email/send-transactional.ts",
    fn: "sendReportReadyEmail",
    userControlledFields: ["to", "subject", "text"],
    validationNote: "custom.subject/text no admin; to caur evaluateReportRecipient + isValidOrderEmail.",
  },
  {
    id: "dealer-operator",
    module: "lib/email/send-transactional.ts",
    fn: "sendDealerDataOperatorEmail",
    userControlledFields: ["to", "subject", "text"],
    validationNote: "Admin logs; subject slice(0,180), bez CRLF izmešanas.",
  },
  {
    id: "partner-reply-to",
    module: "lib/email/send-transactional.ts",
    fn: "sendAdminNewPartnerNotificationEmail",
    userControlledFields: ["replyTo"],
    validationNote: "replyTo = partnera e-pasts pēc reģistrācijas validācijas.",
  },
  {
    id: "listing-peek-lead-reply",
    module: "lib/email/send-transactional.ts",
    fn: "sendListingPeekLeadEmail",
    userControlledFields: ["replyTo"],
    validationNote: "replyTo = klienta e-pasts no ātrā vērtējuma formas (isValidOrderEmail pie izveides).",
  },
  {
    id: "provn-select-reply",
    module: "lib/email/send-transactional.ts",
    fn: "sendProvinSelectConsultationLeadEmail",
    userControlledFields: ["replyTo"],
    validationNote: "replyTo no konsultācijas formas (API validācija).",
  },
  {
    id: "payment-confirmation",
    module: "lib/email/send-transactional.ts",
    fn: "sendPaymentConfirmationEmail",
    userControlledFields: ["to"],
    validationNote: "to no Stripe / pasūtījuma; parasti jau validēts checkout.",
  },
  {
    id: "template-test-email",
    module: "lib/messages/send-template-test-email.ts",
    fn: "sendTemplateTestEmail",
    userControlledFields: ["to", "subject"],
    validationNote: "Admin veidņu tests; to no pieprasījuma.",
  },
  {
    id: "csdd-sms-trigger",
    module: "lib/email/send-transactional.ts",
    fn: "sendCsddSmsTriggerEmail",
    userControlledFields: ["text"],
    validationNote: "Fiksēts subject PROVIN CSDD SMS; number/body tekstā, ne Subject/To galviņās.",
  },
] as const;

export const EMAIL_HEADER_INJECTION_SAMPLES = {
  toCrlfBcc: "a@example.com\r\nBcc: injected@evil.example",
  subjectCrlf: "Temats\r\nX-Injected: 1",
  replyToCrlf: "client@example.com\r\nBcc: injected@evil.example",
} as const;