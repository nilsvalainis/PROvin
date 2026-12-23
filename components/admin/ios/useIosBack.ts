"use client";

import { useEffect, useRef } from "react";
import { iosBackStack } from "@/lib/admin-ios-back";

/** Kamēr `active`, telefona «atpakaļ» izsauc `onBack`. Atgriež to pašu aizvēršanu pogai. */
export function useIosBack(active: boolean, onBack: () => void): () => void {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => {
    if (!active) return;
    return iosBackStack().open(() => cb.current());
  }, [active]);
  return onBack;
}
