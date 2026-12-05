import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import { COPILOT_SOURCE_KEYS } from "@/lib/admin-copilot-types";
import {
  getLocalStorage,
  parseStorageJson,
  safeGetItem,
  safeSetItem,
  stringifyStorageJson,
} from "@/lib/safe-browser-storage";

export const COPILOT_POS_STORAGE_KEY = "provin-admin-copilot-pos-v2";
export const COPILOT_CHAT_STORAGE_PREFIX = "provin-admin-copilot-chat-v1:";
export const COPILOT_CHAT_MAX_MESSAGES = 60;

export type CopilotPanelPos = { left: number; top: number };

export type CopilotStoredUiMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  needsConfirm?: unknown[];
  autoApplied?: unknown[];
  command?: string;
  error?: string;
  feedback?: "up" | "down";
  fieldProposals?: unknown[];
};

function chatStorageKey(sessionId: string): string {
  return `${COPILOT_CHAT_STORAGE_PREFIX}${sessionId}`;
}

export function loadCopilotStoredPos(): CopilotPanelPos | null {
  const storage = getLocalStorage();
  if (!storage) return null;
  return parseStorageJson(safeGetItem(storage, COPILOT_POS_STORAGE_KEY), (v) => {
    if (!v || typeof v !== "object") return null;
    const o = v as { left?: unknown; top?: unknown };
    if (typeof o.left !== "number" || typeof o.top !== "number") return null;
    return { left: o.left, top: o.top };
  });
}

export function saveCopilotStoredPos(pos: CopilotPanelPos): void {
  const storage = getLocalStorage();
  if (!storage) return;
  const body = stringifyStorageJson(pos);
  if (body) safeSetItem(storage, COPILOT_POS_STORAGE_KEY, body);
}

export function loadCopilotStoredChat(
  sessionId: string,
): { messages: CopilotStoredUiMessage[]; allowedSources?: CopilotSourceKey[] } | null {
  const storage = getLocalStorage();
  if (!storage || !sessionId) return null;
  const parsed = parseStorageJson(safeGetItem(storage, chatStorageKey(sessionId)), (v) =>
    v && typeof v === "object" ? (v as Record<string, unknown>) : null,
  );
  if (!parsed) return null;
  if (!Array.isArray(parsed.messages) || parsed.messages.length === 0) return null;
  const messages: CopilotStoredUiMessage[] = [];
  for (const item of parsed.messages.slice(-COPILOT_CHAT_MAX_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const role = o.role;
    const content = typeof o.content === "string" ? o.content : "";
    if (role !== "user" && role !== "assistant" && role !== "system") continue;
    if (!content.trim() && role === "system") continue;
    messages.push({
      id: typeof o.id === "string" ? o.id : `${Date.now()}`,
      role,
      content: content.slice(0, 12_000),
      ...(Array.isArray(o.needsConfirm) ? { needsConfirm: o.needsConfirm } : {}),
      ...(Array.isArray(o.autoApplied) ? { autoApplied: o.autoApplied } : {}),
      ...(typeof o.command === "string" ? { command: o.command.slice(0, 1000) } : {}),
      ...(typeof o.error === "string" ? { error: o.error.slice(0, 500) } : {}),
      ...(o.feedback === "up" || o.feedback === "down" ? { feedback: o.feedback } : {}),
      ...(Array.isArray(o.fieldProposals) ? { fieldProposals: o.fieldProposals } : {}),
    });
  }
  if (messages.length === 0) return null;
  const allowedSources = Array.isArray(parsed.allowedSources)
    ? parsed.allowedSources.filter(
        (s): s is CopilotSourceKey => typeof s === "string" && COPILOT_SOURCE_KEYS.includes(s as CopilotSourceKey),
      )
    : undefined;
  return { messages, allowedSources };
}

export function saveCopilotStoredChat(
  sessionId: string,
  messages: CopilotStoredUiMessage[],
  allowedSources: CopilotSourceKey[],
): void {
  const storage = getLocalStorage();
  if (!storage || !sessionId) return;
  const slim = messages.slice(-COPILOT_CHAT_MAX_MESSAGES).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content.slice(0, 12_000),
    ...(m.needsConfirm?.length ? { needsConfirm: m.needsConfirm } : {}),
    ...(m.autoApplied?.length ? { autoApplied: m.autoApplied } : {}),
    ...(m.command ? { command: m.command.slice(0, 1000) } : {}),
    ...(m.error ? { error: m.error.slice(0, 500) } : {}),
    ...(m.feedback ? { feedback: m.feedback } : {}),
    ...(m.fieldProposals?.length ? { fieldProposals: m.fieldProposals } : {}),
  }));
  const body = stringifyStorageJson({ messages: slim, allowedSources, updatedAt: Date.now() });
  if (body) safeSetItem(storage, chatStorageKey(sessionId), body);
}