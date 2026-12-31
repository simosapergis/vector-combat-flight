import test from "node:test";
import assert from "node:assert/strict";
import {
  approach,
  approachCue,
  followApproach,
  landingError,
} from "./landing.js";

test("steering cues mirror across the two ends of the deck", () => {
  for (const end of [-1, 1]) {
    const path = approach(
      { x: 21, y: 26, z: end * 480 },
      end === 1 ? 0 : Math.PI,
      88,
    );
    assert.ok(path.available);
    assert.match(
      approachCue(path, 26, 88, 0, 0, 0),
      end === 1 ? /left/ : /right/,
    );
  }
  assert.ok(!approach({ x: 21, y: 26, z: 480 }, Math.PI, 88).visible);
  assert.ok(!approach({ x: 0, y: 26, z: 300 }, 0, 88).available);
  assert.ok(!approach({ x: 0, y: 290, z: 500 }, 0, 88).available);
});

test("manual touchdown tolerates small errors and identifies unsafe landings", () => {
  const check = (x = 0, v = 85, dy = -6, bank = 0, yaw = 0) =>
    landingError({ x, y: 14 }, yaw, bank, 0, v, dy);
  assert.equal(check(-22, 108, -13, 0.31, Math.PI), "");
  assert.match(check(25), /center/);
  assert.match(check(0, 149), /fast/);
  assert.match(check(0, 88, -18), /Hard/);
  assert.match(check(0, 88, -5, 0.5), /wings/);
  assert.match(check(0, 88, -5, 0, Math.PI / 2), /either end/);
});

test("assist reaches the center of the deck across frame rates and approach angles", () => {
  for (const dt of [1 / 20, 1 / 60, 1 / 120])
    for (const end of [-1, 1])
      for (const [x, y, z, speed, turn] of [
        [21, 26, 480, 88, 0],
        [210, 190, 1150, 210, -0.2],
        [-350, 230, 2000, 300, 0.3],
      ]) {
        const p = { x, y, z: z * end };
        let yaw = (end === 1 ? 0 : Math.PI) + turn * end,
          v = speed,
          bank = 0,
          dy;
        assert.ok(approach(p, yaw, v).available);
        for (let i = 0; i < 35 / dt && p.y > 14; i++) {
          const cmd = followApproach(approach(p, yaw, v), p.y, v, 310, dt);
          v = cmd.speed;
          yaw += cmd.yawStep;
          bank += (cmd.bank - bank) * (1 - Math.exp(-4 * dt));
          dy = v * Math.sin(cmd.pitch);
          p.y += dy * dt;
          p.x -= Math.sin(yaw) * Math.cos(cmd.pitch) * v * dt;
          p.z -= Math.cos(yaw) * Math.cos(cmd.pitch) * v * dt;
        }
        assert.ok(p.y <= 14 && Math.abs(p.z) < 195 && Math.abs(p.x) < 10);
        assert.equal(landingError(p, yaw, bank, 0, v, dy), "");
      }
});
