import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { advance, eject, surface } from "./escape.js";

function launch(options = {}) {
  return eject({
    p: new Vector3(0, 100, -320),
    time: 0,
    launch: 10,
    speed: 170,
    pitch: 0,
    yaw: 0,
    bank: 0,
    roll: 0,
    throttle: 0.56,
    max: 310,
    fuel: 100,
    ...options,
  });
}

test("seat launch, separation, inflation and steering authority", () => {
  const s = launch();
  advance(s, 0.3, 1);
  assert.equal(s.turn, 0);
  assert.ok(s.v.y > 15);
  advance(s, 0.28);
  assert.equal(s.phase, "Stabilising");
  advance(s, 1.35);
  assert.ok(s.seat && s.open > 0 && s.open < 1);
  advance(s, 2);
  assert.equal(s.phase, "Under canopy");
  const yaw = s.yaw;
  advance(s, 1, 1);
  assert.ok(s.yaw < yaw);
  assert.ok(s.jet.fuel < 100);
  assert.equal(s.jet.rotation.y, 0);
});
test("braking slows descent and delays touchdown without hovering", () => {
  const gliding = launch(),
    braking = launch();
  advance(gliding, 40, 0, 1);
  advance(braking, 40, 0, -1);
  assert.ok(braking.safe && gliding.safe);
  assert.ok(braking.landed > gliding.landed + 1);
  assert.ok(gliding.p.z < braking.p.z);
});
test("pilot touches down before jet, or jet impacts first in a dive", () => {
  const level = launch(),
    dive = launch({ pitch: -0.27 });
  advance(level, 26);
  assert.equal(level.surface, "Water");
  assert.equal(level.jet.end, undefined);
  const pos = level.p.clone();
  advance(level, 30);
  assert.ok(level.jet.ended > level.landed);
  assert.deepEqual(level.p, pos);
  advance(dive, 4);
  assert.equal(dive.jet.end, "Water");
  assert.ok(!dive.landed);
  advance(dive, 25);
  assert.ok(dive.safe);
});
test("upright deck launch succeeds, inverted low launch fails", () => {
  const deck = launch({ p: new Vector3(0, 14, 100), speed: 0, launch: 0 });
  const inverted = launch({
    p: new Vector3(0, 17, -250),
    bank: Math.PI,
    pitch: -0.4,
  });
  advance(deck, 10);
  advance(inverted, 1);
  assert.equal(deck.phase, "Deck landing");
  assert.equal(inverted.phase, "Ejection failed");
  assert.equal(inverted.open, 0);
  assert.equal(surface({ x: 28, z: 30 }, 0).kind, "Tower");
  assert.equal(surface({ x: 2000, z: -320 }, 0).kind, "Land");
});
test("range exit leaves the pilot under control", () => {
  const s = launch({ p: new Vector3(0, 500, -9180), bank: 0.4, roll: 0.2 });
  advance(s, 8, -1);
  assert.equal(s.jet.end, "Out of range");
  assert.ok(s.yaw > 1);
  assert.ok(s.clearance > 0);
});
test("high fast ejection delays inflation", () => {
  const s = launch({ p: new Vector3(0, 3500, 0), speed: 310, fuel: 0 });
  advance(s, 6);
  assert.equal(s.open, 0);
  advance(s, 20);
  assert.equal(s.open, 1);
});
test("frame rate does not change landing or impact", () => {
  function run(hz) {
    const s = launch({ pitch: -0.2, bank: 0.22 });
    for (let i = 0; i < 30 * hz; i++) advance(s, 1 / hz, 0.35, 0.13);
    return [s.landed, s.jet.ended, s.p, s.jet.p, s.phase];
  }
  assert.deepEqual(run(30), run(144));
});

test("pilot follows canopy bank with a damped delay and recovers after release", () => {
  const s = launch();
  advance(s, 4);
  advance(s, 0.55, 1);
  assert.ok(s.swing.bank < -0.08);
  assert.ok(Math.abs(s.swing.roll) < Math.abs(s.swing.bank));
  advance(s, 1.8, 1);
  assert.ok(s.swing.roll < -0.15);
  advance(s, 6);
  assert.ok(Math.abs(s.swing.roll) < 0.07);
});

test("braking and release produce consistent swing at different frame rates", () => {
  function simulate(hz) {
    const s = launch();
    for (let i = 0; i < 8 * hz; i++)
      advance(s, 1 / hz, 0.3, i < 5 * hz ? -1 : 0);
    return s.swing;
  }
  const slow = simulate(30),
    fast = simulate(144);
  for (const key of Object.keys(slow))
    assert.ok(Math.abs(slow[key] - fast[key]) < 0.005, key);
});
