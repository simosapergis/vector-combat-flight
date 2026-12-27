import { exhaust } from "./engine";
import * as T from "three";
export function part(parent, geo, color, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(
    geo,
    color.isMaterial
      ? color
      : new T.MeshStandardMaterial({ color, flatShading: true }),
  );
  parent.add(m);
  m.position.set(x, y, z);
  return m;
}
export function box(p, c, x, y, z, w, h, d) {
  return part(p, new T.BoxGeometry(w, h, d), c, x, y, z);
}
export function jet(k) {
  const g = new T.Group(),
    paint = [0x697887, 0x8996a3, 0x778da2][k],
    dark = 0x202935,
    edge = 0xa9b4be;
  g.userData.nozzles = [];
  g.userData.racks = [];
  function skin(points, c) {
    let a = [];
    for (let i = 1; i < points.length; i++) {
      let l = points[i - 1],
        r = points[i];
      for (let j = 0; j < l.length; j++) {
        let n = (j + 1) % l.length;
        a.push(...l[j], ...l[n], ...r[n], ...l[j], ...r[n], ...r[j]);
      }
    }
    let geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(a, 3));
    geo.computeVertexNormals();
    let m = part(g, geo, c);
    m.material.side = T.DoubleSide;
    return m;
  }
  function hull(rows, c, offset = 0, N = 16) {
    const rings = rows.map(([z, w, h, y = 0]) =>
      Array.from({ length: N }, (_, i) => {
        let t = (i * 2 * Math.PI) / N;
        return [offset + w * Math.sin(t), y + h * Math.cos(t), z];
      }),
    );
    return skin(rings, c);
  }
  const body = [
    [-9, 0.01, 0.01, -0.12],
    [-7, 0.56, 0.47],
    [-5, 0.87, 0.79],
    [-3, 1.04, 1],
    [-1, 1.36, 1.03],
    [2, 1.48, 0.93],
    [5, 1.17, 0.77],
    [6.4, 0.84, 0.71],
  ];
  hull(body.slice(0, 2), 0x52606f);
  hull(body.slice(1), paint);
  if (k === 2)
    hull(
      [
        [-9.65, 0.018, 0.018, -0.12],
        [-8.75, 0.05, 0.05, -0.1],
      ],
      dark,
    );
  const canopyStart = g.children.length;
  let canopy = [
    [-6, 0.02, 0.02, 0.62],
    [-5.1, 0.48, 0.42, 0.78],
    [-4.45, 0.62, 0.56, 0.93],
    [-3.4, 0.64, 0.61, 1],
    [-2.2, 0.51, 0.39, 1],
    [-1.3, 0, 0, 1.04],
  ];
  hull(
    canopy,
    new T.MeshPhongMaterial({
      color: 0x122330,
      specular: 0xffe6b9,
      shininess: 12,
    }),
  );
  for (let i of [2, 4]) {
    let [z, w, h, y] = canopy[i];
    hull(
      [
        [z - 0.055, w + 0.018, h + 0.02, y],
        [z + 0.055, w + 0.018, h + 0.02, y],
      ],
      paint,
    );
  }
  const glass = new T.Group();
  glass.add(...g.children.slice(canopyStart));
  g.add(glass);
  g.userData.glass = glass;
  hull(
    [
      [-2.3, 0.5, 0.38, 1],
      [1, 0.62, 0.32, 0.88],
      [5, 0.32, 0.12, 0.76],
    ],
    paint,
  );
  function foil(s, rows, c) {
    return skin(
      rows.map(([x, y, a, b, h]) => [
        [s * x, y, a],
        [s * x, y + h, a + (b - a) * 0.22],
        [s * x, y + h * 0.68, b - 0.08],
        [s * x, y, b],
        [s * x, y - h * 0.65, b - 0.12],
        [s * x, y - h, a + (b - a) * 0.23],
        [s * x, y, a],
      ]),
      c,
    );
  }
  for (let s of [-1, 1]) {
    const w = [6.5, 6, 5.9][k],
      tip = k ? 4.6 : 2.25;
    foil(
      s,
      [
        [0.7, 0, -3, 5.55, 0.29],
        [w, 0, tip, 5.12, 0.065],
        [w + 0.025, 0, tip, 5.12, 0],
      ],
      paint,
    );
    foil(
      s,
      [
        [1.6, 0.21, 4.35, 5.47, 0.02],
        [w - 0.2, 0.055, 4.96, 5.13, 0.01],
      ],
      0x505e69,
    );
    foil(
      s,
      [
        [1.5, 0.205, -2.14, -1.88, 0.01],
        [w, 0.025, tip, tip + 0.1, 0.01],
      ],
      edge,
    );
    if (!k)
      foil(
        s,
        [
          [0.74, 0.18, 3.8, 7.1, 0.14],
          [4, 0.12, 6.1, 7.7, 0.04],
          [4.02, 0.12, 6.1, 7.7, 0],
        ],
        paint,
      );
    if (k === 1)
      foil(
        s,
        [
          [0.8, 0.51, -4.1, -1.3, 0.12],
          [3.25, 0.78, -1.55, -1.07, 0.01],
        ],
        paint,
      );
    const x = s * 1.14;
    hull(
      [
        [-3.63, 0.66, 0.64, -0.18],
        [-2, 0.84, 0.82, -0.1],
        [2, 0.89, 0.76],
        [6, k === 1 ? 0.39 : 0.49, 0.47],
      ],
      paint,
      x,
      8,
    );
    hull(
      [
        [-3.62, 0.65, 0.63, -0.18],
        [-3.65, 0, 0, -0.18],
      ],
      dark,
      x,
      8,
    );
    hull(
      [
        [-3.67, 0.17, 0.55, -0.16],
        [-3.72, 0, 0, -0.16],
      ],
      paint,
      x * 0.67,
      8,
    );
    if (!k || s === 1) {
      let b = k ? 0 : 1.26,
        t = k ? 0 : 2.57,
        H = k ? 3.9 : 3.1;
      foil(
        s,
        [
          [b, 0.48, 1.6, 6.27, 0.14],
          [t, H, 4.45, 6.41, 0.08],
          [t, H + 0.03, 4.45, 6.41, 0],
        ],
        paint,
      );
      foil(
        s,
        [
          [t, H, 4.45, 6.41, 0.09],
          [t - (k ? 0 : 0.1), H - 0.21, 4.24, 6.4, 0.1],
        ],
        dark,
      );
    }
    if (k === 1 || s === 1) {
      let r = k === 1 ? 0.62 : 0.87;
      hull(
        [
          [5, r + 0.12, r + 0.12],
          [6.6, r, r],
          [7.12, r * 0.88, r * 0.88],
        ],
        0x41444a,
        k === 1 ? s * 0.68 : 0,
        24,
      );
      const glow = exhaust(r, k === 1 ? s * 0.68 : 0);
      g.add(glow);
      g.userData.nozzles.push(glow);
      hull(
        [
          [7.13, r * 0.85, r * 0.85],
          [7.14, 0, 0],
        ],
        0x120f15,
        k === 1 ? s * 0.68 : 0,
      );
    }
    for (let u of [2.83, 4.38]) {
      let z = k ? 3.6 : 2.2;
      box(g, paint, s * u, -0.32, z, 0.15, 0.57, 1.55);
      const body = hull(
        [
          [z - 1.86, 0.01, 0.01, -0.59],
          [z - 1.23, 0.14, 0.14, -0.59],
          [z + 1.35, 0.14, 0.14, -0.59],
          [z + 1.36, 0, 0, -0.59],
        ],
        edge,
        s * u,
        8,
      );
      const fin = box(g, dark, s * u, -0.59, z + 1, 0.065, 0.69, 0.45);
      const rack = new T.Group();
      rack.position.set(s * u, -0.59, z);
      g.add(rack);
      for (const mesh of [body, fin]) {
        mesh.position.sub(rack.position);
        rack.add(mesh);
      }
      g.userData.racks.push(rack);
    }
    box(g, s > 0 ? 0x41ffd3 : 0xff4520, s * w, 0, tip + 0.22, 0.08, 0.09, 0.27);
    for (let i = 0; i < 6; i++)
      box(g, dark, s * 1.53, 0.614, 1 + i * 0.16, 0.47, 0.02, 0.055);
    box(g, edge, s * 0.89, 0.225, -4.48, 0.043, 0.095, 0.64);
  }
  return g;
}
