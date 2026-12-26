import assert from "node:assert/strict";
import test from "node:test";
import { topSet } from "./format.js";

test("the heaviest set wins, and more reps break a tie", () => {
  const best = { reps: 12, weight: 0 };
  assert.equal(topSet([{ reps: 5, weight: 0 }, best, { reps: 8, weight: 0 }]), best);
  const heavy = { reps: 3, weight: 100 };
  assert.equal(topSet([{ reps: 10, weight: 80 }, heavy]), heavy);
});
