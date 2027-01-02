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
    assert.equal(r.lossPenalty, safe ? 50 : 450);
    assert.equal(r.total, safe ? 400 + bonus : 0);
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

test("Surviving aircraft loss costs up to 50 points before recovery rewards", () => {
  for (const [hits, penalty] of [
    [0, 0],
    [1, 25],
    [2, 50],
    [3, 50],
  ]) {
    const run = { ...newFlight(), missileKills: hits };
    const lost = score(run, 20, "outOfRange");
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

test("Ace speed tiers are exclusive and require a safe jet landing", () => {
  const ace = { ...newFlight(), gunKills: 18 };
  const base = score(ace, 25, "landed").total;
  for (const [time, bonus] of [
    [17999, 300],
    [18000, 200],
    [23999, 200],
    [24000, 100],
    [29999, 100],
    [30000, 50],
    [35999, 50],
    [36000, 0],
  ]) {
    const result = score(ace, 25, "landed", time);
    assert.equal(result.speedBonus, bonus);
    assert.equal(result.total, base + bonus);
    assert.equal(result.aceTime, time);
  }
  for (const outcome of ["lost", "survived", "precision", "failed"]) {
    assert.equal(score(ace, 25, outcome, 12000).aceTime, null);
  }
  assert.equal(score(flight, 25, "landed", 12000).speedBonus, 0);
  assert.equal(
    score({ ...ace, usedAssist: true }, 25, "landed", 12000).speedBonus,
    300,
  );
});

test("old records gain independent best times, including runs beyond six minutes", () => {
  const ace = { ...newFlight(), missileKills: 18 };
  let records = { best: 2000, targets: 18, medal: 4, flights: 4, landings: 2 };
  for (const [plane, time] of [
    ["F-35", 23000],
    ["Rafale", 37000],
    ["F-35", 21000],
    ["F-35", 25000],
  ]) {
    records = updateRecords(records, score(ace, 20, "landed", time), plane);
  }
  records = updateRecords(records, score(ace, 20, "lost", 9000), "F-35");
  assert.deepEqual(records.times, { "F-35": 21000, Rafale: 37000 });
  assert.equal(records.best, 2000);
});

test("Canyon medals and the one-time bonus count complete positions", () => {
  for (const [cleared, medal] of [0, 2, 2, 3, 3, 3, 4].entries()) {
    const run = newFlight(true);
    run.positions.fill(2).fill(3, 0, cleared);
    run.gunKills = 12 + cleared;
    const result = score(run, 30, "landed", 14000);
    assert.equal(result.medal, medal);
    assert.equal(result.objective, cleared ? 25 : 0);
    assert.equal(result.aceTime, cleared === 6 ? 14000 : null);
    for (const outcome of ["lost", "failed"]) {
      const fatal = score(run, 30, outcome);
      assert.equal(fatal.total, 0);
      assert.equal(fatal.medal, cleared ? 1 : 0);
    }
  }
});
