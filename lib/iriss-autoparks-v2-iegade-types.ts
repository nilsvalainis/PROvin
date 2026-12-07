import type { AutoparksV2Cost } from "@/lib/iriss-autoparks-v2-cost";
import type { V2VatMode } from "@/lib/iriss-autoparks-v2";
import type { V2IegadeFile } from "@/lib/iriss-autoparks-v2-iegade-files";

export type V2IegadeView = {
  auction: string;
  auctionNo: string;
  purchaseDate: string;
  vatMode: V2VatMode;
  vatLabel: string;
  files: V2IegadeFile[];
  /** Tikai ar Summām. */
  purchasePriceEur: number | null;
  transportEur: number | null;
  /** Tikai ar Iegāde + Summas. */
  cost: AutoparksV2Cost | null;
  canSums: boolean;
  /** Auto1 autiem trūkstošo obligāto dokumentu etiķetes (J30 F4); tukšs = nav brīdinājuma. */
  missingAuto1Docs: string[];
};