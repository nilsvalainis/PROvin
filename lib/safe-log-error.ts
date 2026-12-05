import { redactContactDataForAi } from "@/lib/admin-ai-order-context";
import { redactProxySecrets } from "@/lib/captcha-solver";

const MAX_SAFE_MESSAGE = 200;
const MAX_SAFE_STACK = 2000;

function readErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object" || !("code" in err)) return undefined;
  const code = (err as { code: unknown }).code;
  if (typeof code === "string" || typeof code === "number") return String(code);
  return undefined;
}

/** Īss, maskēts ziņojums bez pilna exception objekta. */
export function maskErrorMessageText(message: string): string {
  const text = redactProxySecrets(redactContactDataForAi(message));
  return text.slice(0, MAX_SAFE_MESSAGE);
}

/** Stack rindas bez pirmās rindas (tur parasti ir err.message). */
export function safeErrorStackLines(err: Error): string | undefined {
  const stack = err.stack;
  if (!stack) return undefined;
  const lines = stack.split("\n");
  if (lines.length <= 1) return undefined;
  return lines.slice(1).join("\n").slice(0, MAX_SAFE_STACK);
}

export type SafeLoggedError = {
  name: string;
  code?: string;
  message: string;
  stack?: string;
};

export function serializeSafeError(err: unknown): SafeLoggedError {
  if (err instanceof Error) {
    return {
      name: err.name,
      code: readErrorCode(err),
      message: maskErrorMessageText(err.message),
      stack: safeErrorStackLines(err),
    };
  }
  return {
    name: "NonError",
    message: maskErrorMessageText(String(err)),
  };
}

/** Servera žurnāls: bez vesela Error, cause, response vai config. */
export function logSafeError(scope: string, err: unknown): void {
  console.error(scope, serializeSafeError(err));
}