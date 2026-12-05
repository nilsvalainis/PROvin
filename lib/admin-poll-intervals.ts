/**
 * Admin UI aptaujas intervāli (Vercel funkciju un Edge izmaksu samazināšanai).
 * Komponentēs vienmēr ņem vērā `document.visibilityState === "visible"`, ja iespējams.
 */

/** Fona darbu baneris / pasūtījuma žurnāls, kamēr darbs aktīvs. */
export const ADMIN_BG_JOBS_POLL_MS = 8_000;

/** Avotu auto paneļi (LTAB, e-CSDD, AutoDNA u.c.), kamēr process aktīvs. */
export const ADMIN_SOURCE_AUTO_POLL_MS = 8_000;