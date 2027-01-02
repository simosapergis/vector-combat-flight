import { test } from "node:test";
import assert from "node:assert/strict";
import { height, setTerrain, valleyAxis } from "./terrain.js";
import {
  sectors,
  siteHeight,
  pickSites,
  canyonSites,
  blockedByTerrain,
} from "./target-sites.js";

test("each flight has 18 distinct sites, spread along both shores", () => {
  assert.equal(sectors.length, 18);
  const first = pickSites(() => 0);
  const last = pickSites(() => 0.99999);
  for (const [i, sites] of sectors.entries()) {
    assert.equal(sites.length, 6);
    assert.notDeepEqual(first[i], last[i]);
    for (const [x, z] of sites) {
      assert.equal(Math.sign(x), i % 2 ? 1 : -1);
      for (const [u, v] of sectors.slice(i + 1).flat())
        assert.ok(Math.hypot(u - x, v - z) >= 600);
    }
  }
  assert.equal(new Set(sectors.flat().map(String)).size, 108);
});

test("every site is grounded, with a clear gun shot from nine channel approaches", () => {
  for (const [x, z] of sectors.flat()) {
    const y = siteHeight(x, z);
    for (let dx = -18; dx <= 18; dx += 3)
      for (let dz = -18; dz <= 18; dz += 3) {
        const h = height(x + dx, z + dz);
        assert.ok(h > 0 && h >= y - 36 && h < y, [x, z, h, y].join(", "));
      }
    for (let offset = -1200; offset <= 1200; offset += 300) {
      const startX = Math.abs(offset) >= 900 ? Math.sign(x) * 650 : 0;
      const distance = Math.hypot(startX - x, 200 - y, offset);
      assert.ok(distance <= 1800);
      // Sample every 2 m from the aim point to a jet at 200 m altitude.
      for (let d = 0; d < distance; d += 2) {
        const t = d / distance;
        const ground = height(x + (startX - x) * t, z + offset * t);
        assert.ok(
          y + (200 - y) * t - ground >= 5,
          "Blocked approach to " + x + ", " + z,
        );
      }
    }
  }
});

test("Canyon slots stay inside the valley with a clear approach past the ridges", () => {
  setTerrain(true);
  try {
    let blocked = 0;
    for (const sample of [0, 0.25, 0.5, 0.75, 0.99999]) {
      const sites = canyonSites(() => sample);
      assert.equal(sites.length, 18);
      for (const [i, site] of sites.entries()) {
        assert.equal(site.position, Math.floor(i / 3));
        assert.ok(height(site.x, site.z) > 0);
        const z = site.z + 850;
        const x = valleyAxis(Math.sign(site.x), z);
        assert.equal(blockedByTerrain({ x, y: 350, z }, site), false);
        if (blockedByTerrain({ x: 0, y: 150, z: site.z }, site)) blocked++;
      }
    }
    assert.ok(blocked > 0);
  } finally {
    setTerrain(false);
  }
});
