import fs from "node:fs";
import path from "node:path";

/** Servera žurnālu izsaukumu veidi, ko skenējam app/ un lib/. */
export const LOG_METHOD_NAMES = ["log", "debug", "info", "warn", "error"] as const;

export type LogHygieneViolationKind =
  | "raw-error-object"
  | "log-email-field"
  | "log-phone-field"
  | "log-password-token"
  | "log-pii-name-address"
  | "log-auth-header"
  | "log-request-body"
  | "log-stripe-object"
  | "literal-email"
  | "literal-personal-code"
  | "log-payment-sensitive";

export type LogHygieneSeverity = "P1" | "P2";

export type LogHygieneViolation = {
  file: string;
  line: number;
  kind: LogHygieneViolationKind;
  severity: LogHygieneSeverity;
  snippet: string;
};

export type LogHygieneKnownDebt = LogHygieneViolation & {
  note: string;
};

export const LOG_REDACT_HELPERS = [
  "redactProxySecrets",
  "redactCopilotFeedbackText",
  "redactLearningText",
  "redactContactDataForAi",
  "redactDealerOriginalLanguage",
  "redactPaidText",
  "maskOrderSums",
  "vinScanBrowserImportLog",
  "logVinScanBrowserImport",
  "sanitizeLogisticsAuctionSourceUrl",
  "logSafeError",
] as const;

const SKIP_DIR_NAMES = new Set([
  "__fixtures__",
  "__mocks__",
  "node_modules",
  ".next",
  "dist",
]);

const SKIP_FILE_RE = /\.(test|integration\.test)\.(ts|tsx)$|\.d\.ts$/;

function shouldScanFile(rel: string): boolean {
  if (SKIP_FILE_RE.test(rel)) return false;
  if (rel.startsWith("lib/__fixtures__/")) return false;
  return rel.endsWith(".ts") || rel.endsWith(".tsx");
}

function walkTsFiles(rootDir: string, relPrefix = ""): string[] {
  const abs = path.join(rootDir, relPrefix);
  if (!fs.existsSync(abs)) return [];
  const entries = fs.readdirSync(abs, { withFileTypes: true });
  const out: string[] = [];
  for (const ent of entries) {
    const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      if (SKIP_DIR_NAMES.has(ent.name)) continue;
      out.push(...walkTsFiles(rootDir, rel));
      continue;
    }
    if (shouldScanFile(rel)) out.push(rel);
  }
  return out;
}

export function extractConsoleCalls(source: string): { line: number; text: string }[] {
  const lines = source.split("\n");
  const calls: { line: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    if (!/console\.(log|debug|info|warn|error)\s*\(/.test(line)) continue;

    let chunk = line;
    let depth = parenDepth(chunk);
    let j = i;
    while (depth > 0 && j + 1 < lines.length) {
      j += 1;
      chunk += `\n${lines[j]}`;
      depth = parenDepth(chunk);
    }
    calls.push({ line: i + 1, text: chunk });
  }
  return calls;
}

function parenDepth(s: string): number {
  let depth = 0;
  let inStr: "'" | '"' | "`" | null = null;
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (inStr) {
      if (c === "\\") esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") {
      inStr = c;
      continue;
    }
    if (c === "(") depth += 1;
    else if (c === ")") depth -= 1;
  }
  return depth;
}

function oneLineSnippet(text: string, max = 160): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max);
}

function usesRedactWrapper(callText: string): boolean {
  return LOG_REDACT_HELPERS.some((h) => callText.includes(h));
}

function safeErrorHandling(callText: string): boolean {
  if (/\.message\s*\.slice/.test(callText)) return true;
  if (/instanceof\s+Error\s*\?\s*\w+\.message/.test(callText)) return true;
  if (/String\s*\(\s*\w+\s*\)/.test(callText) && !/,\s*(e|err)\s*\)/.test(callText)) return true;
  return false;
}

function isBenignEmailMention(callText: string): boolean {
  if (/no customer email/i.test(callText)) return true;
  if (/email failed/i.test(callText)) return true;
  if (/e-pasts netika/i.test(callText)) return true;
  if (/payment confirmation email/i.test(callText)) return true;
  if (/invoice email sent/i.test(callText)) return true;
  if (/notify email failed/i.test(callText)) return true;
  if (/no customer email/i.test(callText)) return true;
  if (/SMTP/i.test(callText) && !/\bemail\s*:/.test(callText)) return true;
  return false;
}

function severityFor(kind: LogHygieneViolationKind, file: string): LogHygieneSeverity {
  const p1Kinds = new Set<LogHygieneViolationKind>([
    "log-email-field",
    "log-phone-field",
    "log-password-token",
    "log-pii-name-address",
    "log-auth-header",
    "log-request-body",
    "log-stripe-object",
    "literal-email",
    "literal-personal-code",
    "log-payment-sensitive",
  ]);
  if (p1Kinds.has(kind)) return "P1";
  if (file.includes("app/api/checkout") || file.includes("app/api/partner") || file.includes("provin-select")) {
    return "P1";
  }
  return "P2";
}

export function analyzeLogCall(file: string, line: number, callText: string): LogHygieneViolation[] {
  if (usesRedactWrapper(callText)) return [];

  const out: LogHygieneViolation[] = [];
  const args = callText.replace(/^[\s\S]*?console\.\w+\s*\(/, "").replace(/\)\s*;?\s*$/, "");

  const push = (kind: LogHygieneViolationKind) => {
    out.push({
      file,
      line,
      kind,
      severity: severityFor(kind, file),
      snippet: oneLineSnippet(callText),
    });
  };

  const flatCall = callText.replace(/\s+/g, " ");
  if (!safeErrorHandling(callText) && /,\s*(e|err)\s*,?\s*\)\s*;?\s*$/.test(flatCall)) {
    push("raw-error-object");
  }

  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(args)) {
    push("literal-email");
  }

  if (/\b\d{6}-\d{5}\b/.test(args)) {
    push("literal-personal-code");
  }

  if (!isBenignEmailMention(callText)) {
    if (
      /\b(email|customer_email|customerEmail)\s*[:,]/.test(args) ||
      /,\s*email\s*[,)]/.test(args) ||
      /\{\s*[^}]*\bemail\s*:/.test(args)
    ) {
      push("log-email-field");
    }
  }

  if (/\b(phone|phoneNumber|contactPhone)\s*[:,]/.test(args) || /,\s*phone\s*[,)]/.test(args)) {
    push("log-phone-field");
  }

  if (/\b(password|passwordHash|turnstileToken|client_secret|api[_-]?key)\s*[:,]/i.test(args)) {
    push("log-password-token");
  }

  if (/\b(customer_name|customerName|contactName|companyAddress|companyReg)\s*[:,]/.test(args)) {
    push("log-pii-name-address");
  }

  if (/\b(Authorization|Bearer\s+[A-Za-z0-9._-]+|Cookie\s*:|set-cookie)/i.test(args)) {
    push("log-auth-header");
  }

  if (/\bJSON\.stringify\s*\(\s*(body|raw)\b/.test(callText)) {
    push("log-request-body");
  }
  const flat = callText.replace(/\s+/g, " ");
  if (
    /console\.\w+\(\s*(body|raw)\b\s*[,)]/.test(flat) ||
    /console\.\w+\([^,]+,\s*(body|raw)\b\s*[,)]/.test(flat)
  ) {
    if (!/invalid_body|invalid_json|bad_request/i.test(callText)) {
      push("log-request-body");
    }
  }

  if (/\bsession\.(metadata|customer_details|customer_email)\b/.test(args)) {
    push("log-stripe-object");
  }
  if (/,\s*\bsession\b\s*[,)]/.test(callText.replace(/\s+/g, " "))) {
    push("log-stripe-object");
  }

  if (/\b(payment_intent|payment_method|customer_details|charges\.data)\b/.test(args)) {
    push("log-payment-sensitive");
  }

  return out;
}

export function scanSourceFile(relPath: string, source: string): LogHygieneViolation[] {
  const violations: LogHygieneViolation[] = [];
  for (const call of extractConsoleCalls(source)) {
    violations.push(...analyzeLogCall(relPath, call.line, call.text));
  }
  return violations;
}

export function scanRepoDirs(repoRoot: string, dirs: string[]): LogHygieneViolation[] {
  const all: LogHygieneViolation[] = [];
  for (const dir of dirs) {
    const absDir = path.join(repoRoot, dir);
    for (const rel of walkTsFiles(absDir)) {
      const fullRel = `${dir}/${rel}`.replace(/\\/g, "/");
      const source = fs.readFileSync(path.join(repoRoot, fullRel), "utf8");
      all.push(...scanSourceFile(fullRel, source));
    }
  }
  all.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.kind.localeCompare(b.kind));
  return all;
}

export function violationKey(v: Pick<LogHygieneViolation, "file" | "line" | "kind">): string {
  return `${v.file}:${v.line}:${v.kind}`;
}

export function diffViolations(found: LogHygieneViolation[], known: LogHygieneKnownDebt[]): {
  newViolations: LogHygieneViolation[];
  resolved: string[];
} {
  const knownKeys = new Set(known.map((k) => violationKey(k)));
  const foundKeys = new Set(found.map((f) => violationKey(f)));
  const newViolations = found.filter((f) => !knownKeys.has(violationKey(f)));
  const resolved = [...knownKeys].filter((k) => !foundKeys.has(k));
  return { newViolations, resolved };
}

/** Vitest žurnālam: vai tekstā nav izdomātu testa PII (pēc žurnāla satura pārbaudes). */
export function logOutputContainsSensitiveTestData(output: unknown[]): boolean {
  const joined = output
    .map((x) => (typeof x === "string" ? x : x instanceof Error ? `${x.name}:${x.message}` : JSON.stringify(x)))
  .join("\n");
  if (/klients@piemers\.lv|janis@example\.lv|test\+checkout@example\.com/i.test(joined)) return true;
  if (/\+371\s*29123456|29502039/.test(joined)) return true;
  if (/\b010101-12345\b/.test(joined)) return true;
  if (/Slepena123|supersecrettoken/i.test(joined)) return true;
  return false;
}