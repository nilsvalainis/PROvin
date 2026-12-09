import { describe, expect, it } from "vitest";
import {
  isStaffSessionPasswordCurrent,
  staffPasswordPvForHash,
  staffPasswordVersion,
} from "@/lib/staff-session-pv";

describe("staff sesijas pv", () => {
  const hashA = "scrypt$salt$aaaa";
  const hashB = "scrypt$salt$bbbb";
  const pvA = staffPasswordVersion(hashA);

  it("pārejas periods: lietotājs bez passwordPv pieņem sesiju bez pv", () => {
    expect(isStaffSessionPasswordCurrent(undefined, { passwordHash: hashA })).toBe(true);
    expect(isStaffSessionPasswordCurrent(pvA, { passwordHash: hashA })).toBe(true);
  });

  it("pēc passwordPv uzstādīšanas: tikai atbilstošs cookie pv", () => {
    const user = { passwordHash: hashA, passwordPv: pvA };
    expect(isStaffSessionPasswordCurrent(pvA, user)).toBe(true);
    expect(isStaffSessionPasswordCurrent(undefined, user)).toBe(false);
    expect(isStaffSessionPasswordCurrent(staffPasswordVersion(hashB), user)).toBe(false);
  });

  it("staffPasswordPvForHash atbilst staffPasswordVersion", () => {
    expect(staffPasswordPvForHash(hashA)).toBe(pvA);
  });
});