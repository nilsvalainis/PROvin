import "server-only";

import { dedupeAsync } from "@/lib/vin-fetch-dedupe";
import { hasCaptchaSolverKey } from "@/lib/captcha-solver";
import { isVinSourcesBrowserAllowed, VIN_SOURCES_BROWSER_UNAVAILABLE } from "@/lib/vin-sources/browser";
import { fetchCarInfo } from "@/lib/vin-sources/carinfo";
import { fetchLkf, fetchMnt } from "@/lib/vin-sources/estonia";
import { isMntRelayConfigured } from "@/lib/vin-sources/mnt-relay";
import { fetchTjekbil } from "@/lib/vin-sources/tjekbil";
import { emptyVinSourceResult, type VinSourceFetchResult, type VinSourceId } from "@/lib/vin-sources/types";

/** Vai avotam vajadzīgs redzams pārlūks, jo HTTP + CapSolver / mnt relejs nav pieejams. */
export function vinSourceNeedsBrowser(source: VinSourceId): boolean {
  if (source === "tjekbil" || source === "carinfo") return false;
  if (source === "mnt_ee") return !hasCaptchaSolverKey() && !isMntRelayConfigured();
  if (source === "lkf_ee") return !hasCaptchaSolverKey();
  return true;
}

/** @deprecated izmanto vinSourceNeedsBrowser */
export const VIN_SOURCE_NEEDS_BROWSER: Record<VinSourceId, boolean> = {
  tjekbil: false,
  mnt_ee: true,
  lkf_ee: true,
  carinfo: false,
};

export type FetchVinSourceOptions = {
  /** 03.12: operatora «Pārskenēt» - relejs neatdod keša atbildi (mnt.ee `nocache`). */
  noCache?: boolean;
};

async function fetchVinSourceOnce(
  source: VinSourceId,
  vin: string,
  regMark = "",
  opts: FetchVinSourceOptions = {},
): Promise<VinSourceFetchResult> {
  if (vinSourceNeedsBrowser(source) && !isVinSourcesBrowserAllowed()) {
    return emptyVinSourceResult(source, vin, VIN_SOURCES_BROWSER_UNAVAILABLE);
  }
  switch (source) {
    case "tjekbil":
      return fetchTjekbil(vin);
    case "mnt_ee":
      return fetchMnt(vin, regMark, { noCache: opts.noCache === true });
    case "lkf_ee":
      return fetchLkf(vin);
    case "carinfo":
      return fetchCarInfo(vin);
  }
}

export function fetchVinSource(
  source: VinSourceId,
  vin: string,
  regMark = "",
  opts: FetchVinSourceOptions = {},
): Promise<VinSourceFetchResult> {
  const fresh = opts.noCache === true ? ":fresh" : "";
  const key = `vin-source:${source}:${vin.trim().toUpperCase()}:${regMark.trim().toUpperCase()}${fresh}`;
  return dedupeAsync(key, () => fetchVinSourceOnce(source, vin, regMark, opts));
}
