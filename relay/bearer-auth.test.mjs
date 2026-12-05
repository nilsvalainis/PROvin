import assert from "node:assert/strict";
import test from "node:test";

import { bearerTokenMatches } from "./bearer-auth.mjs";

const TOKEN = "relay-test-token-16ch";

test("bearerTokenMatches: tukšs gaidītais tokens nekad nedod OK", () => {
  assert.equal(bearerTokenMatches(`Bearer ${TOKEN}`, TOKEN), true);
  assert.equal(bearerTokenMatches(`Bearer ${TOKEN}`, ""), false);
  assert.equal(bearerTokenMatches("Bearer ", ""), false);
  assert.equal(bearerTokenMatches("Bearer ", undefined), false);
  assert.equal(bearerTokenMatches(`Bearer ${TOKEN}`, undefined), false);
});