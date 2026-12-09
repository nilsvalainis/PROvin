"use client";

import { leak } from "@/lib/__fixtures__/secret-leak-scan/client-env-leak/leaky-lib";

export function LeakyClient() {
  return <span>{leak()}</span>;
}