export function leak(): string {
  return process.env.STRIPE_SECRET_KEY ?? "";
}