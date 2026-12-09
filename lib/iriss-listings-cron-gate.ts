import { cronSecretGate } from "@/lib/cron-bearer";

/** IRISS listings / marketplace cron: Vercel `CRON_SECRET` vai `ADMIN_IRISS_LISTINGS_CRON_SECRET`. */
export function irissListingsCronGate(authorization: string | null | undefined) {
  return cronSecretGate(authorization, [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET,
    process.env.CRON_SECRET,
  ]);
}