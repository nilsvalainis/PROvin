"use client";

import { useEffect } from "react";
import { trackOrderStep } from "@/lib/order-steps-client";

/** Soļu skaitītājs: apmaksāts sākumlapas pasūtījums nonāca «Paldies» lapā. */
export function OrderThanksStep() {
  useEffect(() => trackOrderStep("thanks"), []);
  return null;
}
