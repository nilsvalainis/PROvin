import { describe, expect, it } from "vitest";

import { VITEST_GUARDS_FETCH_ERROR, VITEST_GUARDS_SMTP_ERROR } from "@/lib/test-setup-no-prod-blob";

describe("testu vide bez produkcijas Blob", () => {
  it("BLOB_READ_WRITE_TOKEN nav pieejams testiem (ja nav apzināti atļauts)", () => {
    if (process.env.VITEST_ALLOW_PROD_BLOB === "1") return;
    expect(process.env.BLOB_READ_WRITE_TOKEN).toBeUndefined();
  });
});

describe("testu vide bez citām prod blakusefektu atslēgām", () => {
  it("Redis, pasta un maksājumu atslēgas nav pieejamas testiem", () => {
    for (const key of ["UPSTASH_REDIS_REST_TOKEN", "SMTP_PASS", "STRIPE_SECRET_KEY", "KV_REST_API_TOKEN"]) {
      expect(process.env[key], key).toBeUndefined();
    }
  });
});

describe("globālie testu aizsargi", () => {
  it("ārpus localhost fetch met skaidru kļūdu, ja LIVE_TESTS nav 1", async () => {
    const prev = process.env.LIVE_TESTS;
    delete process.env.LIVE_TESTS;
    try {
      await expect(fetch("https://example.com/vitest-guard-check")).rejects.toThrow(VITEST_GUARDS_FETCH_ERROR);
    } finally {
      if (prev === undefined) delete process.env.LIVE_TESTS;
      else process.env.LIVE_TESTS = prev;
    }
  });

  it("SMTP sendMail bez nodemailer mock met kļūdu", async () => {
    process.env.SMTP_USER = "vitest@example.com";
    process.env.SMTP_PASS = "fake-pass";
    try {
      const { sendPartnerVerifyEmail } = await import("@/lib/email/send-transactional");
      await expect(
        sendPartnerVerifyEmail({
          to: "client@example.com",
          verifyUrl: "https://www.provin.lv/lv/verify",
          locale: "lv",
        }),
      ).rejects.toThrow(VITEST_GUARDS_SMTP_ERROR);
    } finally {
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;
    }
  });
});