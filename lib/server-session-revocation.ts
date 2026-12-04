import "server-only";

import { createHash } from "node:crypto";
import { resolveRateLimitRedis } from "@/lib/rate-limit";
import { envAdminId } from "@/lib/staff-store";

export const SESSION_REVOKED_PREFIX = "provin:sess:revoked:";
export const SESSION_VER_PREFIX = "provin:sess:ver:";

const REDIS_TIMEOUT_MS = 400;
/** Pozitīva (derīga) pārbaude īslaicīgi atmiņā; anulēti tokeni netiek kešoti. */
const POSITIVE_CACHE_MS = 5000;

type RedisRestConfig = { url: string; token: string };

export type SessionRevocationOpts = {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  nowMs?: number;
};

const positiveCache = new Map<string, number>();

function cacheKeyForToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionTokenRevocationRedisKey(token: string): string {
  return `${SESSION_REVOKED_PREFIX}${cacheKeyForToken(token)}`;
}

export function sessionVersionRedisKey(scopeId: string): string {
  return `${SESSION_VER_PREFIX}${scopeId}`;
}

function cfg(opts?: SessionRevocationOpts): RedisRestConfig | null {
  return resolveRateLimitRedis(opts?.env);
}

async function redisPipeline(
  redis: RedisRestConfig,
  commands: (string | number)[][],
  fetchImpl: typeof fetch,
): Promise<unknown[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REDIS_TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${redis.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${redis.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: unknown }[];
    return data.map((row) => row.result);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function ttlSecondsUntil(expMs: number, nowMs: number): number {
  const sec = Math.ceil((expMs - nowMs) / 1000);
  return Math.max(1, Math.min(sec, 60 * 60 * 24 * 400));
}

/** Anulē konkrētu parakstītu tokenu līdz tā `exp`. Bez Redis - neko nedara (fail-open). */
export async function revokeSignedSessionToken(
  token: string,
  expMs: number,
  opts: SessionRevocationOpts = {},
): Promise<void> {
  const redis = cfg(opts);
  if (!redis) return;
  const nowMs = opts.nowMs ?? Date.now();
  const key = sessionTokenRevocationRedisKey(token);
  const ttl = ttlSecondsUntil(expMs, nowMs);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const hashed = cacheKeyForToken(token);
  positiveCache.delete(hashed);
  positiveCache.delete(`b2b:${hashed}`);
  await redisPipeline(redis, [["SET", key, "1", "EX", ttl]], fetchImpl);
}

/** Vai token ir anulēts. Bez Redis - vienmēr `false` (fail-open). */
export async function isSignedSessionTokenRevoked(token: string, opts: SessionRevocationOpts = {}): Promise<boolean> {
  const redis = cfg(opts);
  if (!redis) return false;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const results = await redisPipeline(redis, [["GET", sessionTokenRevocationRedisKey(token)]], fetchImpl);
  if (!results) return false;
  return results[0] != null && String(results[0]) !== "";
}

export async function readSessionVersion(scopeId: string, opts: SessionRevocationOpts = {}): Promise<number> {
  const redis = cfg(opts);
  if (!redis) return 0;
  const results = await redisPipeline(
    redis,
    [["GET", sessionVersionRedisKey(scopeId)]],
    opts.fetchImpl ?? fetch,
  );
  if (!results) return 0;
  const n = Number(results[0]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export async function bumpSessionVersion(scopeId: string, opts: SessionRevocationOpts = {}): Promise<number> {
  const redis = cfg(opts);
  if (!redis) return 0;
  positiveCache.clear();
  const results = await redisPipeline(redis, [["INCR", sessionVersionRedisKey(scopeId)]], opts.fetchImpl ?? fetch);
  const n = Number(results?.[0]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export async function readEnvAdminSessionVersion(opts: SessionRevocationOpts = {}): Promise<number> {
  return readSessionVersion(envAdminId(), opts);
}

export async function bumpEnvAdminSessionVersion(opts: SessionRevocationOpts = {}): Promise<number> {
  return bumpSessionVersion(envAdminId(), opts);
}

function tokenVersionAccepts(current: number, tokenVer: number | undefined): boolean {
  if (current <= 0) return true;
  if (tokenVer === undefined) return false;
  return tokenVer >= current;
}

/**
 * Viena Upstash pipeline (viens tīkla izsaukums): anulējums + env admin versija.
 * Kešs tikai derīgam rezultātam ≤ 5 s; logout anulē kešu šim tokenam.
 */
export async function isEnvAdminPasswordSessionLive(
  token: string,
  payload: { exp: number; ver?: number },
  opts: SessionRevocationOpts = {},
): Promise<boolean> {
  const redis = cfg(opts);
  if (!redis) return true;
  const nowMs = opts.nowMs ?? Date.now();
  if (payload.exp <= nowMs) return false;

  const cacheKey = cacheKeyForToken(token);
  const cachedUntil = positiveCache.get(cacheKey);
  if (cachedUntil != null && cachedUntil > nowMs) return true;

  const fetchImpl = opts.fetchImpl ?? fetch;
  const results = await redisPipeline(
    redis,
    [
      ["GET", sessionTokenRevocationRedisKey(token)],
      ["GET", sessionVersionRedisKey(envAdminId())],
    ],
    fetchImpl,
  );
  if (!results) return true;

  const revoked = results[0] != null && String(results[0]) !== "";
  if (revoked) return false;

  const currentVer = Number(results[1]);
  const ver = Number.isFinite(currentVer) && currentVer >= 0 ? currentVer : 0;
  const tokenVer = payload.ver;
  if (!tokenVersionAccepts(ver, tokenVer)) return false;

  positiveCache.set(cacheKey, nowMs + POSITIVE_CACHE_MS);
  return true;
}

/** B2B partnera sesijai: tikai konkrētā tokena anulējums (bez versijas). */
export async function isB2bPartnerSessionTokenLive(
  token: string,
  payload: { exp: number },
  opts: SessionRevocationOpts = {},
): Promise<boolean> {
  const redis = cfg(opts);
  if (!redis) return true;
  const nowMs = opts.nowMs ?? Date.now();
  if (payload.exp <= nowMs) return false;

  const cacheKey = `b2b:${cacheKeyForToken(token)}`;
  const cachedUntil = positiveCache.get(cacheKey);
  if (cachedUntil != null && cachedUntil > nowMs) return true;

  const revoked = await isSignedSessionTokenRevoked(token, opts);
  if (revoked) return false;

  positiveCache.set(cacheKey, nowMs + POSITIVE_CACHE_MS);
  return true;
}

/** Testiem: iztukšot iekšējo pozitīvo kešu. */
export function resetSessionRevocationPositiveCacheForTests(): void {
  positiveCache.clear();
}