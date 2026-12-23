"use client";

import { shouldEnablePublicSiteAnalytics } from "@/lib/analytics-public-scope";
import { newOrderSteps, type OrderStep } from "@/lib/order-steps";

/**
 * Viens solis vienā apmeklējumā (cilnes `sessionStorage`, kā bloga lasījumiem). Soļus sakrāj un nosūta, kad lapu pamet
 * vai paslēpj: viens pieprasījums un viens krātuves raksts visiem soļiem kopā, nevis katram savs.
 */
const SEEN_KEY = "provin-order-steps";
const seen = new Set<string>();
let queue: OrderStep[] = [];
let listening = false;

function flush() {
  if (!queue.length) return;
  const body = JSON.stringify({ steps: queue });
  queue = [];
  try {
    if (navigator.sendBeacon?.("/api/order-steps", new Blob([body], { type: "application/json" }))) return;
  } catch {
    /* mēģina ar fetch */
  }
  void fetch("/api/order-steps", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {
    /* uzskaite nedrīkst traucēt */
  });
}

export function trackOrderStep(step: OrderStep): void {
  if (!shouldEnablePublicSiteAnalytics(window.location.pathname, window.location.hostname)) return;
  try {
    for (const s of (sessionStorage.getItem(SEEN_KEY) ?? "").split(",")) seen.add(s);
  } catch {
    /* privātais režīms: skaita vienreiz lapas ielādē */
  }
  const steps = newOrderSteps(step, seen);
  if (!steps.length) return;
  for (const s of steps) seen.add(s);
  queue.push(...steps);
  try {
    sessionStorage.setItem(SEEN_KEY, [...seen].filter(Boolean).join(","));
  } catch {
    /* ignore */
  }
  if (listening) return;
  listening = true;
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}
