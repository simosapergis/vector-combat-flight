import test from "node:test";
import assert from "node:assert/strict";
import {
  score,
  escapeOutcome,
  combat,
  newFlight,
  returnReserve,
  updateRecords,
} from "./scoring.js";

const flight = { gunKills: 5, missileKills: 7, rounds: 350, missiles: 14 };
test("Gold example includes all seven contributions exactly once", () => {
  const r = score(flight, 30, "landed");
  assert.deepEqual(
    [
      r.gun,
      r.missile,
      r.objective,
      r.reward,
      r.roundsBonus,
      r.missileBonus,
      r.fuelBonus,
    ],
    [250, 175, 25, 150, 14, 28, 15],
  );
  assert.equal(r.total, 657);
  assert.equal(r.medal, 3);
  assert.equal(combat(flight).points, 450);
});
test("Medal boundaries and efficiency eligibility", () => {
  for (const [kills, medal] of [
    [0, 0],
    [2, 0],
    [3, 2],
    [9, 2],
    [10, 3],
    [17, 3],
    [18, 4],
  ]) {
    const run = { ...newFlight(), gunKills: kills, rounds: 499 };
    const r = score(run, 39.99, "landed");
    assert.equal(r.medal, medal);
    assert.equal(
      r.total,
      kills * 50 + 150 + (kills >= 3 ? 25 + 19 + 48 + 19 : 0),
    );
    assert.equal(score(run, 0, "lost").medal, kills >= 3 ? 1 : 0);
  }
});
test("Parachute bonuses require safe touchdown and never stack with jet bonuses", () => {
  for (const [safe, surface, bonus] of [
    [true, "Water", 25],
    [true, "Land", 25],
    [true, "Deck", 50],
    [false, "Deck", 0],
    [false, "Water", 0],
  ]) {
    const r = score(flight, 90, escapeOutcome({ safe, surface }));
    assert.equal(r.lossPenalty, 50);
    assert.equal(r.total, 400 + bonus);
    assert.equal(r.medal, 1);
    assert.equal(r.landed, false);
  }
});
test("Records retain the best flight after a crash", () => {
  const previous = {
    best: 607,
    targets: 12,
    medal: 3,
    flights: 1,
    landings: 1,
  };
  assert.deepEqual(updateRecords(previous, score(newFlight(), 100, "lost")), {
    ...previous,
    flights: 2,
  });
});
test("Reserves include an approach and increase with distance", () => {
  assert.ok(returnReserve(0, 310) > 0);
  assert.ok(returnReserve(8000, 310) > returnReserve(1000, 310));
  assert.ok(returnReserve(8000, 310) > returnReserve(8000, 380));
});

test("Aircraft loss is capped at combat points and preserves recovery rewards", () => {
  for (const [hits, penalty] of [
    [0, 0],
    [1, 25],
    [2, 50],
    [3, 50],
  ]) {
    const run = { ...newFlight(), missileKills: hits };
    const lost = score(run, 20, "lost");
    assert.equal(lost.lossPenalty, penalty);
    assert.equal(lost.total, hits === 3 ? 50 : 0);
    assert.equal(score(run, 20, "survived").total, lost.total + 25);
    assert.equal(score(run, 20, "precision").total, lost.total + 50);
    assert.equal(score(run, 20, "landed").lossPenalty, 0);
  }
});

test("Only a fully manual touchdown earns the extra 100", () => {
  const assisted = { ...flight, usedAssist: true };
  const r = score(assisted, 30, "landed");
  assert.equal(r.label, "Assisted landing");
  assert.equal(r.reward, 50);
  assert.equal(r.total, 557);
  assert.equal(r.medal, 3);
  assert.equal(score(newFlight(), 90, "landed").reward, 150);
  assert.equal(
    score(assisted, 30, "lost").total,
    score(flight, 30, "lost").total,
  );
});

test("Only locked efficiency reports missed points, even when the value is zero", () => {
  const run = {
    ...newFlight(),
    gunKills: 2,
    missileKills: 6,
    rounds: 595,
    missiles: 16,
  };
  const splash = score(run, 89, "survived");
  assert.equal(splash.missedEfficiency, 99);
  assert.equal(splash.total, 250);
  const landed = score(run, 89, "landed");
  assert.equal(landed.missedEfficiency, null);
  assert.equal(
    landed.roundsBonus + landed.missileBonus + landed.fuelBonus,
    splash.missedEfficiency,
  );
  assert.equal(
    score({ ...run, rounds: 0, missiles: 0 }, 0, "lost").missedEfficiency,
    0,
  );
  assert.equal(
    score({ ...run, rounds: 0, missiles: 0 }, 0, "landed").missedEfficiency,
    null,
  );
});
