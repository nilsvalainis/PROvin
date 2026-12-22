/**
 * Ārējās rezerves kopijas (Dropbox) konfigurācija, stāvoklis un brīdinājuma teksts. Tīras funkcijas, bez I/O.
 */
import { formatLvCalendarDay } from "@/lib/admin-riga-calendar";
import { isDropboxEnvConfigured } from "@/lib/dropbox-client";
import { parseOffsiteKey } from "@/lib/offsite-backup-format";

const DAY_MS = 24 * 60 * 60 * 1000;

export const OFFSITE_BACKUP_KEEP = 8;
/** Cron iet katru nakti, bet jaunu kopiju taisa tikai, ja pēdējā derīgā ir vecāka par šo (neizdevusies = mēģina nākamajā naktī). */
export const OFFSITE_BACKUP_INTERVAL_MS = 6.5 * DAY_MS;
export const OFFSITE_BACKUP_STALE_MS = 9 * DAY_MS;
/** Sākts, bet nepabeigts ilgāk par šo = process nogalināts (Vercel laika limits). */
export const OFFSITE_BACKUP_ATTEMPT_TIMEOUT_MS = 15 * 60 * 1000;
/** Dienas kopijai jābūt svaigai - citādi uz ārpusi nestu vecus datus kā jaunus. */
export const OFFSITE_BACKUP_MAX_SNAPSHOT_AGE_MS = 3 * DAY_MS;

const DEFAULT_FOLDER = "/_PROVIN_REZERVES_KOPIJAS";

export type OffsiteBackupState = {
  version: 1;
  lastSuccess: { at: string; file: string; snapshotDate: string; totalFiles: number; encryptedBytes: number } | null;
  lastAttempt: { startedAt: string; finishedAt: string | null; ok: boolean | null; error: string | null } | null;
};

export function emptyOffsiteBackupState(): OffsiteBackupState {
  return { version: 1, lastSuccess: null, lastAttempt: null };
}

export function parseOffsiteBackupState(raw: unknown): OffsiteBackupState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<OffsiteBackupState>;
  const s = r.lastSuccess;
  const a = r.lastAttempt;
  return {
    version: 1,
    lastSuccess: s && typeof s.at === "string" && typeof s.file === "string" ? s : null,
    lastAttempt: a && typeof a.startedAt === "string" ? a : null,
  };
}

/** Slēdzis: noklusējums IZSLĒGTS. */
export function isOffsiteBackupEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["1", "true", "yes", "on"].includes(env.OFFSITE_BACKUP_ENABLED?.trim().toLowerCase() ?? "");
}

/**
 * Mape Dropbox; rotācija dzēš tikai tajā. Sakni vai `..` nepieņem (`null` = kļūdaina konfigurācija).
 */
export function offsiteBackupFolder(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.OFFSITE_BACKUP_DROPBOX_PATH?.trim() || DEFAULT_FOLDER;
  const parts = raw.split("/").filter(Boolean);
  if (!raw.startsWith("/") || parts.length === 0 || parts.some((p) => p === "." || p === "..")) return null;
  return `/${parts.join("/")}`;
}

export type OffsiteConfigProblem = "missing_key" | "invalid_key" | "dropbox_not_configured" | "invalid_folder" | "missing_blob_token";

export function offsiteBackupConfigProblem(env: NodeJS.ProcessEnv = process.env): OffsiteConfigProblem | null {
  if (!env.OFFSITE_BACKUP_KEY?.trim()) return "missing_key";
  if (!parseOffsiteKey(env.OFFSITE_BACKUP_KEY)) return "invalid_key";
  if (!offsiteBackupFolder(env)) return "invalid_folder";
  if (!isDropboxEnvConfigured(env)) return "dropbox_not_configured";
  if (!env.BLOB_READ_WRITE_TOKEN?.trim()) return "missing_blob_token";
  return null;
}

const ERROR_LABELS: Record<string, string> = {
  missing_key: "nav šifrēšanas atslēgas (OFFSITE_BACKUP_KEY)",
  invalid_key: "šifrēšanas atslēga nav derīga (vajag 32 baitus base64 vai hex)",
  invalid_folder: "nederīga Dropbox mape (OFFSITE_BACKUP_DROPBOX_PATH)",
  dropbox_not_configured: "Dropbox nav pieslēgts (DROPBOX_* env)",
  missing_blob_token: "nav Blob piekļuves (BLOB_READ_WRITE_TOKEN)",
  no_snapshot: "nav nevienas dienas kopijas (ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB=1?)",
  snapshot_stale: "dienas kopija ir novecojusi - pārbaudi nakts kopiju",
  snapshot_manifest_missing: "dienas kopijas fails nav atpazīstams",
  snapshot_without_orders: "dienas kopijā nav pasūtījumu",
  snapshot_truncated: "dienas kopija nolasīta nepilnīgi",
  checksum_mismatch: "Dropbox saņemtā faila kontrolsumma nesakrīt",
  timeout: "darbs pārtrūka pirms beigām",
};

export function offsiteErrorLabel(code: string | null | undefined): string {
  const c = (code ?? "").trim();
  if (ERROR_LABELS[c]) return ERROR_LABELS[c]!;
  if (/^dropbox_(401|403)/.test(c)) return "Dropbox neatļauj piekļuvi (tokens vai atļaujas)";
  if (/insufficient_space/.test(c)) return "Dropbox nav vietas";
  if (/^dropbox_/.test(c)) return "Dropbox kļūda";
  return "nezināma kļūda (sk. Vercel žurnālu)";
}

/** Pēdējais mēģinājums, kas nav izdevies: kļūdas kods vai `null`. */
function failedAttempt(state: OffsiteBackupState, nowMs: number): string | null {
  const a = state.lastAttempt;
  if (!a) return null;
  if (a.ok === false) return a.error ?? "unknown";
  if (a.ok === null && nowMs - Date.parse(a.startedAt) > OFFSITE_BACKUP_ATTEMPT_TIMEOUT_MS) return "timeout";
  return null;
}

/**
 * Rīta kopsavilkuma rinda: `null`, ja kopija izslēgta vai viss kārtībā.
 * `state: null` = stāvokli neizdevās nolasīt (nevar apgalvot, ka viss kārtībā).
 */
export function offsiteBackupWarningLine(input: {
  enabled: boolean;
  configProblem: OffsiteConfigProblem | null;
  state: OffsiteBackupState | null;
  nowMs: number;
}): string | null {
  if (!input.enabled) return null;
  const prefix = "Ārējā rezerves kopija (Dropbox)";
  if (!input.state && !input.configProblem) return `${prefix}: neizdevās nolasīt stāvokli.`;
  const last = input.state?.lastSuccess ?? null;
  const lastMs = last ? Date.parse(last.at) : NaN;
  const lastText = Number.isFinite(lastMs) ? `Pēdējā derīgā: ${formatLvCalendarDay(lastMs)}.` : "Derīgas kopijas vēl nav.";
  if (input.configProblem) return `${prefix} netiek veidota: ${offsiteErrorLabel(input.configProblem)}. ${lastText}`;
  const failed = failedAttempt(input.state!, input.nowMs);
  if (failed) return `${prefix} neizdevās: ${offsiteErrorLabel(failed)}. ${lastText}`;
  if (!Number.isFinite(lastMs)) return `${prefix}: ${lastText}`;
  if (input.nowMs - lastMs > OFFSITE_BACKUP_STALE_MS) return `${prefix} ir vecāka par 9 dienām. ${lastText}`;
  return null;
}

/** Vai šonakt jātaisa kopija. */
export function offsiteBackupDue(state: OffsiteBackupState, nowMs: number): "due" | "fresh" | "in_progress" {
  const a = state.lastAttempt;
  if (a && a.ok === null && nowMs - Date.parse(a.startedAt) <= OFFSITE_BACKUP_ATTEMPT_TIMEOUT_MS) return "in_progress";
  if (state.lastSuccess && nowMs - Date.parse(state.lastSuccess.at) < OFFSITE_BACKUP_INTERVAL_MS) return "fresh";
  return "due";
}
