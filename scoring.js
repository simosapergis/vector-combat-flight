export const aircraft = ["F-35", "Rafale", "Mirage 2000"];
export const speedTiers = [
  { minutes: 3, points: 300 },
  { minutes: 4, points: 200 },
  { minutes: 5, points: 100 },
  { minutes: 6, points: 50 },
];

export function formatTime(centiseconds, showFraction = true) {
  const pad = (value) => String(value).padStart(2, "0");
  const minutes = Math.floor(centiseconds / 6000);
  const seconds = Math.floor(centiseconds / 100) % 60;
  const fraction = showFraction ? "." + pad(centiseconds % 100) : "";
  return pad(minutes) + ":" + pad(seconds) + fraction;
}

export const loadout = { rounds: 600, missiles: 24 };
export const medals = ["No medal", "Bronze", "Silver", "Gold", "Ace"];
export const goals = [
  "Destroy 3 targets for Bronze.",
  "Land the jet safely with 3+ targets for Silver.",
  "Destroy 10 targets and land safely for Gold.",
  "Destroy all 18 targets and land safely for Ace.",
  "Ace achieved. Try more gun kills for a higher score.",
];

export const canyonGoals = [
  "Clear one position for Bronze.",
  "Clear one position and land safely for Silver.",
  "Clear three positions and land safely for Gold.",
  "Clear all six positions and land safely for Ace.",
  goals[4],
];

export function newFlight(canyon = false) {
  return {
    positions: canyon ? Array(6).fill(0) : null,
    ...loadout,
    usedAssist: false,
    gunKills: 0,
    missileKills: 0,
  };
}

export const fuelBurn = (throttle) => 0.13 + 0.34 * throttle;

// Cruise home at 56% power. Allow 45 seconds for turning and lining up.
export function returnReserve(distance, maxSpeed) {
  return Math.ceil(fuelBurn(0.56) * (distance / (0.56 * maxSpeed) + 45));
}

export function combat(flight) {
  const hits = flight.gunKills + flight.missileKills;
  const gun = flight.gunKills * 50,
    missile = flight.missileKills * 25;
  const cleared = flight.positions?.filter((count) => count === 3).length;
  const objective = (cleared === undefined ? hits >= 3 : cleared > 0) ? 25 : 0;
  return {
    cleared,
    hits,
    gun,
    missile,
    objective,
    points: gun + missile + objective,
  };
}

export function escapeOutcome({ safe, surface }) {
  if (!safe) return "failed";
  return surface === "Deck" ? "precision" : "survived";
}

const outcomes = {
  landed: ["Manual landing", 150],
  assisted: ["Assisted landing", 50],
  precision: ["Deck parachute landing", 50],
  survived: ["Pilot survived", 25],
  failed: ["Failed ejection", 0],
  lost: ["Aircraft lost", 0],
  outOfRange: ["Left the training range", 0],
};

export function score(flight, fuel, outcome, elapsed = 0) {
  const result = combat(flight);
  const landed = outcome === "landed";
  const [label, reward] =
    outcomes[landed && flight.usedAssist ? "assisted" : outcome];
  const fatal = outcome === "lost" || outcome === "failed";
  const lossPenalty = landed ? 0 : fatal ? result.points : Math.min(50, result.points);
  const eligible = landed && result.objective > 0;
  const gold = result.cleared === undefined ? result.hits >= 10 : result.cleared >= 3;
  const ace = result.cleared === undefined ? result.hits === 18 : result.cleared === 6;
  let medal = 0;
  if (result.objective) medal = 1;
  if (eligible) medal = ace ? 4 : gold ? 3 : 2;
  const aceTime =
    medal === 4 && Number.isSafeInteger(elapsed) && elapsed > 0
      ? elapsed
      : null;
  const speedBonus =
    aceTime === null
      ? 0
      : (speedTiers.find(({ minutes }) => aceTime < minutes * 6000)?.points ??
        0);
  const roundsValue = Math.floor(flight.rounds / 25);
  const missileValue = flight.missiles * 2;
  const fuelValue = Math.floor(fuel / 2);
  const roundsBonus = eligible ? roundsValue : 0;
  const missileBonus = eligible ? missileValue : 0;
  const fuelBonus = eligible ? fuelValue : 0;
  return {
    ...result,
    fatal,
    aceTime,
    speedBonus,
    label,
    reward,
    lossPenalty,
    missedEfficiency: eligible ? null : roundsValue + missileValue + fuelValue,
    landed,
    medal,
    roundsBonus,
    missileBonus,
    fuelBonus,
    total:
      result.points -
      lossPenalty +
      reward +
      roundsBonus +
      missileBonus +
      fuelBonus +
      speedBonus,
  };
}

export function updateRecords(previous, result, plane) {
  const records = {
    ...previous,
    best: Math.max(previous.best, result.total),
    medal: Math.max(previous.medal, result.medal),
    targets: Math.max(previous.targets, result.cleared ?? result.hits),
    landings: previous.landings + Number(result.landed),
    flights: previous.flights + 1,
  };
  if (result.aceTime && aircraft.includes(plane)) {
    const best = previous.times?.[plane] ?? Infinity;
    records.times = {
      ...previous.times,
      [plane]: Math.min(best, result.aceTime),
    };
  }
  return records;
}
