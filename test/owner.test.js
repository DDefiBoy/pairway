import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isOwner, matches } from "../src/ui/owner.js";

test("the hidden pages stay closed without the right key", async () => {
  assert.equal(isOwner(), false);
  for (const key of [undefined, null, "", "wrong", "0".repeat(32)]) assert.equal(await matches(key), false);
});

test("the private link is never committed", () => {
  assert.match(readFileSync(new URL("../.gitignore", import.meta.url), "utf8"), /^owner-link\.txt$/m);
});
