import "server-only";

import { readMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import type { MessageTemplatesDoc } from "@/lib/messages/types";

/** Sinhroni ar `message-templates-store` īso TTL (SD-001). */
export const MESSAGE_TEMPLATES_RUNTIME_TTL_MS = 15_000;

let warmed: { doc: MessageTemplatesDoc; at: number } | null = null;
let warming: Promise<MessageTemplatesDoc> | null = null;

function runtimeFresh(): boolean {
  return warmed != null && Date.now() - warmed.at < MESSAGE_TEMPLATES_RUNTIME_TTL_MS;
}

export async function warmMessageTemplatesCache(): Promise<MessageTemplatesDoc> {
  if (runtimeFresh()) return warmed!.doc;
  if (!warming) {
    warming = readMessageTemplatesDoc().then((doc) => {
      warmed = { doc, at: Date.now() };
      warming = null;
      return doc;
    });
  }
  return warming;
}

export function getCachedMessageTemplatesDoc(): MessageTemplatesDoc {
  if (runtimeFresh()) return warmed!.doc;
  return { version: 1, overrides: {} };
}

export function invalidateMessageTemplatesRuntimeCache(): void {
  warmed = null;
  warming = null;
}

export function resetMessageTemplatesCacheForTests(): void {
  invalidateMessageTemplatesRuntimeCache();
}
