/** Vienota produkcijas vide (saskan ar `lib/admin-auth.ts` `isProduction`). */
export function isProductionRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
}