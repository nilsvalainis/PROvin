/** TikTok Pixel consent API (sdk `ttq.grantConsent` / `ttq.revokeConsent`). */

export type TtqFn = {
  grantConsent?: () => void;
  revokeConsent?: () => void;
  load?: (id: string) => void;
  page?: () => void;
};

export function getTtq(): TtqFn | null {
  if (typeof window === "undefined") return null;
  const ttq = (window as unknown as { ttq?: TtqFn }).ttq;
  return ttq && typeof ttq === "object" ? ttq : null;
}

export function applyTikTokConsent(granted: boolean): void {
  const ttq = getTtq();
  if (!ttq) return;
  if (granted) {
    ttq.grantConsent?.();
    return;
  }
  ttq.revokeConsent?.();
}