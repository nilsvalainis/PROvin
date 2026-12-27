"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const TICK_MS = 60_000;

/** `null` - nav nodrošinātāja (piem. testā): tad lieto pārlūka pulksteni. */
const AdminNowContext = createContext<number | null>(null);

/**
 * Kopīgs «tagad» admina termiņu tekstiem («47 h 2 min», drukas virsraksts ar laiku).
 * Pirmā renderēšana (serverī un hidratācijā) lieto servera laiku `serverNowMs`, tāpēc teksts sakrīt
 * un React nepārzīmē koku (agrāk ap minūtes robežu vai ar nobīdītu telefona pulksteni bija #418 un
 * rindas DOM tika nomainīts zem pirksta). Pārlūka pulkstenis - no nākamās minūtes sākuma, tad ik minūti.
 * Ne uzreiz pēc ielādes: konteksta maiņa, kamēr straumētā lapas daļa vēl hidratējas, liek React to
 * uzzīmēt no jauna (tas pats DOM nomaiņas efekts).
 */
export function AdminAuditDeadlineTickProvider({ children, serverNowMs }: { children: ReactNode; serverNowMs?: number }) {
  const [now, setNow] = useState(() => serverNowMs ?? Date.now());

  useEffect(() => {
    let id = 0;
    const first = window.setTimeout(() => {
      setNow(Date.now());
      id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    }, TICK_MS - (Date.now() % TICK_MS));
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  return <AdminNowContext.Provider value={now}>{children}</AdminNowContext.Provider>;
}

/** «Tagad» (ms), kas mainās ik minūti; renderēšanā lieto šo, nevis `Date.now()`. */
export function useAdminNow(): number {
  return useContext(AdminNowContext) ?? Date.now();
}

/** Vecais nosaukums: vērtība mainās ik minūti, tāpēc der arī kā pārrenderēšanas signāls. */
export const useAdminAuditDeadlineTick = useAdminNow;
