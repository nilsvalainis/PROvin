"use client";

import { useEffect, useState } from "react";

/** Klients gatavs - portāliem un `document` piekļuvei (SSR atgriež `null`). */
export function useClientMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}