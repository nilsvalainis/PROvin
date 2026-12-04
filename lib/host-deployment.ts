import type { NextResponse } from "next/server";
import { hostnameFromHostHeader } from "@/lib/b2b-demo-host";

export type HostDeploymentEnv = { VERCEL_ENV?: string };

export const PREVIEW_INDEXING_ROBOTS_TAG = "noindex, nofollow" as const;

export function isVercelAppHostname(host: string | null | undefined): boolean {
  return hostnameFromHostHeader(host).endsWith(".vercel.app");
}

export function isNonProductionVercelDeployment(env: HostDeploymentEnv = process.env as HostDeploymentEnv): boolean {
  const vercelEnv = env.VERCEL_ENV?.trim();
  if (!vercelEnv) return false;
  return vercelEnv !== "production";
}

/** Preview indeksācija: `*.vercel.app` vai Vercel deployment, kas nav production. */
export function shouldBlockPublicIndexing(
  host: string | null | undefined,
  env: HostDeploymentEnv = process.env as HostDeploymentEnv,
): boolean {
  if (isVercelAppHostname(host)) return true;
  return isNonProductionVercelDeployment(env);
}

export function applyPreviewIndexingHeaders(
  response: NextResponse,
  host: string | null | undefined,
  env: HostDeploymentEnv = process.env as HostDeploymentEnv,
): NextResponse {
  if (!shouldBlockPublicIndexing(host, env)) return response;
  if (!response.headers.has("x-robots-tag")) {
    response.headers.set("X-Robots-Tag", PREVIEW_INDEXING_ROBOTS_TAG);
  }
  return response;
}