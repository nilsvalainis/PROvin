import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * Admina saite bez automātiskās priekšielādes (ja vajag, `prefetch` var norādīt).
 *
 * Kāpēc (mērīts 24.12, Next 15.5 + React 19.2, `next start`): admina lapas ir dinamiskas un vienīgais `loading.tsx`
 * ir `/admin` līmenī, tāpēc automātiskā priekšielāde atnes tikai koku bez datiem. Klikšķis uz šādi priekšielādētas
 * saites iet divos soļos (navigate + «server-patch» no layout-router). Ja servera atbilde pienāk dažu ms laikā,
 * React pāreja reizēm paliek apturēta bez pamodināšanas: URL nemainās, līdz kāds cits atjauninājums (sānjoslas
 * skaitītāji pēc 45 s) to pamodina. Ātrajos vērtējumos pēc 1,5 s pauzes tā atvērās 14 no 40, bez priekšielādes 37 no 40.
 * Atlikums ir pašā Next/React pārejā (to dara arī tiešs `router.push`), un to no lietotnes puses bez aizkaves nenovērš.
 * Priekšielāde te neko nedeva: datu tajā nebija.
 */
export function AdminLink({ prefetch = false, ...props }: ComponentProps<typeof Link>) {
  return <Link prefetch={prefetch} {...props} />;
}
