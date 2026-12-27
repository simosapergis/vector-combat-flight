import { Vector3 as V, MathUtils, Euler } from "three";
import { height } from "./terrain.js";

const { clamp, damp, smoothstep } = MathUtils;
const step = 1 / 120;
const wind = new V(1.6, 0, -0.65);
const gravity = 9.81;
// Game tuning, in SI units. These are not certified seat or injury limits.
const openingSpeed = 72,
  safeSink = 9,
  safeDrift = 12;
export function swell(x, z, t) {
  return (
    0.48 * Math.sin(0.041 * x + 0.122 * z + t * 1.12) +
    0.26 * Math.sin(-0.18 * x + 0.064 * z + t * 1.45) +
    0.12 * Math.sin(0.28 * x + 0.29 * z - t * 1.98)
  );
}
export function surface({ x, z }, time) {
  if (Math.abs(x) < 38 && Math.abs(z) < 195) {
    if (x > 21 && x < 37 && Math.abs(z - 32) < 23)
      return { kind: "Tower", y: 35 };
    return { kind: "Deck", y: 12 };
  }
  const y = height(x, z);
  return y > 0 ? { kind: "Land", y } : { kind: "Water", y: swell(x, z, time) };
}

function updateJet(j, dt, time) {
  if (j.end) return;
  const { v, p, rotation: r } = j;
  const speed = v.length(),
    direction = v.clone().normalize();
  const forward = new V(0, 0, -1).applyEuler(r);
  const up = new V(0, 1, 0).applyEuler(r);
  const angle = Math.asin(clamp(-direction.dot(up), -1, 1));
  const liftAxis = up
    .addScaledVector(direction, -direction.dot(up))
    .normalize();
  // Trim lift at cruising speed, with reduced lift beyond stall.
  const stall = smoothstep(Math.abs(angle), 0.22, 0.55);
  const lift =
    clamp(speed ** 2 * (j.trim + 0.003 * angle), -45, 55) * (1 - stall);
  const drag =
    0.00014 * speed ** 2 +
    0.65 +
    Math.abs(lift) * (0.055 + Math.abs(angle)) +
    0.00065 * speed ** 2 * stall;
  const thrust =
    j.fuel > 0 ? 0.00014 * (j.max * j.throttle) ** 2 + 1.18 * j.throttle : 0;
  j.fuel = Math.max(0, j.fuel - dt * (0.13 + 0.34 * j.throttle));
  v.addScaledVector(forward, dt * thrust)
    .addScaledVector(direction, -dt * drag)
    .addScaledVector(liftAxis, dt * lift);
  v.y -= dt * gravity;
  j.spin *= Math.exp(-dt * 1.8);
  j.pitchRate *= Math.exp(-dt * 2.5);
  r.x += j.pitchRate * dt;
  r.z += j.spin * dt;
  r.x +=
    dt *
    clamp(
      (Math.asin(clamp(direction.y, -1, 1)) - r.x) * 1.6 -
        0.32 * (1 - smoothstep(speed, 32, 63)),
      -1,
      1,
    );
  r.y += (dt * Math.sin(r.z) * lift) / Math.max(30, speed);
  p.addScaledVector(v, dt);
  const ground = surface(p, time);
  if (p.y <= ground.y + 1) {
    j.end = ground.kind;
    p.y = ground.y;
  } else if (Math.max(Math.abs(p.x), Math.abs(p.z), p.y) > 9200)
    j.end = "Out of range";
  if (j.end) j.ended = time;
}

export function eject({
  p,
  speed,
  yaw,
  pitch,
  bank,
  roll,
  throttle,
  fuel,
  max,
  time,
  launch,
  pitchRate = 0,
  bankRate = 0,
}) {
  const rotation = new Euler(pitch, yaw, bank - roll, "YXZ");
  const v = new V(0, 0, -speed).applyEuler(rotation);
  if (launch >= 3) v.y -= Math.max(0, 61 - speed) * 1.25;
  const axis = new V(0, 1, 0).applyEuler(rotation);
  const jet = {
    p: p.clone(),
    v: v.clone(),
    rotation,
    throttle,
    fuel,
    max,
    spin: bankRate - (roll ? 4.5 : 0),
    pitchRate,
    trim: gravity / Math.max(75, speed) ** 2,
  };
  const pilot = p.clone().add(new V(0, 0.35, -3.6).applyEuler(rotation));
  const s = {
    p: pilot,
    v,
    jet,
    axis,
    rotation: rotation.clone(),
    yaw,
    age: 0,
    time,
    turn: 0,
    swing: { roll: 0, pitch: 0, rollRate: 0, pitchRate: 0, bank: 0, gust: 0 },
    brake: 0,
    open: 0,
    phase: "Ejecting",
    lag: 0,
    clearance: pilot.y - surface(pilot, time).y,
  };
  return s;
}

function fall(body, dt, time) {
  if (!body || body.done) return;
  body.v.y -= gravity * dt;
  body.v.multiplyScalar(1 / (1 + 0.005 * body.v.length() * dt));
  body.p.addScaledVector(body.v, dt);
  if (body.p.y < surface(body.p, time).y) body.done = true;
}

// The canopy banks first. The suspended load follows as a damped
// pendulum, integrated on the flight clock rather than the render clock.
function swingUnderCanopy(s, dt) {
  const a = s.swing;
  const gust =
    0.6 * Math.sin(s.time * 1.41 + s.p.x * 0.018) +
    0.4 * Math.sin(s.time * 2.35 + s.p.z * 0.035);
  a.gust = gust * s.open;
  a.bank = damp(a.bank, -0.27 * s.turn + 0.042 * a.gust, 4, dt);
  const impulse = s.open * (1 - s.open) * 4;
  const pitch =
    0.2 * s.brake - 0.045 * s.open + 0.045 * a.gust + 0.44 * impulse;
  a.rollRate += dt * ((gravity / 4.9) * (a.bank - a.roll) - 1.12 * a.rollRate);
  a.pitchRate +=
    dt * ((gravity / 4.9) * (pitch - a.pitch) - 1.16 * a.pitchRate);
  a.roll += a.rollRate * dt;
  a.pitch += a.pitchRate * dt;
}

function pilotStep(s, dt, steer, pull) {
  const { p, v, age, time } = s;
  if (age >= 0.09 && age < 0.36) v.addScaledVector(s.axis, dt * 108);
  if (
    !s.separated &&
    age > 0.53 &&
    (v.length() < openingSpeed || s.clearance < 85 || age > 4) &&
    (p.y < 3200 || s.clearance < 500)
  ) {
    s.separated = age;
    s.seat = { p: p.clone(), v: v.clone().add(new V(2, -3, 3)) };
    s.phase = "Deploying";
  }
  if (s.separated) {
    const elapsed = age - s.separated;
    s.open = smoothstep(elapsed, 0.13, 0.95);
    if (s.open === 1) s.phase = "Under canopy";
  } else if (age > 0.36) s.phase = "Stabilising";
  const authority = smoothstep(s.open, 0.55, 1);
  s.turn = damp(s.turn, clamp(steer, -1, 1) * authority, 3, dt);
  s.brake = damp(s.brake, clamp(0.17 - 0.83 * pull, 0, 1) * authority, 2.4, dt);
  s.yaw -= dt * s.turn * 0.65;
  swingUnderCanopy(s, dt);
  const glide = (4.5 - 2.9 * s.brake) * authority;
  const relative = v.clone().sub(wind);
  relative.x += Math.sin(s.yaw) * glide;
  relative.z += Math.cos(s.yaw) * glide;
  const sink = 5.8 - 0.95 * s.brake + 0.65 * Math.abs(s.turn);
  const drag =
    (age > 0.36 ? 0.014 : 0.0008) * (1 - s.open) +
    (s.open * gravity) / (sink * sink);
  const rate = drag * relative.length();
  v.addScaledVector(
    relative,
    -Math.min(
      (rate * dt) / (1 + rate * dt),
      (dt * 85) / Math.max(relative.length(), 0.1),
    ),
  );
  v.y -= gravity * dt;
  p.addScaledVector(v, dt);
  const ground = surface(p, time);
  s.clearance = p.y - ground.y - 0.94;
  if (s.clearance <= 0) {
    const rise =
      ground.kind === "Water"
        ? (ground.y - swell(p.x, p.z, time - dt)) / dt
        : 0;
    s.safe =
      ground.kind !== "Tower" &&
      s.open > 0.6 &&
      Math.abs(v.y - rise) < safeSink &&
      Math.hypot(v.x, v.z) < safeDrift;
    s.landed = age;
    s.surface = ground.kind;
    s.phase = !s.safe
      ? "Ejection failed"
      : ground.kind === "Water"
        ? "Safe splashdown"
        : ground.kind === "Deck"
          ? "Deck landing"
          : "Safe landing";
    s.clearance = 0;
    p.y = ground.y + 0.94;
    v.setScalar(0);
  }
}

export function advance(s, delta, steer = 0, pull = 0) {
  s.lag += delta;
  // Frame fractions can leave a complete step a few ulps below the threshold.
  while (s.lag + 1e-12 >= step) {
    s.lag = Math.max(0, s.lag - step);
    s.time += step;
    s.age += step;
    updateJet(s.jet, step, s.time);
    fall(s.seat, step, s.time);
    if (!s.landed) pilotStep(s, step, steer, pull);
  }
}
