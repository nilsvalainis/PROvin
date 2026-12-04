/** Izmaksu konstantes un formatētājs bez process.env - der admin klienta komponentēm. */

export const MARKETPLACE_APIFY_START_USD = 0.005;
export const MARKETPLACE_APIFY_MOBILEDE_USD_PER_RESULT = 0.00059;
export const MARKETPLACE_APIFY_AUTOSCOUT24_USD_PER_RESULT = 0.00049;

export function formatMarketplaceUsd(n: number): string {
  return `${(Number.isFinite(n) ? n : 0).toFixed(2).replace(".", ",")} $`;
}