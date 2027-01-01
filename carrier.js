import * as T from "three";

// Static, flat-shaded surfaces. Each batch shares one material and draw call.
export function carrier() {
  const ship = new T.Group();
  ship.name = "carrier";
  let positions = [],
    colors = [],
    indices = [];
  function quad(color, a, b, c, d) {
    const i = positions.length / 3,
      tint = new T.Color(color);
    positions.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) tint.toArray(colors, colors.length);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function batch(material) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    ship.add(new T.Mesh(geometry, material));
    positions = [];
    colors = [];
    indices = [];
  }
  function steel() {
    batch(
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
    );
  }
  const dark = 0x293844,
    grey = 0x788897,
    pale = 0xa2b1bc,
    white = 0xe6e5d9,
    yellow = 0xffbc28;
  // Cross sections from bow to stern. Keep the two-way landing lane clear.
  const stations = [
    [-195, 22, 22],
    [-143, 26, 27],
    [-98, 31, 34],
    [-76, 38, 38],
    [-30, 38, 38],
    [85, 36, 38],
    [146, 32, 36],
    [183, 32, 33],
    [195, 25, 24],
  ];
  function section([z, l, r]) {
    const depth = (z * 189) / 195,
      beam = 26 - 24 * Math.max(0, (-depth - 95) / 94);
    return [
      [-beam, -2, depth],
      [-beam, 2, depth],
      [-l + 3, 9, z],
      [-l, 10, z],
      [-l, 12, z],
      [r, 12, z],
      [r, 10, z],
      [r - 3, 9, z],
      [beam, 2, depth],
      [beam, -2, depth],
    ];
  }
  const profile = stations.map(section);
  const paint = [
    dark,
    0x596a79,
    dark,
    grey,
    0x49535e,
    grey,
    dark,
    0x596a79,
    dark,
  ];
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1],
      b = profile[i];
    paint.forEach((color, j) => quad(color, a[j], b[j], b[j + 1], a[j + 1]));
  }
  for (const end of [profile[0], profile.at(-1).slice().reverse()]) {
    for (let j = 0; j < 4; j++)
      quad(paint[j], end[j], end[j + 1], end[8 - j], end[9 - j]);
  }
  steel();
  // Rectangles on the deck, offset in depth to avoid flicker at grazing angles.
  function stripe(color, x, z, w, h, y = 12) {
    const a = x - w / 2,
      b = x + w / 2,
      c = z - h / 2,
      d = z + h / 2;
    quad(color, [a, y, c], [a, y, d], [b, y, d], [b, y, c]);
  }
  for (const side of [-1, 1]) {
    stripe(white, side * 17, 0, 0.52, 386);
    stripe(yellow, side * 19, 0, 0.2, 386);
    for (let z = -180; z <= 180; z += 12)
      stripe(white, side * 15.6, z, 2, 0.48);
    for (const z of [-186, 186])
      for (let i = 0; i < 5; i++)
        stripe(white, side * (4 + i * 2.5), z, 1.3, 10);
    // Launch rails and lift outlines
    stripe(dark, side * 9, -111, 1.1, 130);
    stripe(pale, side * 9.8, -111, 0.35, 130);
    for (const z of [-56, 110]) {
      for (const s of [-1, 1]) {
        stripe(pale, side * 26 + s * 5, z, 0.24, 24);
        stripe(pale, side * 26, z + s * 12, 10, 0.24);
      }
    }
    for (let z = -147; z < 169; z += 9) stripe(0x414b55, side * 4, z, 1.8, 8.9);
  }
  for (let z = -180; z <= 180; z += 15) stripe(yellow, 0, z, 0.48, 8);
  for (const z of [65, 77, 89]) {
    for (const s of [-1, 1]) stripe(0x1d2730, s * 8.5, z, 16, 0.48);
  }
  // One shared folded-wing airframe. Local nose points down the negative Z axis.
  const parking = [
    [-29, 66],
    [-29, 44],
    [-29, 22],
    [-29, 0],
    [-29, -22],
    [29, -18],
    [29, 78],
    [28, 143],
  ];
  for (const [x, z] of parking) {
    const yaw = Math.sign(x) * 0.35;
    function shadow(u, v) {
      return [
        x + 1.1 + u * Math.cos(yaw) + v * Math.sin(yaw),
        12,
        z - 0.55 + v * Math.cos(yaw) - u * Math.sin(yaw),
      ];
    }
    for (const s of [-1, 1]) {
      function shade(color, a, b, c, d) {
        if (s < 0) quad(color, a, b, c, d);
        else quad(color, d, c, b, a);
      }
      shade(
        0x303b48,
        shadow(0, -9),
        shadow(s * 1.6, -2),
        shadow(s * 1.6, 8),
        shadow(0, 8),
      );
      shade(
        0x303b48,
        shadow(s * 1.6, -2),
        shadow(s * 4.5, 1.6),
        shadow(s * 4.5, 4),
        shadow(s * 1.6, 4),
      );
      shade(
        0x303b48,
        shadow(s * 1.6, 5),
        shadow(s * 3.6, 6),
        shadow(s * 3.6, 8),
        shadow(s * 1.6, 8),
      );
    }
  }
  // Deterministic tire scuffs and patchy resurfacing. Leave the aim line clear.
  for (let i = 0; i < 140; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (1.3 + ((i * 3.79) % 6.4));
    const z = ((i * 67.37) % 304) - 152;
    stripe(
      i % 3 ? 0x3c4651 : 0x535c65,
      x,
      z,
      0.08 + (i % 6) * 0.05,
      2 + (i % 13),
    );
  }
  // Contact shadow under the island.
  stripe(0x343e49, 28, 34, 17, 50);

  for (const z of [-55, 110]) {
    for (const x of [-26, 26]) {
      for (let j = -2; j <= 2; j++)
        stripe(0xd89a38, x + j * 1.6, z - 10, 0.8, 1.4);
    }
  }
  batch(
    new T.MeshStandardMaterial({
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  for (let z = -190; z <= 190; z += 10)
    for (const s of [-18, 18]) stripe(0x60fff6, s, z, 0.55, 1, 12.12);
  // Unlit port and starboard lamps plus the red mast beacon.
  for (const s of [-1, 1])
    block(s < 0 ? 0xff2415 : 0x32ff92, s * 38, 11.8, -72, 1.1, 0.95, 1.5);
  block(0xff291c, 29, 58, 28, 1.2, 1.4, 1.2);
  batch(new T.MeshBasicMaterial({ vertexColors: true }));
  // Stacked bridge, overhanging galleries and mast.
  function block(color, x, y, z, w, h, d) {
    const ring = (level) =>
      [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ].map(([u, v]) => [x + (u * w) / 2, level, z + (v * d) / 2]);
    const a = ring(y),
      b = ring(y + h);
    quad(color, ...b);
    if (y > 12) quad(dark, a[3], a[2], a[1], a[0]);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      quad(color, a[j], a[k], b[k], b[j]);
    }
  }
  block(grey, 29, 12, 32, 13, 12, 42);
  block(dark, 29, 24, 32, 14, 1, 43);
  block(pale, 29, 25, 32, 16, 1, 45);
  block(grey, 29, 26, 30, 12, 4, 34);
  block(pale, 29, 30, 30, 17, 1, 39);
  block(0x183748, 29, 31, 30, 16, 3, 38);
  block(pale, 29, 34, 30, 17, 1, 39);
  for (let z = 12; z <= 48; z += 4) block(grey, 21, 31, z, 0.3, 3, 0.34);
  for (const z of [14, 46])
    for (let i = 0; i < 3; i++) block(dark, 22.4, 16 + i * 2, z, 0.4, 1, 5);
  block(grey, 29, 35, 28, 8, 4, 15);
  block(dark, 29, 39, 28, 7, 5, 7);
  block(pale, 29, 44, 28, 9, 1, 9);
  block(grey, 29, 45, 28, 2, 11, 2);
  for (const y of [47, 52]) block(grey, 29, y, 28, 62 - y, 0.7, 1);
  block(dark, 29, 56, 28, 7, 2, 1.2);
  for (const x of [24, 34]) block(grey, x, 47, 28, 0.32, 4, 0.32);
  for (const z of [15, 43]) {
    block(grey, 29, 35, z, 2, 3, 2);
    block(pale, 29, 38, z, 4, 3, 4);
    block(white, 29, 41, z, 3, 1, 3);
  }
  // Painted 72 on the inboard face. The strokes share the island batch.
  function stroke(z, y, w, h) {
    const x = 22.46;
    quad(white, [x, y, z], [x, y, z + w], [x, y + h, z + w], [x, y + h, z]);
  }
  stroke(26, 21, 5, 1);
  stroke(30, 14, 1, 7);
  for (const y of [14, 17.5, 21]) stroke(32, y, 5, 1);
  stroke(36, 18.5, 1, 2.5);
  stroke(32, 15, 1, 2.5);
  steel();
  const canopy = 0x173349;
  for (const s of [-1, 1]) {
    const pt = (x, y, z) => [x * s, y, z];
    const panels = [
      [-9, 0.06, 1.9, 2],
      [-5, 0.82, 1.5, 2.7],
      [-2, 1.35, 1.2, 2.8],
      [3, 1.65, 1.25, 2.55],
      [7.5, 1.35, 1.45, 2.35],
    ];
    for (let i = 1; i < panels.length; i++) {
      const [a, w, b, t] = panels[i - 1],
        [c, v, d, h] = panels[i];
      quad(
        pale,
        pt(0, t, a),
        pt(w, t - 0.32, a),
        pt(v, h - 0.32, c),
        pt(0, h, c),
      );
      quad(
        grey,
        pt(w, b, a),
        pt(w, t - 0.32, a),
        pt(v, h - 0.32, c),
        pt(v, d, c),
      );
    }
    quad(
      canopy,
      pt(0, 2.52, -5.7),
      pt(0.62, 2.38, -4.7),
      pt(0.64, 2.5, -1.7),
      pt(0, 3.6, -3.65),
    );
    quad(
      canopy,
      pt(0, 3.6, -3.65),
      pt(0.64, 2.5, -1.7),
      pt(0.45, 2.6, -1),
      pt(0, 2.68, -0.6),
    );
    quad(
      pale,
      pt(0.65, 2.23, -4),
      pt(4.5, 2.12, 1.6),
      pt(4.5, 2.12, 4),
      pt(1, 2.23, 4.2),
    );
    quad(
      0x899aa9,
      pt(4.5, 2.12, 1.6),
      pt(4.72, 4.58, 3),
      pt(4.72, 4.58, 4.5),
      pt(4.5, 2.12, 4),
    );
    quad(
      yellow,
      pt(4.72, 4.58, 3),
      pt(4.74, 4.88, 3.15),
      pt(4.74, 4.88, 4.55),
      pt(4.72, 4.58, 4.5),
    );
    quad(pale, pt(1, 1.98, 4), pt(3.55, 2, 6.6), pt(3.4, 2, 8), pt(1, 2, 7));
    quad(
      dark,
      pt(1, 2, 3.4),
      pt(2.34, 5.2, 5.8),
      pt(2.34, 5.2, 7.15),
      pt(1, 2, 7),
    );
    quad(
      yellow,
      pt(2.34, 5.2, 5.8),
      pt(2.48, 5.55, 6.1),
      pt(2.48, 5.55, 7.2),
      pt(2.34, 5.2, 7.15),
    );
    block(dark, s * 0.74, 1.33, 7.4, 1.1, 1, 1.4);
    block(dark, s * 1.35, 0, 2, 0.34, 1.5, 0.75);
  }
  block(dark, 0, 0, -4, 0.28, 1.65, 0.6);
  batch(
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      flatShading: true,
    }),
  );
  const model = ship.children.at(-1);
  ship.remove(model);
  const jets = new T.InstancedMesh(
    model.geometry,
    model.material,
    parking.length,
  );
  const matrix = new T.Matrix4();
  parking.forEach(([x, z], i) => {
    matrix.makeRotationY(Math.sign(x) * 0.35).setPosition(x, 12, z);
    jets.setMatrixAt(i, matrix);
  });
  ship.add(jets);

  // Recessed safety nets follow the deck edges, with an outer rail and cross ties.
  const net = [];
  for (const s of [-1, 1])
    for (let i = 1; i < stations.length; i++) {
      const [z, l, r] = stations[i - 1],
        [end, left, right] = stations[i];
      const x = s < 0 ? -l : r,
        dx = (s < 0 ? -left : right) - x;
      const point = (t, u) => [
        x + t * dx + s * u * 2.2,
        11.38 + 0.45 * u,
        z + t * (end - z),
      ];
      for (let j = 0; j <= 4; j++)
        net.push(...point(0, j / 4), ...point(1, j / 4));
      const n = Math.ceil((end - z) / 0.9);
      for (let j = 0; j < n; j++)
        net.push(...point(j / n, 0), ...point(j / n, 1));
    }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute("position", new T.Float32BufferAttribute(net, 3));
  ship.add(
    new T.LineSegments(mesh, new T.LineBasicMaterial({ color: 0x697b87 })),
  );
  return ship;
}
