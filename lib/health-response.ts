export type HealthResponseBody = {
  ok: true;
  commitSha: string;
  laiks: string;
};

export function resolveHealthCommitSha(env: Readonly<Record<string, string | undefined>> = process.env): string {
  const sha = env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (sha && /^[a-f0-9]{7,40}$/i.test(sha)) return sha.toLowerCase();
  return "unknown";
}

export function buildHealthResponseBody(
  nowMs = Date.now(),
  env: Readonly<Record<string, string | undefined>> = process.env,
): HealthResponseBody {
  return {
    ok: true,
    commitSha: resolveHealthCommitSha(env),
    laiks: new Date(nowMs).toISOString(),
  };
}