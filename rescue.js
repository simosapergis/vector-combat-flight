import * as T from "three";
import { advance, eject, surface } from "./escape.js";
import { rescueModel } from "./rescue-model.js";

const V = T.Vector3,
  $ = (s) => document.querySelector(s);
const up = new V(0, 1, 0);
function aboveSurface(pos, time) {
  pos.y = Math.max(pos.y, surface(pos, time).y + 1);
}

export function rescue(scene, plane, fx, flight) {
  const s = eject(flight),
    model = rescueModel(scene, plane);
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
      hud.classList.add("landed");
      outcome.hidden = false;
      outcome.classList.toggle("failed", !s.safe);
      outcome.firstElementChild.textContent = s.phase;
      if (s.surface === "Water")
        fx.blast(s.p.clone().addScaledVector(up, -0.88), 0.035, true);
    }
    const pos = model.update(s);
    const rest = T.MathUtils.smoothstep(s.age - (s.landed || s.age), 0, 1.7);
    const wide = s.open * (1 - rest);
    const distance =
      Math.max(11.9, 8.9 / camera.aspect) + Math.abs(s.turn) * 1.25;
    const radius =
      T.MathUtils.lerp(5.1, distance, wide) +
      (1 - s.open) * Math.max(0, 1 / camera.aspect - 1) * 1.5;
    const azimuth =
      s.yaw +
      0.24 +
      2.05 * rest +
      1.18 * (1 - T.MathUtils.smoothstep(s.age, 0.3, 1.72));
    offset.set(
      Math.sin(azimuth) * radius,
      2.1 + wide * 2.1 - rest * 0.65,
      Math.cos(azimuth) * radius,
    );
    camera.position.copy(pos).add(offset);
    // Keep the landing portrait clear of hills behind the camera.
    if (rest > 0 && surface(camera.position, s.time).y > pos.y + 1) {
      offset.applyAxisAngle(up, Math.PI);
      camera.position.copy(pos).add(offset);
    }
    aboveSurface(camera.position, s.time);
    target.copy(pos).addScaledVector(up, 0.38 + 3.17 * wide - 0.36 * rest);
    // Give the live inset clearance on the right of landscape displays.
    if (!feed.hidden && camera.aspect > 1.15)
      target.addScaledVector(offset.cross(up).normalize(), -wide * 1.35);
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
      model.dispose();
      plane.visible = true;
      hud.classList.remove("rescuing", "landed");
      $("#rescue").hidden = outcome.hidden = true;
      fx.clear();
    },
  };
}
