import nodemailer from "nodemailer";

/**
 * Vitest: testi NEKAD neraksta produkcijas Vercel Blob krātuvē.
 * 07.11 atrasti 206 testa darbinieki (@example.lv) produkcijā - lib/staff-store.test.ts
 * tika palaists vidē ar īstu BLOB_READ_WRITE_TOKEN. Testi, kam vajag tokenu, to iestata paši (viltotu).
 * Apzināta izņēmuma gadījumā: VITEST_ALLOW_PROD_BLOB=1.
 */
if (process.env.VITEST_ALLOW_PROD_BLOB !== "1") {
  delete process.env.BLOB_READ_WRITE_TOKEN;
  // Tas pats citām prod blakusefektu atslēgām (Redis, pasta, maksājumi) - testi iestata viltotas paši.
  for (const key of [
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "KV_URL",
    "SMTP_HOST",
    "SMTP_USER",
    "SMTP_PASS",
    "RESEND_API_KEY",
    "STRIPE_SECRET_KEY",
  ]) {
    delete process.env[key];
  }
  // Ja kods redz Vercel vidi, JSON krātuves raksta /tmp, nevis repo .data - abos gadījumos ne produkcijā.
}

export const VITEST_GUARDS_FETCH_ERROR = "external_fetch_forbidden_in_tests";
export const VITEST_GUARDS_SMTP_ERROR = "smtp_real_send_forbidden_in_tests";

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (typeof Request !== "undefined" && input instanceof Request) return input.url;
  return String(input);
}

function isFetchAllowedInTests(url: string): boolean {
  if (process.env.LIVE_TESTS === "1") return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "file:") return true;
    const host = parsed.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1") return true;
    return false;
  } catch {
    return false;
  }
}

const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = requestUrl(input);
  if (!isFetchAllowedInTests(url)) {
    throw new Error(`${VITEST_GUARDS_FETCH_ERROR}: ${url}`);
  }
  return nativeFetch(input, init);
}) as typeof fetch;

const nativeCreateTransport = nodemailer.createTransport.bind(nodemailer);
nodemailer.createTransport = ((...args: Parameters<typeof nodemailer.createTransport>) => {
  const transport = nativeCreateTransport(...args);
  const options = args[0];
  const jsonTransportOnly =
    typeof options === "object" &&
    options !== null &&
    "jsonTransport" in options &&
    Boolean((options as { jsonTransport?: boolean }).jsonTransport);
  if (jsonTransportOnly) {
    return transport;
  }
  const nativeSendMail = transport.sendMail.bind(transport);
  transport.sendMail = ((...mailArgs: Parameters<typeof transport.sendMail>) => {
    if (process.env.VITEST_ALLOW_REAL_SMTP === "1") {
      return nativeSendMail(...mailArgs);
    }
    return Promise.reject(new Error(VITEST_GUARDS_SMTP_ERROR));
  }) as typeof transport.sendMail;
  return transport;
}) as typeof nodemailer.createTransport;