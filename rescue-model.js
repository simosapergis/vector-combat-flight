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

function aviator(g) {
  const torso = group(g);
  oval(g, olive, 0, 0, 0, 0.205, 0.135, 0.14);
  oval(torso, olive, 0, 0.29, 0, 0.221, 0.376, 0.143);
  block(torso, dark, 0, 0.31, 0.16, 0.385, 0.48, 0.186);
  block(torso, olive, 0, 0.32, 0.23, 0.337, 0.402, 0.095);
  block(torso, belt, 0, 0.34, 0.283, 0.046, 0.388, 0.013);
  block(torso, dark, 0, 0.08, 0, 0.425, 0.078, 0.31);
  block(torso, steel, 0, 0.08, -0.16, 0.09, 0.06, 0.02);
  const head = group(torso, 0, 0.683, -0.035);
  oval(head, dark, 0, -0.116, 0, 0.104, 0.11, 0.095);
  oval(head, 0x989d90, 0, 0.034, 0, 0.153, 0.177, 0.172);
  oval(
    head,
    new T.MeshPhongMaterial({
      color: 0x10232e,
      specular: 0xaccfe8,
      shininess: 27,
    }),
    0,
    0.024,
    -0.081,
    0.158,
    0.104,
    0.137,
  );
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
  const limbs = [];
  for (const side of [-1, 1]) {
    oval(head, dark, 0.14 * side, -0.024, 0, 0.036, 0.088, 0.074);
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
    const vest = oval(torso, orange, x, 0.44, 0, 0.058, 0.17, 0.161);
    const arm = group(torso, 0.224 * side, 0.486, 0);
    oval(arm, olive, 0, -0.146, 0, 0.081, 0.202, 0.084);
    block(arm, 0x333e36, 0.068 * side, -0.119, 0, 0.029, 0.103, 0.096);
    const elbow = group(arm, 0, -0.295, 0);
    oval(elbow, olive, 0, -0.126, 0, 0.069, 0.175, 0.067);
    const glove = oval(elbow, dark, 0, -0.309, 0, 0.06, 0.092, 0.057);
    const thigh = group(g, 0.106 * side, 0, 0);
    oval(thigh, olive, 0, -0.195, 0, 0.109, 0.275, 0.126);
    block(thigh, belt, 0, -0.13, 0, 0.215, 0.056, 0.25);
    block(thigh, 0x717455, side * 0.084, -0.254, 0, 0.07, 0.155, 0.152);
    const knee = group(thigh, 0, -0.409, 0);
    oval(knee, olive, 0, -0.18, 0, 0.087, 0.243, 0.094);
    oval(knee, dark, 0, -0.357, 0, 0.085, 0.136, 0.092);
    block(knee, dark, 0, -0.466, -0.049, 0.155, 0.123, 0.285);
    block(knee, 0x161b1a, 0, -0.52, -0.049, 0.16, 0.036, 0.29);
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
    head.rotation.y = -s.turn * 0.45;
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
        free * (0.42 + 0.1 * side * Math.sin(s.age * 2)) * (1 - rest) +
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
  const colors = [],
    index = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * cols + i,
        b = j * cols + ((i + 1) % cols);
      if (j < rows) index.push(a, b, a + cols, b, b + cols, a + cols);
      const panel = Math.floor(i / 8) % 7;
      const c = new T.Color(
        panel < 2 ? 0xf4641e : panel === 2 ? 0xd4c699 : 0xeee9d6,
      );
      c.multiplyScalar(
        (i % 8 === 0 ? 0.58 : 1) * (j === 1 || j === 12 ? 0.74 : 1),
      ).toArray(colors, a * 3);
    }
  geo.setIndex(index);
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const cloth = mesh(
    silk,
    geo,
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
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
  let settled = false;
  return (s, rest, water) => {
    if (settled) return;
    silk.visible = !!s.separated && s.safe !== false;
    if (!silk.visible) return;
    const stretch = smooth(s.age - s.separated, 0, 0.36);
    const collapse = smooth(s.age - (s.landed || s.age), 0, 2.4);
    settled = collapse === 1 && !water;
    const radius = 0.12 + 3.99 * s.open;
    const skirt = 1.03 + stretch * 4.3;
    const ground = water ? -0.18 : -0.94;
    const c = Math.cos(s.yaw),
      sn = Math.sin(s.yaw);
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * tau,
        dx = Math.sin(a),
        dz = Math.cos(a),
        flute = Math.abs(Math.sin((i * Math.PI) / 8));
      for (let j = 0; j <= rows; j++) {
        const u = j / rows,
          arc = 0.063 + u * 1.48;
        const r =
          radius *
          Math.sin(arc) *
          (1 + 0.047 * flute + 0.009 * Math.sin(a * 6 + s.age * 3));
        const y =
          skirt +
          Math.cos(arc) * (2.86 + 0.13 * flute) +
          0.064 * Math.sin(a * 3 + s.age * 2) * u;
        const x = r * dx + collapse * 5.7,
          z = r * dz * (1 - 0.35 * collapse);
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
        points.setXYZ(j * cols + i, x, T.MathUtils.lerp(y, flat, collapse), z);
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
export function rescueModel(scene, plane) {
  const root = group(scene),
    body = group(root),
    animate = aviator(body),
    silk = parachute(body);
  const seat = seatModel(root),
    raft = raftModel(root);
  const glass = plane.userData.glass;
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
      raft.visible = !!water && elapsed > 0.85;
      const swing = s.open * (1 - rest);
      level.setFromEuler(
        new T.Euler(
          0.085 * Math.sin(s.age * 1.65) * swing,
          s.yaw,
          (s.turn * 0.24 + 0.058 * Math.sin(s.age * 1.34)) * swing,
          "YXZ",
        ),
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
      glass.visible = s.age < 2 && !s.jet.end;
      glass.position.set(
        0,
        Math.max(0, 17 * s.age - 5 * s.age * s.age),
        8 * s.age,
      );
      glass.rotation.x = -s.age * 0.9;
      return body.position;
    },
    dispose() {
      glass.visible = true;
      glass.position.setScalar(0);
      glass.rotation.set(0, 0, 0);
      root.removeFromParent();
      root.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
      });
    },
  };
}
