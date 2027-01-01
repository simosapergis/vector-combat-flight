import test from "node:test";
import assert from "node:assert/strict";
import { radarPoint } from "./radar.js";

const pilot = { x: 200, y: 1200, z: 300 };
const north = { x: 200, y: 30, z: -1700 };

test("the radar rotates contacts around the pilot as heading changes", () => {
  const ahead = radarPoint(pilot, north, 0, 6000);
  assert.equal(ahead.x, 0);
  assert.ok(ahead.y < 0);
  const left = radarPoint(pilot, north, -Math.PI / 2, 6000);
  assert.ok(left.x < 0);
  assert.ok(Math.abs(left.y) < 1e-10);
  const behind = radarPoint(pilot, north, Math.PI, 6000);
  assert.equal(behind.y, -ahead.y);
  const right = radarPoint(pilot, north, Math.PI / 2, 6000);
  assert.equal(right.x, -left.x);
});

test("distance uses the ground plane and scales with the displayed range", () => {
  const near = radarPoint(pilot, north, 0, 6000);
  const wide = radarPoint(pilot, { ...north, y: 500 }, 0, 12000);
  assert.equal(wide.y, near.y / 2);
});
