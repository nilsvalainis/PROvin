import { B2B_DEMO_APP_PREFIX } from "@/lib/b2b-demo-host";
import {
  isSafeInternalReturnPath,
  loginUrlWithNext,
  resolveSafePrefixedReturnPath,
} from "@/lib/safe-internal-return-path";

export const SESSION_EXPIRED_MESSAGE_LV = "Sesija beigusies. Ielogojies vēlreiz.";

const PARTNER_LOGIN_PATH = "/partneriem";
const PARTNER_DEFAULT_AFTER_LOGIN = "/partneriem/konts";
const B2B_DEMO_LOGIN_PATH = `${B2B_DEMO_APP_PREFIX}/login`;

export function isUnauthorizedHttpStatus(status: number): boolean {
  return status === 401 || status === 403;
}

export function isNetworkFailure(status: number, networkError?: boolean): boolean {
  if (networkError) return true;
  return status === 0;
}

/** Admin workspace / persist kļūdu kods → lietotāja teksts. */
export function workspacePersistUserMessage(
  error: string | undefined | null,
  defaultLabel = "Nav saglabāts!",
): string {
  const e = (error ?? "").trim();
  if (e === "http_401" || e === "http_403") return SESSION_EXPIRED_MESSAGE_LV;
  return defaultLabel;
}

export function irissPatchFailureMessage(
  status: number,
  data: unknown,
  opts?: { networkError?: boolean; responseTextSnippet?: string },
): string {
  if (opts?.networkError || status === 0) return "Tīkla kļūda: nav HTTP atbildes (status 0).";
  if (isUnauthorizedHttpStatus(status)) return SESSION_EXPIRED_MESSAGE_LV;
  if (status === 413) {
    return "Kļūda 413: dati pārāk lieli serverim (Payload Too Large). Samaziniet attēlu skaitu / izmēru.";
  }
  if (status === 504 || status === 502) {
    return `Kļūda ${status}: servera noildze vai starpniekservera kļūda.`;
  }
  if (status === 400 && data && typeof data === "object" && (data as { error?: unknown }).error === "empty_record") {
    return "empty_record";
  }
  const parts: string[] = [`Kļūda ${status}`];
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    if (typeof o.error === "string") parts.push(o.error);
    if (typeof o.detail === "string") parts.push(o.detail.slice(0, 220));
  }
  if (opts?.responseTextSnippet) parts.push(opts.responseTextSnippet.slice(0, 180));
  return parts.join(" - ");
}

export function resolvePartnerPostLoginPath(nextParam: string | null | undefined): string {
  return resolveSafePrefixedReturnPath(nextParam, PARTNER_LOGIN_PATH, PARTNER_DEFAULT_AFTER_LOGIN);
}

export function buildPartnerLoginPath(returnPath?: string | null): string {
  const fallback = PARTNER_LOGIN_PATH;
  const safe = isSafeInternalReturnPath(returnPath) ? returnPath : null;
  if (!safe || safe === PARTNER_LOGIN_PATH) return fallback;
  if (!safe.startsWith(`${PARTNER_LOGIN_PATH}/`) && safe !== PARTNER_LOGIN_PATH) return fallback;
  return loginUrlWithNext(PARTNER_LOGIN_PATH, safe);
}

export function resolveB2bDemoPostLoginPath(nextParam: string | null | undefined): string {
  return resolveSafePrefixedReturnPath(nextParam, B2B_DEMO_APP_PREFIX, `${B2B_DEMO_APP_PREFIX}/pasutijumi`);
}

export function buildB2bDemoLoginRedirect(intendedPath?: string | null): string {
  const fallback = `${B2B_DEMO_APP_PREFIX}/pasutijumi`;
  const safe = resolveSafePrefixedReturnPath(intendedPath, B2B_DEMO_APP_PREFIX, fallback);
  if (safe === B2B_DEMO_LOGIN_PATH) return B2B_DEMO_LOGIN_PATH;
  return loginUrlWithNext(B2B_DEMO_LOGIN_PATH, safe);
}

export function b2bDemoFetchErrorMessage(status: number, bodyError?: string): string {
  if (isUnauthorizedHttpStatus(status)) return SESSION_EXPIRED_MESSAGE_LV;
  const msg = (bodyError ?? "").trim();
  if (msg) return msg;
  return "Neizdevās izpildīt pieprasījumu.";
}