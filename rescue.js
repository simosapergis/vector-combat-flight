import * as T from "three";
import { advance, eject, surface } from "./escape.js";
import { box, part } from "./jet.js";

const V = T.Vector3,
  $ = (s) => document.querySelector(s);
const up = new V(0, 1, 0);
function aboveSurface(pos, time) {
  pos.y = Math.max(pos.y, surface(pos, time).y + 1);
}

// Keep the launch visible even if the detailed model is still downloading.
function launchModel(scene) {
  const root = new T.Group();
  root.name = "Seat launch";
  scene.add(root);
  const body = new T.Group();
  root.add(body);
  box(body, 0x586042, 0, 0.3, 0, 0.4, 0.62, 0.28);
  part(body, new T.SphereGeometry(0.16, 10, 8), 0xadb3aa, 0, 0.75, 0);
  box(body, 0x1b2b35, 0, 0.75, -0.1, 0.29, 0.11, 0.15);
  for (const side of [-1, 1]) {
    box(body, 0x586042, side * 0.24, 0.3, -0.08, 0.12, 0.4, 0.2);
    box(body, 0x586042, side * 0.11, -0.42, -0.1, 0.17, 0.82, 0.2);
  }
  const seat = box(root, 0x252b30, 0, 0, 0, 0.52, 1.1, 0.18);
  const canopy = part(
    body,
    new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    0xf1dfbb,
    0,
    5.3,
    0,
  );
  return {
    update(s) {
      body.position.copy(s.p);
      body.quaternion.setFromEuler(s.rotation);
      if (s.separated) body.rotation.set(0, s.yaw, 0);
      seat.visible = !s.landed && !s.seat?.done;
      seat.position.copy(s.seat?.p ?? s.p);
      seat.quaternion.copy(body.quaternion);
      seat.translateY(0.36);
      seat.translateZ(0.3);
      canopy.visible = s.open > 0 && !s.landed;
      canopy.scale.set(4 * s.open, 2.8 * s.open, 4 * s.open);
      return body.position;
    },
    dispose() {
      root.removeFromParent();
      root.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}

export function rescue(scene, plane, fx, flight, onLanding) {
  const s = eject(flight);
  const glass = plane.userData.glass;
  const loading = new AbortController();
  let model = launchModel(scene);
  import("./rescue-model.js")
    .then(({ createModel }) => {
      if (!loading.signal.aborted) return createModel(scene, loading.signal);
    })
    .then((detail) => {
      if (!detail) return;
      if (loading.signal.aborted) return detail.dispose();
      model.dispose();
      model = detail;
    })
    .catch((error) =>
      console.error("Could not load detailed rescue model", error),
    );
  const inset = new T.PerspectiveCamera(43, 1.6, 0.25, 21000);
  const feed = $("#feed"),
    outcome = $("#outcome"),
    hud = $("#hud");
  const telemetry = $("#telemetry div"),
    phase = $("#telemetry strong");
  const label = feed.firstElementChild;
  hud.classList.add("rescuing");
  $("#rescue").hidden = feed.hidden = false;
  plane.visible = true;
  label.textContent = flight.name + " · Live";
  let closeUp = false,
    zoom = 0;
  let impact = false,
    ended = false;
  const target = new V(),
    offset = new V();
  function update(dt, camera, steer, pull) {
    advance(s, dt, steer, pull);
    const j = s.jet;
    plane.position.copy(j.p);
    plane.rotation.copy(j.rotation);
    if (s.age > 0.09 && s.age < 0.36)
      fx.rocket(s.p.clone().addScaledVector(s.axis, -0.34), s.axis);
    if (j.end && !impact) {
      impact = true;
      plane.visible = false;
      const lost = j.end === "Out of range";
      if (!lost) fx.blast(j.p, 0.48, j.end === "Water");
      label.textContent = lost ? "Aircraft out of range" : j.end + " impact";
    }
    if (!j.end) {
      for (const nozzle of plane.userData.nozzles) {
        nozzle.visible = j.fuel > 0;
        nozzle.material.uniforms.time.value = s.time;
        nozzle.material.uniforms.power.value = j.throttle;
      }
    }
    if (s.landed && !ended) {
      ended = true;
      $("#cam").hidden = true;
      hud.classList.add("landed");
      outcome.hidden = false;
      outcome.classList.toggle("failed", !s.safe);
      outcome.firstElementChild.textContent = s.phase;
      onLanding(s);
      if (s.surface === "Water")
        fx.blast(s.p.clone().addScaledVector(up, -0.88), 0.035, true);
    }
    glass.visible = s.age < 2 && !s.jet.end;
    glass.position.set(
      0,
      Math.max(0, 17 * s.age - 5 * s.age * s.age),
      8 * s.age,
    );
    glass.rotation.x = -s.age * 0.9;
    const pos = model.update(s);
    const rest = T.MathUtils.smoothstep(s.age - (s.landed || s.age), 0, 1.7);
    const wide = s.open * (1 - rest);
    const distance =
      Math.max(11.9, 8.9 / camera.aspect) + Math.abs(s.turn) * 1.25;
    const radiusWide =
      T.MathUtils.lerp(5.1, distance, wide) +
      (1 - s.open) * Math.max(0, 1 / camera.aspect - 1) * 1.5;
    zoom = T.MathUtils.damp(zoom, closeUp && !ended ? 1 : 0, 5, dt);
    const radius = T.MathUtils.lerp(
      radiusWide,
      Math.max(2.28, 1.58 / camera.aspect),
      zoom,
    );
    const azimuth =
      s.yaw +
      0.24 +
      zoom * 2.35 +
      2.05 * rest +
      1.18 * (1 - T.MathUtils.smoothstep(s.age, 0.3, 1.72));
    offset.set(
      Math.sin(azimuth) * radius,
      T.MathUtils.lerp(2.1 + wide * 2.1 - rest * 0.65, 0.26, zoom),
      Math.cos(azimuth) * radius,
    );
    camera.position.copy(pos).add(offset);
    // Keep the landing portrait clear of hills behind the camera.
    if (rest > 0 && surface(camera.position, s.time).y > pos.y + 1) {
      offset.applyAxisAngle(up, Math.PI);
      camera.position.copy(pos).add(offset);
    }
    aboveSurface(camera.position, s.time);
    target
      .copy(pos)
      .addScaledVector(
        up,
        T.MathUtils.lerp(0.38 + 3.17 * wide - 0.36 * rest, 0.065, zoom),
      );
    // Give the live inset clearance on the right of landscape displays.
    if (!feed.hidden && camera.aspect > 1.15)
      target.addScaledVector(
        offset.cross(up).normalize(),
        -wide * 1.35 * (1 - zoom),
      );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    if (!feed.hidden) {
      const elapsed = j.end ? s.time - j.ended : 0;
      if (elapsed > 3.5) feed.hidden = true;
      else {
        offset.set(19, 10, 26).applyAxisAngle(up, j.rotation.y);
        if (j.end)
          offset.multiplyScalar(
            1 + T.MathUtils.smoothstep(elapsed, 0, 1.6) * 1.6,
          );
        inset.position.copy(j.p).add(offset);
        aboveSurface(inset.position, s.time);
        inset.lookAt(
          target
            .copy(j.p)
            .addScaledVector(up, j.end ? Math.min(elapsed * 9, 8) : 0),
        );
      }
    }
    fx.update(dt, camera);
    const display = ended ? (s.safe ? "Recovery" : "Impact") : s.phase;
    if (phase.textContent !== display) phase.textContent = display;
    const info = ended
      ? flight.name + " · " + s.surface
      : Math.max(0, Math.round(s.clearance)) +
        " m AGL  ·  " +
        s.v.y.toFixed(1) +
        " m/s";
    if (telemetry.textContent !== info) telemetry.textContent = info;
  }
  return {
    update,
    changeView() {
      if (!ended) closeUp = !closeUp;
    },
    get landed() {
      return ended;
    },
    render(renderer, env, t) {
      if (feed.hidden) return;
      const scale =
        renderer.domElement.clientWidth /
        document.body.getBoundingClientRect().width;
      const b = feed.getBoundingClientRect(),
        c = renderer.domElement.getBoundingClientRect();
      const rect = [
        (b.left - c.left) * scale,
        (c.bottom - b.bottom) * scale,
        b.width * scale,
        b.height * scale,
      ];
      renderer.setScissor(...rect);
      renderer.setScissorTest(true);
      renderer.setViewport(...rect);
      renderer.clear();
      env(inset, t);
      renderer.render(scene, inset);
      renderer.setScissorTest(false);
      renderer.setViewport(
        0,
        0,
        renderer.domElement.clientWidth,
        renderer.domElement.clientHeight,
      );
    },
    dispose() {
      loading.abort();
      model.dispose();
      glass.visible = true;
      glass.position.setScalar(0);
      glass.rotation.set(0, 0, 0);
      plane.visible = true;
      hud.classList.remove("rescuing", "landed");
      $("#rescue").hidden = outcome.hidden = true;
      fx.clear();
    },
  };
}
