import { timingSafeEqual } from "node:crypto";

/** UTF-8 virkņu salīdzinājums konstantā laikā (atšķirīgs garums -> false bez `timingSafeEqual`). */
export function timingSafeEqualUtf8(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}