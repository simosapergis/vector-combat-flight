import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { surface, swell } from "./escape.js";

const tau = Math.PI * 2,
  V = T.Vector3,
  smooth = T.MathUtils.smoothstep;
const olive = 0x575e43,
  dark = 0x202723,
  belt = 0xb6ab83,
  orange = 0xff5810,
  steel = 0x859097;
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
function mesh(g, geometry, color, x, y, z) {
  const m = new T.Mesh(
    geometry,
    color.isMaterial ? color : new T.MeshStandardMaterial({ color }),
  );
  g.add(m);
  m.position.set(x, y, z);
  return m;
}
function oval(g, c, x, y, z, w, h, d) {
  const m = mesh(g, new T.SphereGeometry(1, 24, 16), c, x, y, z);
  m.scale.set(w, h, d);
  return m;
}
function block(g, c, x, y, z, w, h, d) {
  return mesh(
    g,
    new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22),
    c,
    x,
    y,
    z,
  );
}
function cord(g, c, points, width) {
  return mesh(
    g,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((a) => new V(...a))),
      20,
      width,
      6,
    ),
    c,
    0,
    0,
    0,
  );
}

// A seamless weave with two rows of stitches along the reinforced edge.
// Mipmaps filter the threads away as the camera moves out.
function fabric(nylon = false) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let shade =
        235 +
        9 * Math.sin(x * 1.57) +
        6 * Math.cos(y * 3.14) +
        5 * Math.sin(13 * x + y * 19);
      if (nylon && (x % 16 === 0 || y % 16 === 0)) shade -= 13;
      if (x < 6 || x > 250) shade *= 0.74;
      if ((x === 3 || x === 253) && y % 8 < 5) shade = 251;
      if (nylon && (y % 64 < 2 || y > 248)) shade *= 0.78;
      const index = 4 * (y * size + x);
      pixels[index] =
        pixels[index + 1] =
        pixels[index + 2] =
          Math.min(255, shade);
      pixels[index + 3] = 255;
    }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// A tapered cloth shell around each joint. Bunched fabric at the cuffs
// and elbows keeps the silhouette continuous as the limb bends.
function sleeve(parent, length, radius, side, taper, suit) {
  const shape = new T.CylinderGeometry(radius, radius, length, 32, 36);
  const pos = shape.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = 0.5 - pos.getY(i) / length;
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const fold = Math.sin(
      26 * u +
        side * 3.4 * Math.sin(a + u * 3) +
        1.4 * Math.sin(7 * u + 2 * a) +
        radius * 108,
    );
    const r =
      (1 - taper * u) *
      (0.91 +
        0.14 * Math.sin(Math.PI * u) +
        0.033 * Math.cos(5 * a + 3 * u) +
        (0.009 + 0.036 * u) * fold +
        0.018 * Math.sin(47 * u - 4 * a) * Math.sin(7 * u));
    pos.setXYZ(i, pos.getX(i) * r, pos.getY(i), pos.getZ(i) * r * 1.08);
  }
  shape.computeVertexNormals();
  mesh(parent, shape, suit, 0, -length / 2, 0);
  oval(parent, suit, 0, 0, 0, radius * 0.92, radius * 0.93, radius);
}

// A visor reflects the sky, horizon and sun as the pilot turns.
function visor() {
  return new T.ShaderMaterial({
    vertexShader: `
    varying vec3 viewRay, n;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      viewRay=world.xyz-cameraPosition;
      n=normalize(normalMatrix*normal)*mat3(viewMatrix);
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader: `
    varying vec3 viewRay,n;
    void main(){
      vec3 r=reflect(normalize(viewRay),normalize(n));
      float band=exp(-abs(r.y-.04)*9.);
      vec3 col=mix(vec3(.006,.013,.021),vec3(.034,.12,.19),smoothstep(-.06,.25,r.y));
      col+=vec3(.23,.27,.25)*band;
      col+=vec3(1.,.86,.68)*pow(max(0.,dot(r,normalize(vec3(-5.,8.,2.)))),140.);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  });
}

// Yield between independent batches, including on browsers without idle callbacks.
function idle() {
  return new Promise((resolve) => {
    if (window.requestIdleCallback)
      window.requestIdleCallback(resolve, { timeout: 80 });
    else setTimeout(resolve, 0);
  });
}

async function aviator(g) {
  const torso = group(g);
  const suit = new T.MeshStandardMaterial({
    color: 0x697451,
    map: fabric(),
    roughness: 0.96,
  });
  await idle();
  oval(g, olive, 0, 0, 0, 0.205, 0.135, 0.14);
  oval(torso, suit, 0, 0.29, 0, 0.221, 0.376, 0.143);
  block(torso, dark, 0, 0.31, 0.16, 0.385, 0.48, 0.186);
  block(torso, olive, 0, 0.32, 0.23, 0.337, 0.402, 0.095);
  block(torso, belt, 0, 0.34, 0.283, 0.046, 0.388, 0.013);
  block(torso, dark, 0, 0.08, 0, 0.425, 0.078, 0.31);
  block(torso, steel, 0, 0.08, -0.16, 0.09, 0.06, 0.02);
  // Reinforced webbing, top flap, buckles and pull tab on the reserve pack.
  block(torso, 0x414832, 0, 0.442, 0.279, 0.335, 0.12, 0.035);
  for (const x of [-0.118, 0.118]) {
    block(torso, belt, x, 0.32, 0.298, 0.035, 0.395, 0.012);
    block(torso, steel, x, 0.32, 0.31, 0.053, 0.066, 0.013);
    block(torso, dark, x, 0.32, 0.32, 0.033, 0.039, 0.008);
    block(torso, belt, x, 0.32, 0.328, 0.04, 0.011, 0.006);
  }
  for (const y of [0.165, 0.24])
    block(torso, 0x393e2c, 0, y, 0.287, 0.316, 0.025, 0.014);
  block(torso, orange, 0, 0.452, 0.304, 0.083, 0.045, 0.02);
  const head = group(torso, 0, 0.683, -0.035);
  oval(head, dark, 0, -0.116, 0, 0.104, 0.11, 0.095);
  oval(head, 0x20282a, 0, 0.024, -0.07, 0.162, 0.116, 0.14);
  oval(head, 0xa9aea4, 0, 0.034, 0, 0.153, 0.177, 0.172);
  oval(head, visor(), 0, 0.024, -0.081, 0.158, 0.104, 0.137);
  oval(head, 0x424e42, 0, -0.066, -0.155, 0.09, 0.071, 0.081);
  block(head, 0xe8e5c7, 0, 0.05, 0.164, 0.094, 0.035, 0.01);
  cord(
    torso,
    0x333932,
    [
      [0, 0.61, -0.216],
      [0, 0.5, -0.257],
      [0.108, 0.286, -0.245],
      [0.17, 0.264, -0.115],
    ],
    0.022,
  );
  for (let i = 0; i < 9; i++) {
    const f = i / 8;
    oval(
      torso,
      0x171f20,
      0.007 * f,
      0.584 - 0.105 * f,
      -0.228 - 0.027 * f,
      0.029,
      0.005,
      0.028,
    );
  }
  block(head, dark, 0, -0.077, -0.23, 0.068, 0.036, 0.018);
  for (let i = -2; i <= 2; i++)
    block(head, steel, i * 0.011, -0.077, -0.241, 0.004, 0.021, 0.005);
  const limbs = [];
  for (const side of [-1, 1]) {
    await idle();
    oval(head, dark, 0.14 * side, -0.024, 0, 0.036, 0.088, 0.074);
    oval(head, steel, 0.165 * side, -0.012, 0, 0.017, 0.05, 0.05);
    oval(head, dark, 0.179 * side, -0.012, 0, 0.009, 0.024, 0.024);
    cord(
      head,
      0x353c3b,
      [
        [0.146 * side, -0.034, 0],
        [0.119 * side, -0.064, -0.117],
        [0.07 * side, -0.069, -0.188],
      ],
      0.014,
    );
    cord(
      head,
      0xe9e6d2,
      [
        [0.048 * side, 0.19, -0.08],
        [0.048 * side, 0.207, 0],
        [0.048 * side, 0.16, 0.117],
        [0.048 * side, 0.09, 0.16],
      ],
      0.009,
    );
    const x = 0.148 * side;
    cord(
      torso,
      belt,
      [
        [x, 0.08, 0.18],
        [x, 0.55, 0.18],
        [x, 0.598, -0.01],
        [x, 0.45, -0.118],
        [x * 0.65, 0.1, -0.15],
      ],
      0.031,
    );
    block(torso, steel, x, 0.464, -0.14, 0.077, 0.064, 0.025);
    block(torso, 0x6d7554, x * 0.65, 0.22, -0.144, 0.145, 0.16, 0.075);
    block(torso, 0x414832, x * 0.65, 0.262, -0.19, 0.135, 0.06, 0.02);
    block(torso, steel, x * 0.65, 0.25, -0.203, 0.026, 0.026, 0.008);
    block(torso, belt, x, 0.418, -0.16, 0.045, 0.184, 0.023);
    block(torso, steel, x, 0.46, -0.176, 0.068, 0.071, 0.016);
    block(torso, dark, x, 0.46, -0.186, 0.048, 0.048, 0.01);
    block(torso, belt, x, 0.46, -0.193, 0.053, 0.015, 0.008);
    block(torso, 0x353c30, x * 0.49, 0.395, -0.145, 0.097, 0.046, 0.017);
    block(
      torso,
      side === 1 ? orange : steel,
      x * 0.49,
      0.395,
      -0.155,
      0.07,
      0.012,
      0.007,
    );
    const vest = oval(torso, orange, x, 0.44, 0, 0.058, 0.17, 0.161);
    const arm = group(torso, 0.224 * side, 0.486, 0);
    sleeve(arm, 0.295, 0.083, side, 0.22, suit);
    block(arm, 0x333e36, 0.068 * side, -0.119, 0, 0.029, 0.103, 0.096);
    for (const y of [-0.137, -0.111])
      block(arm, 0xe1c38c, 0.085 * side, y, 0, 0.009, 0.012, 0.073);
    const elbow = group(arm, 0, -0.295, 0);
    sleeve(elbow, 0.265, 0.07, side, 0.29, suit);
    const glove = oval(elbow, dark, 0, -0.309, 0, 0.06, 0.092, 0.057);
    block(elbow, 0x292c23, 0, -0.233, 0, 0.116, 0.048, 0.122);
    oval(elbow, dark, -side * 0.042, -0.303, -0.037, 0.028, 0.052, 0.025);
    for (let i = -1; i <= 2; i++)
      oval(
        elbow,
        0x383c32,
        0.006 + i * 0.021,
        -0.359,
        -0.022,
        0.016,
        0.035,
        0.031,
      );
    const thigh = group(g, 0.106 * side, 0, 0);
    sleeve(thigh, 0.409, 0.11, side, 0.21, suit);
    const strap = mesh(
      thigh,
      new T.CylinderGeometry(0.114, 0.112, 0.045, 32),
      belt,
      0,
      -0.13,
      0,
    );
    strap.scale.z = 1.09;
    block(thigh, steel, 0.045 * side, -0.13, -0.111, 0.044, 0.052, 0.014);
    block(thigh, dark, 0.045 * side, -0.13, -0.119, 0.024, 0.027, 0.01);
    block(thigh, 0x717455, side * 0.084, -0.254, 0, 0.07, 0.155, 0.152);
    block(thigh, 0x464e38, side * 0.123, -0.21, 0, 0.02, 0.055, 0.16);
    block(thigh, belt, side * 0.133, -0.233, 0, 0.014, 0.046, 0.026);
    const knee = group(thigh, 0, -0.409, 0);
    sleeve(knee, 0.345, 0.088, side, 0.18, suit);
    oval(knee, dark, 0, -0.357, 0, 0.085, 0.136, 0.092);
    block(knee, dark, 0, -0.466, -0.049, 0.155, 0.123, 0.285);
    block(knee, 0x161b1a, 0, -0.52, -0.049, 0.16, 0.036, 0.29);
    block(knee, 0x363d32, 0, -0.033, -0.074, 0.133, 0.163, 0.057);
    block(knee, 0x626854, 0, -0.034, -0.102, 0.102, 0.127, 0.022);
    for (let i = 0; i < 4; i++) {
      block(
        knee,
        0x514f41,
        0,
        -0.31 - i * 0.028,
        -0.089,
        0.1,
        0.011,
        0.015,
      ).rotation.z = i % 2 ? 0.1 : -0.1;
      block(knee, 0x242729, 0, -0.541, -0.15 + i * 0.067, 0.14, 0.012, 0.038);
    }
    const toggle = mesh(
      g,
      new T.CylinderGeometry(0.007, 0.007, 1, 6),
      belt,
      0,
      0,
      0,
    );
    const anchor = new V(side * 0.32, 1.05, 0),
      hand = new V();
    function grip(reach) {
      toggle.visible = reach > 0.65;
      if (!toggle.visible) return;
      glove.getWorldPosition(hand);
      g.worldToLocal(hand);
      toggle.position.lerpVectors(hand, anchor, 0.5);
      toggle.scale.y = hand.distanceTo(anchor);
      toggle.quaternion.setFromUnitVectors(
        T.Object3D.DEFAULT_UP,
        hand.sub(anchor).normalize(),
      );
    }
    limbs.push({ side, arm, elbow, thigh, knee, vest, grip });
  }
  return (s, rest, water) => {
    const free = s.separated ? smooth(s.age - s.separated, 0, 0.5) : 0;
    torso.rotation.x = 0.14 * (1 - rest);
    head.rotation.y = -s.turn * 0.54 + 0.08 * Math.sin(s.age * 1.22);
    head.rotation.x =
      -0.16 * s.open * (1 - rest) + 0.04 * Math.sin(s.age * 1.9);
    for (const { side, arm, elbow, thigh, knee, vest, grip } of limbs) {
      const tension = s.brake + 0.46 * side * s.turn;
      const reach = s.open * (1 - rest);
      arm.rotation.z = side * (0.18 + reach * (1.46 - 0.69 * tension));
      arm.rotation.x = 0.65 - reach * 0.36 - rest * (water ? 0.35 : 0.64);
      elbow.rotation.x = 1.02 * (1 - reach) - rest * (water ? 0.21 : 0.81);
      elbow.rotation.z = side * reach * 1.41;
      grip(reach);
      thigh.rotation.x =
        1.42 * (1 - free) +
        free *
          (0.45 + 0.65 * s.swing.pitch + side * (0.1 + 0.36 * s.swing.roll)) *
          (1 - rest) +
        rest * (water ? 1.18 : 0.09);
      thigh.rotation.z = side * (0.09 + 0.1 * rest);
      knee.rotation.x =
        -1.24 * (1 - free) -
        free * (0.87 + 0.14 * side) * (1 - rest) -
        rest * (water ? 0.72 : 0.16);
      vest.scale.set(0.058 + water * 0.074, 0.17, 0.161 + water * 0.072);
      vest.material.color.setHex(water ? orange : 0x757952);
    }
  };
}

// Each fabric gore has a recessed seam, a scalloped skirt and a shared vent.
function parachute(root) {
  const silk = group(root),
    panels = 28,
    rows = 18,
    cols = panels * 8;
  const geo = new T.BufferGeometry(),
    points = new T.BufferAttribute(new Float32Array((rows + 1) * cols * 3), 3);
  geo.setAttribute("position", points);
  geo.setAttribute(
    "normal",
    new T.BufferAttribute(new Float32Array(points.array.length), 3),
  );
  const uv = [];
  const colors = [],
    index = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * cols + i,
        b = j * cols + ((i + 1) % cols);
      if (j < rows) index.push(a, b, a + cols, b, b + cols, a + cols);
      uv.push(i / 8, j / rows);
      const panel = Math.floor(i / 8) % 7;
      const c = new T.Color(
        panel < 2 ? 0xf4641e : panel === 2 ? 0xd4c699 : 0xeee9d6,
      );
      c.multiplyScalar(
        (i % 8 === 0 ? 0.58 : 1) * (j === 1 || j === 12 ? 0.74 : 1),
      ).toArray(colors, a * 3);
    }
  geo.setIndex(index);
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const cloth = mesh(
    silk,
    geo,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      map: fabric(true),
      roughness: 0.92,
    }),
    0,
    0,
    0,
  );
  cloth.frustumCulled = false;
  const lines = new T.BufferGeometry(),
    ends = new T.BufferAttribute(new Float32Array(panels * 6), 3);
  lines.setAttribute("position", ends);
  const strings = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({
      color: 0x544d37,
      transparent: true,
      opacity: 0.84,
    }),
  );
  strings.frustumCulled = false;
  silk.add(strings);
  for (const side of [-1, 1])
    cord(
      silk,
      0x443f2e,
      [
        [0.16 * side, 0.48, 0.12],
        [0.254 * side, 0.72, 0],
        [0.32 * side, 1.05, 0],
      ],
      0.018,
    );
  const fabricFrame = new T.Euler(),
    vertex = new V();
  const rotation = new T.Quaternion();
  let settled = false;
  return (s, rest, water) => {
    if (settled) return;
    silk.visible = !!s.separated && s.safe !== false;
    if (!silk.visible) return;
    const stretch = smooth(s.age - s.separated, 0, 0.36);
    const collapse = smooth(s.age - (s.landed || s.age), 0, 2.4);
    settled = collapse === 1 && !water;
    const fill = s.open;
    const tension = fill * (1 - collapse);
    const shock = 4 * fill * (1 - fill);
    // Keep the riser anchors in the pilot frame while the airfoil
    // rolls independently and streams aft during line stretch.
    fabricFrame.set(
      (0.065 * s.brake - s.swing.pitch) * tension + 0.66 * (1 - fill),
      -0.085 * s.turn * tension,
      (s.swing.bank - s.swing.roll) * tension,
    );
    rotation.setFromEuler(fabricFrame);
    const radius = 0.12 + 3.99 * fill * (1 + 0.012 * s.swing.gust);
    const skirt = 1.03 + stretch * 4.3;
    const ground = water ? -0.18 : -0.94;
    const c = Math.cos(s.yaw),
      sn = Math.sin(s.yaw);
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * tau,
        dx = Math.sin(a),
        dz = Math.cos(a),
        flute = Math.abs(Math.sin((i * Math.PI) / 8));
      const ripple =
        0.58 * Math.sin(a * 4 - s.age * 3.1) +
        0.26 * Math.sin(7 * a + s.age * 5.7) +
        0.16 * Math.sin(13 * a - s.age * 7.1);
      const load = Math.max(0, dx * s.turn) + s.brake * 0.55;
      const billow =
        0.047 * flute +
        0.017 * ripple -
        0.041 * load +
        0.08 * shock * Math.sin(a * 3 + s.age * 6);
      for (let j = 0; j <= rows; j++) {
        const u = j / rows,
          arc = 0.063 + u * 1.48;
        const r =
          radius *
          Math.sin(arc) *
          (1 +
            billow * (0.35 + 0.65 * u) +
            0.007 * Math.sin(17 * u + 8 * a - s.age * 3) * flute);
        const y =
          skirt +
          Math.cos(arc) * (2.86 + 0.13 * flute) +
          (0.135 * ripple - 0.34 * load + 0.08 * flute) * u * u +
          0.41 * shock * (1 - u);
        vertex.set(r * dx, y - 1.05, r * dz).applyQuaternion(rotation);
        vertex.y += 1.05;
        const x = vertex.x + collapse * 5.7,
          z = vertex.z * (1 - 0.35 * collapse);
        let floor = ground;
        if (collapse > 0) {
          const wx = s.p.x + x * c + z * sn,
            wz = s.p.z + z * c - x * sn;
          floor = water
            ? swell(wx, wz, s.time) - root.position.y
            : surface({ x: wx, z: wz }, s.time).y - root.position.y;
        }
        const flat =
          floor +
          0.07 +
          0.13 * flute +
          0.15 * Math.sin(13 * a + u * 14) +
          0.15 * (1 - u);
        points.setXYZ(
          j * cols + i,
          x,
          T.MathUtils.lerp(vertex.y, flat, collapse),
          z,
        );
      }
      if (i % 8 === 0) {
        const n = i / 4;
        ends.setXYZ(n, Math.sign(dx || 1) * 0.32, 1.05, 0);
        ends.copyAt(n + 1, points, rows * cols + i);
      }
    }
    points.needsUpdate = ends.needsUpdate = true;
    geo.computeVertexNormals();
    strings.visible = collapse < 0.6;
    silk.children.slice(2).forEach((o) => (o.visible = strings.visible));
    silk.scale.y = collapse ? 1 : Math.max(0.16, stretch);
  };
}

function seatModel(root) {
  const seat = group(root);
  block(seat, dark, 0, 0.36, 0.296, 0.53, 1.12, 0.19);
  block(seat, olive, 0, -0.114, -0.042, 0.53, 0.18, 0.55);
  block(seat, dark, 0, 0.782, 0.204, 0.419, 0.27, 0.15);
  block(seat, 0xffbb29, 0, 0.796, 0.397, 0.23, 0.063, 0.01);
  for (const side of [-1, 1]) {
    block(seat, steel, side * 0.239, 0.34, 0.39, 0.042, 1.13, 0.061);
    block(seat, dark, side * 0.25, 0.008, -0.02, 0.08, 0.19, 0.54);
    mesh(
      seat,
      new T.CylinderGeometry(0.056, 0.076, 0.54),
      steel,
      side * 0.131,
      0.046,
      0.423,
    );
  }
  return seat;
}
function raftModel(root) {
  const raft = group(root);
  raft.name = "Survival raft";
  const tube = mesh(
    raft,
    new T.TorusGeometry(0.798, 0.18, 12, 56),
    orange,
    0,
    0.145,
    0,
  );
  tube.rotation.x = Math.PI / 2;
  oval(raft, dark, 0, 0.079, 0, 0.74, 0.071, 0.74);
  for (let i = 0; i < 8; i++) {
    const ring = group(raft);
    ring.rotation.y = (i * tau) / 8;
    block(ring, i % 2 ? 0xfbe897 : dark, 0, 0.315, 0.8, 0.096, 0.038, 0.15);
  }
  raft.scale.z = 1.39;
  return raft;
}
export async function createModel(scene, signal) {
  const root = new T.Group();
  root.name = "Detailed rescue";
  const body = group(root);
  const animate = await aviator(body);
  if (signal.aborted) return;
  await idle();
  if (signal.aborted) return;
  const silk = parachute(body);
  const seat = seatModel(root);
  let raft;
  const cockpit = group(root);
  oval(cockpit, 0x151c24, 0, 0.913, -3.6, 0.51, 0.145, 1.52).rotation.x =
    -0.078;
  for (const side of [-1, 1])
    block(
      cockpit,
      steel,
      side * 0.405,
      0.923,
      -3.6,
      0.035,
      0.086,
      1.83,
    ).rotation.x = -0.078;
  const shade = mesh(
    root,
    new T.CircleGeometry(0.49, 32),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
      color: 0x151926,
    }),
    0,
    0,
    0,
  );
  shade.rotation.x = -Math.PI / 2;
  shade.scale.y = 0.57;
  const drogue = group(root);
  oval(drogue, 0xcac1a3, 0, 0, 0, 0.68, 0.36, 0.68);
  for (let i = 0; i < 8; i++)
    cord(
      drogue,
      belt,
      [
        [0.65 * Math.sin((i * tau) / 8), 0, 0.65 * Math.cos((i * tau) / 8)],
        [0, -2.8, 0],
      ],
      0.008,
    );
  const level = new T.Quaternion();
  scene.add(root);
  return {
    update(s) {
      const elapsed = s.landed ? s.age - s.landed : 0,
        rest = smooth(elapsed, 0, 0.68);
      const water = s.safe && s.surface === "Water";
      const float = water ? smooth(elapsed, 0.25, 1.45) : 0;
      body.position.copy(s.p);
      cockpit.position.copy(s.jet.p);
      cockpit.rotation.copy(s.jet.rotation);
      cockpit.visible = !s.jet.end;
      shade.visible = !!s.safe && !water;
      shade.position.copy(s.p).y -= 0.925;
      if (s.safe && !water) body.position.y -= 0.14 * Math.sin(Math.PI * rest);
      // Wait until final descent over water. A short frame skip can also
      // take us directly to splashdown, so always handle that case.
      if (
        !raft &&
        (water ||
          (!s.landed &&
            s.open === 1 &&
            s.v.y < 0 &&
            s.clearance < 18 &&
            surface(s.p, s.time).kind === "Water"))
      ) {
        raft = raftModel(root);
      }
      if (water) {
        const wave = swell(s.p.x, s.p.z, s.time);
        body.position.y =
          wave + 0.94 - rest * 0.98 + smooth(elapsed, 1, 2.5) * 0.24;
        raft.position.set(s.p.x, wave, s.p.z);
        raft.rotation.set(
          0.08 * Math.cos(s.time),
          s.yaw,
          0.06 * Math.sin(s.time * 1.4),
        );
        const inflation = smooth(elapsed, 0.85, 2.38);
        raft.scale.set(inflation, inflation, inflation * 1.39);
      }
      if (raft) raft.visible = !!water && elapsed > 0.85;
      const swing = s.open * (1 - rest);
      level.setFromEuler(
        new T.Euler(s.swing.pitch * swing, s.yaw, s.swing.roll * swing, "YXZ"),
      );
      body.quaternion
        .setFromEuler(s.rotation)
        .slerp(level, smooth(s.age, 0.19, 1.19));
      animate(s, rest, float);
      silk(s, rest, water);
      seat.visible = !s.seat?.done && !s.landed;
      if (s.seat) {
        seat.position.copy(s.seat.p);
        const a = s.age - s.separated;
        seat.rotation.set(a * 2.7, s.rotation.y + a, a * 1.7);
      } else {
        seat.position.copy(s.p);
        seat.quaternion.copy(body.quaternion);
      }
      drogue.visible = s.age > 0.36 && !s.separated && !s.landed;
      if (drogue.visible) {
        const dir = s.v.clone().normalize().negate();
        drogue.position.copy(s.p).addScaledVector(dir, 3.4);
        drogue.quaternion.setFromUnitVectors(new V(0, 1, 0), dir);
      }
      return body.position;
    },
    dispose() {
      root.removeFromParent();
      const materials = new Set();
      root.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) materials.add(object.material);
      });
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}
