"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { ADMIN_MOBILE_MQ } from "@/lib/admin-mobile-shell";
import { adminViewportMatches } from "@/lib/admin-viewport-hint";

/** Čaula iOS slāņa lapām nosaka plašāku slieksni (1023 px); pārējās lapās paliek 767 px. */
export const AdminPhoneQueryContext = createContext<string>(ADMIN_MOBILE_MQ);

/**
 * Pārlūka loga platums no iepriekšējās lapas ielādes (sīkdatne `admin_vw`, nolasa serveris). `null` - nav zināms.
 * Ar to serveris uzreiz uzzīmē to pašu izkārtojumu, ko pārlūks: agrāk serveris vienmēr zīmēja datora koku, un
 * telefonā tūlīt pēc hidratācijas rindas tika nomainītas ar telefona variantu - pieskāriens, kas trāpīja tajā brīdī,
 * palika bez klikšķa (elements zem pirksta pazuda no DOM).
 */
export const AdminViewportHintContext = createContext<number | null>(null);

/**
 * Telefona izkārtojums (matchMedia). Pārlūkā vērtība ir zināma jau pirmajā renderēšanā: agrāk (useState(false) +
 * useEffect) telefonā vispirms uzzīmējās datora izkārtojums ar atvērtiem blokiem, tad tie sakļāvās - pasūtījuma
 * lapa nolēca (23.11). Serverī / hidratācijā - pēc `AdminViewportHintContext` (nav - `false`); ja tas atšķiras no
 * īstā platuma, React pārrenderē ar īsto vērtību.
 */
export function useAdminIsPhone(): boolean {
  const query = useContext(AdminPhoneQueryContext);
  const hint = useContext(AdminViewportHintContext);
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query],
  );
  const getServerSnapshot = useCallback(() => (hint == null ? false : adminViewportMatches(query, hint)), [query, hint]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, getServerSnapshot);
}
