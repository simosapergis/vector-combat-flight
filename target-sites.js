import { height, valleyAxis } from "./terrain.js";

// One random site per sector. Each pair of rows covers opposite shores.
// Keep these [x, z] coordinates in sync with the terrain visibility tests.
// prettier-ignore
export const sectors = [
  [[-1240, -5300], [-980, -4720], [-900, -4940], [-1140, -4880], [-1000, -4860], [-900, -4820]],
  [[1140, -5360], [1480, -4720], [1480, -5140], [1640, -4940], [1340, -4940], [1260, -5160]],
  [[-1600, -4000], [-1320, -3460], [-1180, -3880], [-1640, -3640], [-1480, -3800], [-1540, -3460]],
  [[840, -4100], [1520, -3860], [1080, -3480], [1240, -3900], [1080, -4080], [1000, -3660]],
  [[-1180, -2840], [-1080, -2200], [-1040, -2420], [-1280, -2820], [-1040, -2320], [-1060, -2260]],
  [[1360, -2840], [1200, -2200], [1200, -2540], [1160, -2380], [1500, -2820], [1320, -2720]],
  [[-1040, -1580], [-1100, -940], [-1160, -1260], [-1240, -1440], [-1020, -1120], [-1000, -1000]],
  [[1380, -1580], [980, -940], [1320, -980], [980, -1020], [1260, -1000], [1440, -1580]],
  [[-1340, -320], [-1240, 320], [-1180, -20], [-1600, -280], [-1460, -320], [-1120, -100]],
  [[860, -320], [1100, 320], [1240, -100], [960, 100], [1240, -320], [920, -140]],
  [[-1220, 940], [-880, 1580], [-1340, 1400], [-860, 1140], [-1060, 1340], [-1160, 1580]],
  [[1000, 940], [1140, 1580], [1120, 1240], [1260, 1420], [1020, 1100], [1040, 1200]],
  [[-1140, 2200], [-1620, 2800], [-1640, 2300], [-1240, 2660], [-1400, 2440], [-1120, 2440]],
  [[1080, 2200], [1380, 2680], [1040, 2500], [1080, 2360], [1060, 2280], [1040, 2420]],
  [[-1640, 3620], [-840, 4100], [-1560, 4100], [-1200, 3820], [-1120, 4100], [-980, 4020]],
  [[960, 3460], [1200, 3680], [1160, 3500], [1060, 3580], [1060, 3480], [1160, 3600]],
  [[-1300, 5000], [-920, 5640], [-1280, 5420], [-1600, 5080], [-1180, 5640], [-1400, 5220]],
  [[1220, 5340], [1440, 5640], [1200, 5580], [1280, 5480], [1320, 5600], [1180, 5440]],
];

// The target extends 36 m below its aim point. Set it above the highest
// part of its footprint so that the colored cap clears the uphill edge.
export function siteHeight(x, z) {
  let top = 0;
  for (let dx = -18; dx <= 18; dx += 9)
    for (let dz = -18; dz <= 18; dz += 9)
      top = Math.max(top, height(x + dx, z + dz));
  return top + 8;
}

export function pickSites(random = Math.random) {
  return sectors.map((sites) => {
    const [x, z] = sites[Math.floor(random() * sites.length)];
    return { x, y: siteHeight(x, z), z };
  });
}

// Follow one valley north and the other south. Separate slots prevent overlaps.
export const positions = [-1, 1].flatMap((side) =>
  [-4100, 0, 4100].map((offset) => {
    const z = side * offset;
    return { x: valleyAxis(side, z), z };
  }),
);

export function canyonSites(random = Math.random) {
  return positions.flatMap((center, position) =>
    [-330, 0, 330].map((offset) => {
      const z = center.z + offset + 160 * (random() - 0.5);
      const x = valleyAxis(Math.sign(center.x), z) + 740 * (random() - 0.5);
      return { x, y: siteHeight(x, z), z, position };
    }),
  );
}

export function blockedByTerrain(from, to) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 10);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (
      height(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t) >=
      from.y + (to.y - from.y) * t
    )
      return true;
  }
  return false;
}
