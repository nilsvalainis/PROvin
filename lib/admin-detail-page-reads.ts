import { cache } from "react";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { readAutoparksV2Car } from "@/lib/iriss-autoparks-v2-store";
import { readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
import { readIrissPd } from "@/lib/iriss-piedavajumi-store";
import { readIrissScanWithRetry } from "@/lib/iriss-scan-store";

/**
 * Viena lasīšana uz pieprasījumu: generateMetadata un lapa dala React.cache.
 * Mutējošo readIrissPdFresh šeit nav - to sauc tikai piedāvājuma lapa.
 */
export const readOrderDetailForPage = cache((sessionId: string) => getCheckoutSessionDetail(sessionId));

export const readAutoparksV2CarForPage = cache((carId: string) => readAutoparksV2Car(carId));

export const readIrissPasutijumsForPage = cache((id: string) => readIrissPasutijums(id));

export const readIrissScanForPage = cache((id: string) => readIrissScanWithRetry(id));

/** Tikai lasīšana (virsrakstam). Termiņa pārrakstu dara lapa ar readIrissPdFresh. */
export const readIrissPdForMetadata = cache((id: string) => readIrissPd(id));
