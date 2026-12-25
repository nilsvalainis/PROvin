"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { ADMIN_MOBILE_MQ } from "@/lib/admin-mobile-shell";

/** Čaula iOS slāņa lapām nosaka plašāku slieksni (1023 px); pārējās lapās paliek 767 px. */
export const AdminPhoneQueryContext = createContext<string>(ADMIN_MOBILE_MQ);

const getServerSnapshot = () => false;

/**
 * Telefona izkārtojums (matchMedia). Pārlūkā vērtība ir zināma jau pirmajā renderēšanā: agrāk (useState(false) +
 * useEffect) telefonā vispirms uzzīmējās datora izkārtojums ar atvērtiem blokiem, tad tie sakļāvās - pasūtījuma
 * lapa nolēca (23.11). Serverī / hidratācijā - `false`, tad React pārrenderē ar īsto vērtību.
 */
export function useAdminIsPhone(): boolean {
  const query = useContext(AdminPhoneQueryContext);
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, getServerSnapshot);
}
