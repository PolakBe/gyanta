import { test } from "node:test";
import assert from "node:assert/strict";
import { mix, layer, hoseVolume, batchPlan } from "./calc.mjs";

test("100:30 works from total, A, and B", () => {
  for (const [mode, amount] of [["total", 260], ["a", 200], ["b", 60]]) {
    const mixResult = mix(100, 30, mode, amount);
    for (const [key, expected] of Object.entries({ a: 200, b: 60, total: 260 })) {
      assert.ok(Math.abs(mixResult[key] - expected) < 1e-10);
    }
  }
});

test("ply area, areal weight, count and resin per dry fiber", () => {
  assert.deepEqual(layer(0.5, 200, 3, 60), { fiber: 300, resin: 180 });
  assert.deepEqual(layer(1, 200, 1, 125), { fiber: 200, resin: 250 });
});

test("round hose volume in ml and conversion to mass", () => {
  assert.ok(Math.abs(hoseVolume(1, 6) - 28.27433388) < 1e-8);
  assert.ok(Math.abs(hoseVolume(2, 6) * 1.1 - 62.20353454) < 1e-8);
});

test("max batches retain a remainder and count batches are even", () => {
  assert.deepEqual(batchPlan(260, "max", 100), { count: 3, regular: 100, last: 60 });
  assert.deepEqual(batchPlan(260, "count", 4), { count: 4, regular: 65, last: 65 });
  assert.deepEqual(batchPlan(60, "max", 100), { count: 1, regular: 60, last: 60 });
  assert.deepEqual(batchPlan(0.14, "max", 0.01), { count: 14, regular: 0.01, last: 0.01 });
  assert.equal(batchPlan(100.00000001, "max", 100).count, 2);
});

test("invalid inputs are rejected", () => {
  assert.throws(() => mix(100, 0, "total", 260));
  assert.throws(() => layer(1, 200, 1.5, 60));
  assert.throws(() => hoseVolume(1, -6));
  assert.throws(() => batchPlan(100, "count", 2.5));
});
