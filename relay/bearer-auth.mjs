import { timingSafeEqual } from "node:crypto";

/** `Authorization: Bearer <token>` salīdzinājums konstantā laikā (releju serveriem). */
export function bearerTokenMatches(authorizationHeader, expectedToken) {
  const expected = String(expectedToken ?? "");
  if (!expected) return false;
  const header = String(authorizationHeader ?? "");
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}