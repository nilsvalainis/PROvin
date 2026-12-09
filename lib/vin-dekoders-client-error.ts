import type { VinDecoderLabels } from "@/components/vin-decoder/VinDecoderTool";

/** Publiskais VIN dekoders: tikai zināmi kodi, nevis servera `message` vai nejaušs `error` strings. */
export function vinDekodersRemoteErrorLabel(error: string | undefined, labels: VinDecoderLabels): string {
  switch (error) {
    case "quota":
      return labels.plateQuota;
    case "rate_limited":
      return labels.rateLimited;
    case "csdd_unavailable":
      return labels.plateError;
    default:
      return labels.plateError;
  }
}