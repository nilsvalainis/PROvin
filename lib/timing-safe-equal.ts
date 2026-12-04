const textEncoder = new TextEncoder();

/** Salīdzina baitu masīvus konstantā laikā (bez agrīnas atgriešanās pēc pirmā atšķirības baita). */
export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

/** UTF-8 virkņu salīdzinājums konstantā laikā (atšķirīgs garums -> false). */
export function timingSafeEqualUtf8(a: string, b: string): boolean {
  try {
    return timingSafeEqualBytes(textEncoder.encode(a), textEncoder.encode(b));
  } catch {
    return false;
  }
}