"use client";

import { useRef } from "react";
import { nextStableRowKeys } from "@/lib/iriss-stable-row-keys";

/**
 * Stabilas React atslēgas tabulu rindām (tikai UI; netiek serializētas workspace datos/PDF).
 * Pirms rindas dzēšanas izsauc `beforeRemove(index)`.
 */
export function useAdminStableRowKeys(rowCount: number) {
  const ref = useRef<string[]>(nextStableRowKeys([], rowCount));
  ref.current = nextStableRowKeys(ref.current, rowCount);
  return {
    keyAt(index: number): string {
      return ref.current[index] ?? `row-${index}`;
    },
    beforeRemove(index: number): void {
      ref.current = nextStableRowKeys(ref.current, rowCount - 1, index);
    },
  };
}