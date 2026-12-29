"use client";

import { useContext, useEffect, useRef } from "react";
import { iosBackStack } from "@/lib/admin-ios-back";
import { ADMIN_IOS_MQ } from "@/lib/admin-mobile-shell";
import { AdminPhoneQueryContext, useAdminIsPhone } from "@/lib/use-admin-is-phone";

/**
 * Kamēr `active`, telefona «atpakaļ» izsauc `onBack`. Atgriež to pašu aizvēršanu pogai.
 * Ja `onBack` atgriež `false` (piem. logs tieši sūta), slānis paliek un nākamais «atpakaļ» atkal nāk šurp.
 */
export function useIosBack(active: boolean, onBack: () => void | false): () => void {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => {
    if (!active) return;
    let release = () => {};
    const arm = () => {
      release = iosBackStack().open(() => {
        if (cb.current() === false) arm();
      });
    };
    arm();
    return () => release();
  }, [active]);
  return onBack;
}

/**
 * Esošie logi (sūtīšana, Copilot, frāzes, foto) iOS slāņa lapās telefonā: «atpakaļ» aizver logu, nevis apakšlapu vai
 * pasūtījumu zem tā. Datorā un pārējās lapās neko nedara.
 */
export function useIosDialogBack(open: boolean, onClose: () => void, busy = false): void {
  const iosPage = useContext(AdminPhoneQueryContext) === ADMIN_IOS_MQ;
  const phone = useAdminIsPhone();
  useIosBack(open && iosPage && phone, () => {
    if (busy) return false;
    onClose();
  });
}
