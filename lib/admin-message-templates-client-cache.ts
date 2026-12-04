import type { MessageTemplatesDoc } from "@/lib/messages/types";

let templatesDocCache: MessageTemplatesDoc | null = null;

export function getAdminMessageTemplatesClientCache(): MessageTemplatesDoc | null {
  return templatesDocCache;
}

export function setAdminMessageTemplatesClientCache(doc: MessageTemplatesDoc | null): void {
  templatesDocCache = doc;
}

/** Pēc «Teksti» saglabāšanas - lai «Sūtīt klientam» nelasa veco SPA kešu. */
export function clearAdminMessageTemplatesClientCache(): void {
  templatesDocCache = null;
}