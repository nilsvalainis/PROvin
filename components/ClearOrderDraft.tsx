"use client";

import { useEffect } from "react";
import { clearOrderDraft } from "@/lib/order-draft";

/** `/paldies`: apmaksa izdevusies - saglabāto pasūtījuma melnrakstu notīra. */
export function ClearOrderDraft() {
  useEffect(() => {
    clearOrderDraft();
  }, []);
  return null;
}
