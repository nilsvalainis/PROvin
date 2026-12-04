import assert from "node:assert/strict";
import test from "node:test";

import { envToken, shouldReadPublic } from "./policy.mjs";

test("envToken drops an inline systemd comment", () => {
  assert.equal(envToken("chrome          # sistēmas Google Chrome", "chromium"), "chrome");
  assert.equal(envToken("", "chrome"), "chrome");
  assert.equal(envToken(undefined, "chrome"), "chrome");
});

test("public fallback also runs when auto-login returns error", () => {
  assert.equal(shouldReadPublic("autobid", "login_required", false), true);
  assert.equal(shouldReadPublic("autobid", "error", false), true);
  assert.equal(shouldReadPublic("openlane", "error", true), true);
  assert.equal(shouldReadPublic("openlane", "error", false), false);
  assert.equal(shouldReadPublic("openlane", "ok", true), false);
  assert.equal(shouldReadPublic("auto1", "error", true), false);
  assert.equal(shouldReadPublic("auto1", "login_required", true), false);
  assert.equal(shouldReadPublic("ecarstrade", "login_required", false), true);
  assert.equal(shouldReadPublic("ecarstrade", "error", false), true);
});


test("envPositiveInt: systemd komentārs, teksts un 0 dod noklusējumu, nevis NaN", async () => {
  const { envPositiveInt } = await import("./policy.mjs");
  assert.equal(envPositiveInt("400 # dienas limits", 7), 400);
  assert.equal(envPositiveInt("abc", 400), 400);
  assert.equal(envPositiveInt("", 400), 400);
  assert.equal(envPositiveInt(undefined, 400), 400);
  assert.equal(envPositiveInt("0", 400), 400);
  assert.equal(envPositiveInt("-5", 400), 400);
  assert.equal(envPositiveInt("12.7", 400), 12);
  assert.equal(envPositiveInt("9", 2, 3), 3);
  assert.ok(Number.isFinite(envPositiveInt("400 # komentārs", 1)));
});

test("FetchBackoff: 3 kļūdas -> pauze, pauze dubultojas, veiksme nodzēš", async () => {
  const { FetchBackoff } = await import("./policy.mjs");
  let t = 1_000_000;
  const b = new FetchBackoff({ threshold: 3, baseMs: 60_000, maxMs: 200_000, now: () => t });
  const err = { status: "error", note: "HTTP 405" };
  assert.equal(b.record("ecarstrade", err), "");
  assert.equal(b.record("ecarstrade", err), "");
  assert.equal(b.blocked("ecarstrade"), null);
  assert.ok(b.record("ecarstrade", err));
  assert.equal(b.blocked("ecarstrade")?.status, "error");
  assert.equal(b.blocked("autobid"), null);
  t += 60_001;
  assert.equal(b.blocked("ecarstrade"), null);
  assert.ok(b.record("ecarstrade", { status: "login_required", note: "x" }));
  assert.equal(b.blocked("ecarstrade")?.status, "login_required");
  t += 60_001;
  assert.ok(b.blocked("ecarstrade"), "otrā pauze ir 2x garāka");
  t += 60_000;
  assert.equal(b.blocked("ecarstrade"), null);
  assert.ok(b.record("ecarstrade", err));
  t += 199_999;
  assert.ok(b.blocked("ecarstrade"), "maxMs griesti");
  t += 2;
  assert.equal(b.record("ecarstrade", { status: "ok", itemCount: 3 }), "");
  assert.equal(b.blocked("ecarstrade"), null);
  assert.equal(b.record("ecarstrade", err), "");
});

test("FetchBackoff: ok ar 0 auto un nezināmi statusi neskaitās", async () => {
  const { FetchBackoff } = await import("./policy.mjs");
  const b = new FetchBackoff({ threshold: 1, baseMs: 1000, now: () => 0 });
  assert.equal(b.record("autobid", { status: "ok", itemCount: 0 }), "");
  assert.equal(b.record("autobid", { status: "weird" }), "");
  assert.equal(b.blocked("autobid"), null);
});
