/**
 * Admin un IRISS darbinieku sesiju sīkdatņu atribūti (kopīga vieta testiem un route handleriem).
 */

export type SessionCookieOptions = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
};

export function sessionCookieSecureInProduction(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production";
}

export function buildAdminSessionCookieOptions(maxAgeSec: number, env: NodeJS.ProcessEnv = process.env): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: sessionCookieSecureInProduction(env),
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSec,
  };
}

export function buildStaffSessionCookieOptions(maxAgeSec: number, env: NodeJS.ProcessEnv = process.env): SessionCookieOptions {
  return buildAdminSessionCookieOptions(maxAgeSec, env);
}