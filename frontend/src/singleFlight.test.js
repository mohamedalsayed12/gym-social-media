import assert from "node:assert/strict";
import test from "node:test";
import { singleFlight } from "./singleFlight.js";

test("concurrent calls share one execution", async () => {
  let runs = 0;
  const go = singleFlight(async () => {
    runs += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return runs;
  });
  const [first, second] = await Promise.all([go(), go()]);
  assert.equal(runs, 1);
  assert.equal(first, 1);
  assert.equal(second, 1);
});

test("a later call runs again", async () => {
  let runs = 0;
  const go = singleFlight(async () => {
    runs += 1;
    return runs;
  });
  assert.equal(await go(), 1);
  assert.equal(await go(), 2);
});
