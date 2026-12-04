import type { SecretLeakFinding } from "./secret-leak-scan";

/** Zināmais parāds (P2). Jaunus trūkumus pievieno šeit ar pārskatīšanu. */
export const KNOWN_SECRET_LEAK_DEBT: readonly SecretLeakFinding[] = [] as const;

export const KNOWN_SECRET_LEAK_DEBT_COUNT = KNOWN_SECRET_LEAK_DEBT.length;