const clamp = (x, max) => Math.max(-max, Math.min(max, x));
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const approachSpeed = 82;
const deckHeight = 14;

// A positive heading error calls for a left turn, from either end of the ship.
export function approach({ x, y, z }, yaw, speed) {
  const end = Math.sign(z);
  const distance = Math.abs(z);
  const heading = end < 0 ? Math.PI : 0;
  const inbound = Math.cos(heading - yaw) > 0.55;
  const aim = Math.atan2(end * x, Math.max(130, (distance - 60) * 0.55));
  const turn = wrap(heading + aim - yaw);
  const inChannel = Math.abs(x) <= 480;
  const visible = inbound && inChannel && distance <= 2400 && y <= 550;
  const available =
    visible &&
    distance >= 400 &&
    speed >= 61 &&
    speed <= 100 + distance * 0.16 &&
    Math.abs(turn) < 0.85 &&
    Math.abs(x) <= (distance - 180) * 0.48 &&
    y >= 16 &&
    y <= distance * 0.31;
  return { visible, available, turn, distance };
}

// Feed small corrections into the normal flight integration. The jet must
// actually reach the deck and pass the same checks as a manual landing.
export function followApproach(path, y, speed, maxSpeed, dt) {
  const { distance, turn } = path;
  const throttle = approachSpeed / maxSpeed;
  const nextSpeed = approachSpeed + (speed - approachSpeed) * Math.exp(-dt);
  const yawStep = clamp(turn * (1 - Math.exp(-3 * dt)), 0.85 * dt);
  // Join a shallow glide before crossing the bow. At 60 m from the
  // center the wheels should meet the deck at around 6 m/s vertically.
  const glide = deckHeight + (distance - 60) * 0.075;
  const slope = 0.075 + (y - glide) / Math.max(58, distance * 0.42);
  return {
    throttle,
    speed: nextSpeed,
    yawStep,
    bank: clamp(turn * 1.6, 0.55),
    pitch: -Math.atan(clamp(slope, 0.52)),
  };
}

export function approachCue(path, y, speed, dy, bank, roll) {
  if (path.distance < 195 && y > 45) return "Too high · Go around";
  if (speed < 61) return "Stall · Add power";
  if (y < 18 && path.distance > 195) return "Too low · Pull up";
  if (dy < -14) return "Sinking fast · Pull up";
  if (speed > 110) return "Slow to 85 m/s";
  if (Math.abs(path.turn) > 0.045)
    return path.turn > 0 ? "← Steer left" : "Steer right →";
  if (Math.abs(bank) > 0.25 || roll) return "Level wings";
  const delta = y - deckHeight - (path.distance - 60) * 0.075;
  if (delta > 6) return "Descend gently";
  if (delta < -6) return "Raise nose";
  if (dy > -2) return "Lower nose slightly";
  return "On course · Hold steady";
}

export function landingError({ x, y }, yaw, bank, roll, speed, dy) {
  if (y < 12)
    return "Hit the hull. Stay above the deck until you cross its edge.";
  if (speed > 110)
    return "Too fast at " + Math.ceil(speed) + " m/s. Aim for 85 m/s.";
  if (dy < -14) return "Hard landing. Ease the nose up to descend more slowly.";
  if (Math.abs(x) > 23) return "Off center. Follow the yellow deck line.";
  if (Math.abs(Math.sin(yaw)) > 0.4)
    return "Approach along the deck from either end.";
  if (Math.abs(bank) > 0.36 || roll) return "Level the wings before touchdown.";
  return "";
}
