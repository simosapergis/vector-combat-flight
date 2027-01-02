import { approach, approachCue, followApproach, landingError } from "./landing.js";
import { pickSites, sectors, canyonSites, positions, blockedByTerrain } from "./target-sites.js";
import { aircraft as names, formatTime, speedTiers, combat, escapeOutcome, fuelBurn, loadout, newFlight, returnReserve } from "./scoring.js";
import { debrief, bestMedal, logbook, revealScore } from "./debrief.js";
import { createRadar } from "./radar.js";
import { rescue } from "./rescue.js";
import { effects } from "./effects.js";
import * as T from "three";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import "./results.css";
import { jet, box, part } from "./jet";
import { world, height, light } from "./world";

const $ = (q) => document.querySelector(q),
  V = T.Vector3,
  clamp = T.MathUtils.clamp;
const renderer = new T.WebGLRenderer({
  canvas: $("canvas"),
  antialias: true,
  alpha: false,
});
renderer.autoClear = false;
const scene = new T.Scene(),
  preview = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.2, 21000),
  show = new T.PerspectiveCamera(32, 1, 0.1, 200);
const env = world(scene);
light(preview);
const rim = new T.DirectionalLight(0xfff4dd, 1.35);
rim.position.set(4, 3, 5);
const keyLight = new T.DirectionalLight(0xffc28c, 2.2);
keyLight.position.set(-2, 1, -3);
preview.add(keyLight);
preview.add(rim);
const planes = [0, 1, 2].map(jet);
const roles = [
  "Stealth multirole",
  "Twin-engine multirole",
  "Delta-wing interceptor",
];
const speeds = [310, 345, 380];
const turns = [0.61, 0.72, 0.56];
const maxBank = 1.14;
const shapes = [
  "M50 1L58 23 64 28 65 36 94 58 94 69 65 64 64 75 78 87 78 95 56 90 55 95 45 95 44 90 22 95 22 87 36 75 35 64 6 69 6 58 35 36 36 28 42 23Z",
  "M50 1L56 25 72 35 73 39 61 38 62 45 95 78 95 84 61 80 59 92 41 92 39 80 5 84 5 78 38 45 39 38 27 39 28 35 44 25Z",
  "M50 1L56 28 61 34 94 80 94 86 57 81 56 92 44 92 43 81 6 86 6 80 39 34 44 28Z",
];
$("nav").innerHTML =
  names
    .map(
      (n, i) =>
        `<button><svg viewBox="0 0 100 100"><path d="${shapes[i]}"/></svg>${n}</button>`,
    )
    .join("") +
  '<button id="go">Take off <svg viewBox="0 0 24 24"><path d="M4 4L12 12 4 20M12 4L20 12 12 20"/></svg></button>';
let recovery = null;
const landingPanel = $("#approach");
const assistButton = $("#assist");
const approachLabel = $("#approach small");
const approachInstruction = $("#approach b");
let assisting = false;
function resetApproach() {
  assisting = false;
  landingPanel.hidden = true;
  assistButton.hidden = true;
}
assistButton.onclick = () => {
  if (!playing || recovery || paused || assistButton.hidden) return;
  assisting = !assisting;
  if (assisting) flight.usedAssist = true;
  clear();
};
let pitchRate = 0, bankRate = 0;
let manualPitchRate = 0;
const gravity = 9.81;
const pitchLimit = 1.22;
let k = 0,
  plane,
  playing = false,
  paused = false,
  cockpit = false,
  p = new V(),
  yaw,
  pitch,
  bank,
  roll,
  speed,
  throttle,
  fuel,
  rail,
  flight,
  launch,
  gunTimer,
  missileTimer,
  t = 0;
let canyon = false;
function chooseTerrain(selected) {
  if (selected !== canyon) env.selectTerrain(selected);
  canyon = selected;
  $("#island").setAttribute("aria-pressed", !canyon);
  $("#canyon").setAttribute("aria-pressed", canyon);
  $("#objective").textContent = canyon
    ? "Clear 1 position and land on the carrier"
    : "Destroy 3 targets and land on the carrier";
  const medal = bestMedal(canyon);
  $("#bestMedal").textContent = medal === "No medal" ? medal : "Best · " + medal;
}
$("#island").onclick = () => chooseTerrain(false);
$("#canyon").onclick = () => chooseTerrain(true);

function select(i) {
  chooseTerrain(canyon);
  plane?.removeFromParent();
  k = i;
  plane = planes[i];
  preview.add(plane);
  plane.position.setScalar(0);
  plane.rotation.set(0, 0, 0);
  plane.visible = true;
  plane.userData.nozzles.forEach((n) => (n.visible = false));
  $("h1").textContent = names[i].toUpperCase();
  $("h1").classList.toggle("long", i === 2);
  $("#role").textContent = roles[i].toUpperCase() + " FIGHTER";
  const turnRate = Math.round(T.MathUtils.radToDeg(turns[i] * Math.sin(maxBank)));
  $("article").innerHTML = `
    <div><small>Max speed</small>${speeds[i]} <em>m/s</em></div>
    <div><small>Turn rate</small>${turnRate} <em>°/s</em></div>
    <div><small>Gun</small>${loadout.rounds}</div>
    <div><small>Missiles</small>${loadout.missiles}</div>`;
  names.forEach((_, j) => {
    $("nav").children[j].classList.toggle("selected", j === i);
    $("nav").children[j].setAttribute("aria-pressed", j === i);
    $("nav").children[j].onclick = () => select(j);
  });
}
select(0);
let aspect;
const viewport = window.visualViewport;
function resize() {
  // A phone can keep its old layout viewport during rotation or page zoom.
  // Fit one game surface to the visible area, including its pan offset.
  const scale = viewport?.scale || 1;
  const width = Math.round((viewport?.width ?? innerWidth) * scale);
  const height = Math.round((viewport?.height ?? innerHeight) * scale);
  if (!width || !height) return;
  const style = document.body.style;
  style.left = (viewport?.offsetLeft ?? 0) + "px";
  style.top = (viewport?.offsetTop ?? 0) + "px";
  style.width = width + "px";
  style.height = height + "px";
  style.transform = scale === 1 ? "none" : `scale(${1 / scale})`;

  const pixelRatio = Math.min(
    devicePixelRatio,
    matchMedia("(pointer:coarse)").matches ? 1.25 : 1.6,
    Math.sqrt(2350000 / (width * height)),
  );
  if (
    aspect === width / height &&
    renderer.domElement.width === Math.floor(width * pixelRatio) &&
    renderer.domElement.height === Math.floor(height * pixelRatio)
  ) return;
  aspect = width / height;
  renderer.setDrawingBufferSize(width, height, pixelRatio);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  show.setViewOffset(
    width,
    height,
    width * (aspect <= 1 ? 0 : -0.18),
    height * (aspect <= 1 ? -0.024 : 0.065),
    width,
    height,
  );
  if (paused) render();
}
window.addEventListener("resize", resize);
viewport?.addEventListener("resize", resize);
viewport?.addEventListener("scroll", resize);
document.addEventListener("fullscreenchange", resize);
resize();
let audio,
  engine,
  volume,
  muted = true;
function sound() {
  if (!audio) {
    audio = new AudioContext();
    engine = audio.createOscillator();
    volume = audio.createGain();
    engine.type = "triangle";
    engine.connect(volume).connect(audio.destination);
    volume.gain.value = 0;
    engine.start();
  }
  audio.resume();
}
function beep(f, d = 0.12, type = "square") {
  if (muted || !audio) return;
  let a = audio.createOscillator(),
    b = audio.createGain();
  a.type = type;
  a.frequency.value = f;
  a.frequency.exponentialRampToValueAtTime(f * 0.45, audio.currentTime + d);
  b.gain.value = 0.075;
  b.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d);
  a.connect(b).connect(audio.destination);
  a.start();
  a.stop(audio.currentTime + d);
}
function icon() {
  $("#sound").innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9H7L12 5V19L7 15H3Z ' +
    (muted ? "M16 9L22 15M22 9L16 15" : "M16 7Q21 12 16 17M19 4Q27 12 19 20") +
    '"/></svg>';
}
icon();
$("#sound").onclick = () => {
  sound();
  muted = !muted;
  icon();
  beep(600);
};
$("#full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.();
if (!document.fullscreenEnabled) $("#full").hidden = true;
const weaponTaps = new Set();
const keys = new Set(),
  dialog = $("dialog");
let stickX = 0,
  stickY = 0;
function clear() {
  keys.clear();
  weaponTaps.clear();
  stickX = stickY = 0;
  $("#pad div").style.transform = "none";
}
function modal(title, msg, end = false) {
  paused = true;
  clear();
  dialog.classList.toggle("results", end);
  dialog.innerHTML =
    "<h2>" +
    title +
    "</h2>" +
    msg +
    '<button class="primary">' +
    (end ? "Fly again" : playing ? "Resume" : "Got it") +
    "</button>" +
    (playing ? "<button>Aircraft selection</button>" : "");
  dialog.showModal();
  dialog.scrollTop = 0;
  if (end) revealScore(dialog);
  $("dialog .primary").onclick = () => {
    dialog.close();
    paused = false;
    if (end) start();
  };
  if (playing)
    $("dialog button:last-child").onclick = () => {
      dialog.close();
      clearRecovery();
      resetWeapons();
      playing = paused = false;
      ui();
      select(k);
    };
}
dialog.oncancel = (e) => {
  e.preventDefault();
  if (!dialog.querySelector(".primary").textContent.includes("again"))
    $("dialog .primary").click();
};
function showBook(selected) {
  modal("Pilot records", logbook(selected));
  for (const tab of dialog.querySelectorAll("[data-book]"))
    tab.onclick = () => showBook(tab.dataset.book === "1");
}
$("#records").onclick = () => showBook(canyon);
$("#help").onclick = () =>
  modal(
    "Flight controls",
    `<p>← → or A D · Bank and turn<br>↑ ↓ · Nose up / down<br>W S · Increase / decrease throttle<br>R · 360° roll &nbsp; C · Change view<br>E · Eject once · Automatic parachute<br>← → Steer · ↑ Glide · ↓ Brake<br>Space · Gun &nbsp; M · Missile &nbsp; Esc · Pause</p>
<p>On touchscreens steer with the left stick. Push up to climb. Tap the missile to launch it. Hold the three rounds to fire the gun. Center an orange target until it turns green for weapon assist.</p>
<p>The radar points forward. Orange squares mark targets, green marks your lock, and the blue bar shows the carrier. The outer ring shows the displayed range.</p><p>GUN + MSL means both weapons can reach (1,800 m). MSL ONLY means use missiles or close in. Gun kills earn 50 points, missile kills 25. ${canyon ? "Clear all 3 targets at a numbered position for Bronze and a one-time 25 points. Land with 1, 3 or 6 cleared positions for Silver, Gold or Ace. Shaded markers indicate terrain blocking your shot." : "Destroy 3 targets for Bronze. Land the jet with 3, 10 or 18 kills for Silver, Gold or Ace."} A fatal crash or failed ejection ends the flight with zero points. Save ammo and fuel for landing bonuses.</p>
<p><b>Mission speed bonus</b> · Destroy all 18 targets and land safely. The clock runs from catapult launch to touchdown and stops while paused. Only the fastest qualifying tier counts.</p>
<p>${speedTiers.map(({ minutes, points }) => "Under " + minutes + " min · +" + points + " pts").join("<br>")}</p>
<p>Launch is automatic. Follow the ship marker and turn toward the carrier from either end, about 1.5 km out over water. Tap Land assist or press L to guide the jet to touchdown. Steer or adjust throttle to take over. A safe landing earns 150 points, or 50 if you used assist at any time this flight. Flying manually? Aim for 85 m/s, follow the yellow line and descend gently with wings level.</p>`,
  );
$("#cam").onclick = () => {
  if (recovery) recovery.changeView();
  else cockpit = !cockpit;
};
function press(code) {
  if (!playing || paused) return;
  if (code === "KeyE") return launchSeat();
  if (code === "KeyC") return $("#cam").click();
  if (recovery && !code.startsWith("Arrow") && code !== "Escape") return;
  if (code === "KeyL") return assistButton.click();
  if (["KeyW","KeyS","KeyA","KeyD","KeyR"].includes(code) || code.startsWith("Arrow")) assisting = false;
  keys.add(code);
  if (code === "KeyR" && launch >= 3 && !roll) roll = 0.001;
  if (code === "Escape") $("#help").click();
}
onkeydown = (e) => {
  if (playing && !paused) {
    if (recovery?.landed && e.code !== "Escape") return;
    e.preventDefault();
    if (!e.repeat) press(e.code);
  }
};
onkeyup = (e) => keys.delete(e.code);
onblur = () => {
  clear();
  if (playing && !paused) $("#help").click();
};
for (let b of document.querySelectorAll("[data-key]")) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    press(b.dataset.key);
    // A quick touch can start and end between two flight frames.
    if (b.classList.contains("weapon")) weaponTaps.add(b.dataset.key);
    b.classList.add("active");
  };
  b.onlostpointercapture = () => {
    keys.delete(b.dataset.key);
    b.classList.remove("active");
  };
}
const pad = $("#pad");
pad.onpointerdown = (e) => {
  pad.setPointerCapture(e.pointerId);
  pad.onpointermove(e);
};
pad.onpointermove = (e) => {
  if (!pad.hasPointerCapture(e.pointerId)) return;
  const r = pad.getBoundingClientRect();
  assisting = false;
  stickX = clamp(((e.clientX - r.left) / r.width - 0.5) * 2.8, -1, 1);
  stickY = clamp((0.5 - (e.clientY - r.top) / r.height) * 2.8, -1, 1);
  const travel = (pad.clientWidth - pad.firstChild.offsetWidth) / 2;
  pad.firstChild.style.transform =
    "translate(" + stickX * travel + "px," + -stickY * travel + "px)";
};
pad.onlostpointercapture = () => {
  stickX = stickY = 0;
  pad.firstChild.style.transform = "none";
};
const targets = [],
  shots = [],
  home = new V(0, 14, 0),
  forward = new V(),
  up = new V(0, 1, 0);
function marker() {
  let el = document.createElement("span");
  $("#marks").append(el);
  return el;
}
const base = marker();
for (let i = 0; i < sectors.length; i++) {
  let g = new T.Group();
  scene.add(g);
  box(g, 0x443832, 0, -12, 0, 35, 48, 35);
  box(g, 0xff5315, 0, 14, 0, 37, 8, 37);
  box(g, 0xffffff, 0, 19, 0, 24, 3, 24);
  box(g, 0xff3913, 0, 21, 0, 14, 2, 14);
  targets.push({ g, el: marker() });
}
function ui() {
  if (!playing) for (const { g } of targets) g.visible = false;
  $("#menu").hidden = playing;
  $("#hud").hidden = $("#cam").hidden = !playing;
}
function clearRecovery() {
  recovery?.dispose();
  recovery = null;
}
function launchSeat() {
  if (!playing || paused || recovery) return;
  clear();
  resetApproach();
  resetWeapons();
  cockpit = pit.visible = false;
  $("#cam").hidden = false;
  recovery = rescue(scene, plane, fx, {
    p, speed, yaw, pitch, bank, roll, throttle, fuel, launch, pitchRate, bankRate,
    time: t, max: speeds[k], name: names[k],
  }, (pilot) => {
    const result = debrief(flight, fuel, escapeOutcome(pilot));
    const details = $("#breakdown");
    details.textContent = result.summary + " · Details ›";
    details.onclick = () => modal(pilot.phase, result.html, true);
  });
  setText(guide, touchControls.matches ? "Stick · Steer and brake · VIEW Camera" : "← → Steer · ↑ Glide · ↓ Brake · C View");
  beep(185, 0.4, "sawtooth");
}
$("#eject").onclick = launchSeat;
$("#again").onclick = () => start();
$("#selectAircraft").onclick = () => {
  clearRecovery();
  clear();
  playing = false;
  ui();
  select(k);
};
function start() {
  resetApproach();
  clearRecovery();
  clear();
  playing = true;
  cockpit = false;
  ui();
  scene.add(plane);
  p.set(0, 14, 155);
  yaw =
    pitch =
    bank =
    roll =
    speed =
    launch =
    gunTimer =
    missileTimer =
      0;
  manualPitchRate = pitchRate = bankRate = 0;
  throttle = 0.56;
  flight = newFlight(canyon);
  $("#positions").hidden = !canyon;
  if (canyon) showPositions();
  displayedSeconds = 0;
  setText(timer, "00:00");
  gain.textContent = "";
  gainUntil = 0;
  fuel = 100;
  resetWeapons();
  const sites = canyon ? canyonSites() : pickSites();
  targets.forEach(({ g, el }, i) => {
    targets[i].position = sites[i].position;
    el.classList.remove("blocked");
    g.position.copy(sites[i]);
    g.visible = true;
    el.hidden = false;
  });
}
$("#go").onclick = start;
function finish(msg, ok = false, outcome = ok ? "landed" : "lost") {
  resetApproach();
  beep(ok ? 760 : 100, 0.7);
  modal(
    ok ? "Landing complete" : "Aircraft lost",
    '<div class="reason">' + msg + "</div>" + debrief(flight, fuel, outcome, names[k], missionTime()).html,
    true,
  );
}
const fx = effects(scene);
const dotGeo = new T.SphereGeometry(1, 8, 6),
  tracer = new T.MeshBasicMaterial({ color: 0xfff893 });
const axisZ = new V(0, 0, -1),
  aim = new V();
function resetWeapons() {
  for (const o of shots) o.mesh.removeFromParent();
  shots.length = 0;
  rail = 0;
  fx.clear();
  for (const rack of plane.userData.racks) rack.visible = true;
}
// Use the same aircraft-to-target distance for the HUD, aim assist and hits.
const gunRange = 1800;
const gunSpeed = 980;
const gunLifetime = gunRange / gunSpeed;

function shoot(big, lock) {
  const dir = forward.clone();
  let mesh,
    side = 0,
    rack;
  if (big) {
    rack = plane.userData.racks[[1, 3, 0, 2][rail++ % 4]];
    mesh = rack.clone();
    scene.add(mesh);
    mesh.position.applyQuaternion(plane.quaternion).add(p);
    mesh.quaternion.copy(plane.quaternion);
    rack.visible = false;
    side = Math.sign(rack.position.x);
  } else {
    mesh = part(scene, dotGeo, tracer);
    mesh.position.copy(p).addScaledVector(dir, 10);
    mesh.position.y -= 1;
    if (lock) dir.subVectors(lock.g.position, mesh.position).normalize();
    mesh.scale.set(0.42, 0.42, 6);
    mesh.lookAt(aim.copy(mesh.position).add(dir));
  }
  shots.push({
    mesh,
    dir,
    big,
    lock,
    rack,
    age: 0,
    speed: big ? speed + 8 : gunSpeed,
    origin: big ? null : p.clone(),
    release: new V(side * 5, -6, 0).applyQuaternion(plane.quaternion),
  });
  beep(big ? 330 : 110, big ? 0.5 : 0.08, "sawtooth");
}
function advance(o, dt) {
  const { mesh, dir, lock } = o;
  o.age += dt;
  if (o.big) {
    if (o.age < 0.14) {
      mesh.position.addScaledVector(o.release, dt);
    } else {
      if (o.age - dt < 0.14) o.rack.visible = true;
      if (lock?.g.visible)
        dir.subVectors(lock.g.position, mesh.position).normalize();
      mesh.quaternion.setFromUnitVectors(axisZ, dir);
      o.speed = Math.min(630, o.speed + dt * 1280);
    }
  }
  const distance = o.speed * dt;
  mesh.position.addScaledVector(dir, distance);
  if (o.big && o.age >= 0.14)
    fx.exhaust(mesh.position, dir, distance, o.age < 0.24);
}
function showPositions() {
  $("#positions").innerHTML = flight.positions.map((count, i) =>
    `<div class="${count === 3 ? "cleared" : ""}"><b>${i+1}</b>${count === 3 ? "✓" : count + "/3"}</div>`
  ).join("");
}

function weapons(dt) {
  let lock = null,
    best = 0.982;
  for (let a of targets)
    if (a.g.visible) {
      let d = a.g.position.clone().sub(p),
        s = d.normalize().dot(forward);
      const blocked = canyon && p.distanceToSquared(a.g.position) < 4700 ** 2 &&
        blockedByTerrain(p, a.g.position);
      a.el.classList.toggle("blocked", blocked);
      if (!blocked && s > best && p.distanceTo(a.g.position) < 3400) {
        best = s;
        lock = a;
      }
    }
  gunTimer -= dt;
  missileTimer -= dt;
  if ((keys.has("Space") || weaponTaps.has("Space")) && gunTimer <= 0 && flight.rounds) {
    flight.rounds--;
    gunTimer = 0.075;
    shoot(false, lock && p.distanceTo(lock.g.position) <= gunRange ? lock : null);
  }
  if ((keys.has("KeyM") || weaponTaps.has("KeyM")) && missileTimer <= 0 && flight.missiles) {
    flight.missiles--;
    missileTimer = 0.75;
    shoot(true, lock);
  }
  weaponTaps.clear();
  for (let i = shots.length - 1; i >= 0; i--) {
    let o = shots[i],
      m = o.mesh;
    advance(o, dt);
    let hit = false;
    for (const a of targets) {
      if (
        !a.g.visible ||
        m.position.distanceTo(a.g.position) >= (o.big ? 55 : 32) ||
        (!o.big && o.origin.distanceTo(a.g.position) > gunRange)
      )
        continue;
      a.g.visible = false;
      a.el.hidden = true;
      if (o.big) flight.missileKills++;
      else flight.gunKills++;
      let bonus = flight.gunKills + flight.missileKills === 3;
      if (flight.positions) {
        const count = ++flight.positions[a.position];
        bonus = count === 3 && combat(flight).cleared === 1;
        showPositions();
      }
      gain.textContent = (o.big ? "MISSILE +25" : "GUN +50") + (bonus ? " · BRONZE +25" : "");
      gainUntil = t + 1.6;
      beep(68, 0.42);
      fx.blast(a.g.position, o.big ? 1 : 0.72);
      hit = true;
      break;
    }
    const ground = height(m.position.x, m.position.z);
    if (!hit && m.position.y <= ground) {
      m.position.y = ground;
      fx.blast(m.position, o.big ? 0.6 : 0.085, ground === 0);
      hit = true;
    }
    if (hit || o.age >= (o.big ? 6 : gunLifetime)) {
      if (o.rack && o.age < 0.14) o.rack.visible = true;
      m.removeFromParent();
      shots.splice(i, 1);
    }
  }
  fx.update(dt, camera);
  return lock;
}
scene.add(camera);
const pit = new T.Group();
camera.add(pit);
part(
  pit,
  new T.TorusGeometry(0.92, 0.048, 8, 64, Math.PI),
  0x212933,
  0,
  -0.31,
  -1.16,
);
box(pit, 0x151e25, 0, -0.77, -1.25, 3, 0.8, 0.26);
for (const side of [-1, 1]) {
  box(pit, 0x212933, side * 0.92, -0.38, -1.16, 0.09, 0.16, 0.09);
  box(pit, 0x212933, side * 0.67, -0.49, -1.09, 0.45, 0.26, 0.12);
}
const displays = [];
box(pit, 0x28333b, 0, -0.56, -1.18, 0.88, 0.48, 0.19);
for (let i = -1; i <= 1; i++) {
  const panel = document.createElement("canvas");
  panel.width = 256;
  panel.height = 192;
  const ctx = panel.getContext("2d");
  const map = new T.CanvasTexture(panel);
  map.colorSpace = T.SRGBColorSpace;
  part(
    pit,
    new T.PlaneGeometry(0.255, 0.19),
    new T.MeshBasicMaterial({ map }),
    i * 0.29,
    -0.438,
    -1.074,
  );
  let lastValue, lastBars;
  displays.push((title, value, percent) => {
    const bars = clamp(Math.ceil(percent * 20), 0, 20);
    if (value === lastValue && bars === lastBars) return;
    lastValue = value;
    lastBars = bars;
    ctx.fillStyle = "#061e25";
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = "#78f4c2";
    ctx.textAlign = "center";
    ctx.font = "bold 30px monospace";
    ctx.fillText(title, 128, 40);
    ctx.font = "bold 58px monospace";
    ctx.fillText(value, 128, 111);
    for (let bar = 0; bar < 20; bar++) {
      ctx.fillStyle = bar < bars ? "#61eabb" : "#1a4947";
      ctx.fillRect(18 + bar * 11, 136, 8, 24);
    }
    map.needsUpdate = true;
  });
}
const hud = $("#hud");
const radar = createRadar($("#radar canvas"), $("#radar span"));
const tape = $("#tape");
const tickWidth = 16;
tape.style.setProperty("--tick", tickWidth + "px");
const headingLabel = $("#heading strong");
const bankIndicator = $("#bank");
const cross = $("#cross");
const cardinals = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
for (let degrees = -90; degrees <= 450; degrees += 5) {
  const tick = document.createElement("span");
  tick.textContent = degrees % 45 ? "" : cardinals[((degrees + 360) % 360) / 45];
  tape.append(tick);
}
const guide = $("#guide");
const warning = $("#warn");
// Match the touch control breakpoint in style.css without forcing layout.
const touchControls = matchMedia("(pointer: coarse), (max-width: 900px)");
const speedLabel = $("#speed"), throttleLabel = $("#throttle");
const altitudeLabel = $("#altitude"), climbLabel = $("#climb");
const fuelLabel = $("#fuel"), hitsLabel = $("#hits"), ammo = $("#ammo");
const timer = $("#timer");
let displayedSeconds = 0;
function missionTime() {
  // Ignore tiny floating-point errors when accumulated frames reach a boundary.
  return Math.floor(launch * 100 + 1e-7);
}
const scoreLine = $("#score"), gain = $("#gain");
let gainUntil = 0;

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

const hudControls = document.querySelectorAll(
  "#status, #heading, #radar, #positions, #cross, #eject, #guide, #warn, #approach, #gain, #pad, #touch, aside, #marks span:first-child",
);
function keepTargetsClear(lock) {
  // Measure once, then give the locked and nearest targets first choice of space.
  const occupied = Array.from(hudControls, (element) => element.getBoundingClientRect());
  const labels = targets
    .filter(({ el }) => !el.hidden)
    .map((target) => ({
      el: target.el,
      box: target.el.getBoundingClientRect(),
      priority: target === lock ? 0 : p.distanceToSquared(target.g.position),
    }))
    .sort((a, b) => a.priority - b.priority);
  for (const { el, box } of labels) {
    const covered = occupied.some(
      (control) =>
        control.width > 0 &&
        box.left < control.right &&
        box.right > control.left &&
        box.top < control.bottom &&
        box.bottom > control.top,
    );
    el.style.visibility = covered ? "hidden" : "";
    if (!covered) occupied.push(box);
  }
}
function mark(el, pos, isBase, locked, position) {
  let q = pos.clone().project(camera),
    d = p.distanceTo(pos);
  let outside = q.z > 1 || Math.abs(q.x) > 0.92 || Math.abs(q.y) > 0.85;
  const hidden = isBase ? d < 260 : outside || d > 4700;
  if (el.hidden !== hidden) el.hidden = hidden;
  if (el.hidden) return;
  let bearing = Math.atan2(pos.x - p.x, p.z - pos.z) + yaw;
  let angle = Math.atan2(Math.sin(bearing), Math.cos(bearing));
  el.style.left = (outside ? 50 + Math.sign(angle) * 39 : 50 + q.x * 50) + "%";
  el.style.top = (outside ? 48 : 50 - q.y * 50) + "%";
  el.classList.toggle("locked", !!locked);
  setText(
    el,
    (position === undefined ? "" : (position + 1) + " · ") +
    (outside
      ? angle > 0
        ? "SHIP ▶ "
        : "◀ SHIP "
      : isBase
        ? "⚓ "
        : locked
          ? d <= gunRange ? "GUN + MSL " : "MSL ONLY "
          : "◇ ") +
    Math.round(d) +
    "m",
  );
}
function fly(dt) {
  let axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  launch += dt;
  const seconds = Math.floor(missionTime() / 100);
  if (seconds !== displayedSeconds) {
    displayedSeconds = seconds;
    setText(timer, formatTime(seconds * 100, false));
  }
  const priorPitch = pitch, priorBank = bank;
  let auto = launch < 3;
  if (!fuel) assisting = false;
  if (auto || assisting) manualPitchRate = 0;
  if (auto) {
    speed = launch * 55;
    // Complete the climb before handing off to manual pitch control.
    const climb = clamp((launch - 1.6) / 1.4, 0, 1);
    pitch = 0.32 * Math.sin(Math.PI * climb) ** 2;
  } else if (assisting) {
    const next = followApproach(approach(p, yaw, speed), p.y, speed, speeds[k], dt);
    throttle = next.throttle;
    speed = next.speed;
    bank = T.MathUtils.damp(bank, next.bank, 4, dt);
    yaw += next.yawStep;
    pitch = next.pitch;
  } else {
    throttle = clamp(throttle + axis("KeyW", "KeyS") * dt * 0.29, 0, 1);
    speed = T.MathUtils.damp(
      speed,
      fuel ? Math.max(42, speeds[k] * throttle) : 0,
      0.56,
      dt,
    );
    let steer = clamp(
      axis("ArrowRight", "ArrowLeft") + axis("KeyD", "KeyA") + stickX,
      -1,
      1,
    );
    bank = T.MathUtils.damp(bank, -steer * maxBank, 4, dt);
    yaw += Math.sin(bank) * turns[k] * dt;
    const pull = clamp(axis("ArrowUp", "ArrowDown") + stickY, -1, 1);
    // Integrate an exponentially damped pitch rate, preserving attitude on release.
    const targetRate = pull * 0.67;
    const nextRate = T.MathUtils.damp(manualPitchRate, targetRate, 14, dt);
    const step = targetRate * dt + (manualPitchRate - nextRate) / 14;
    pitch = clamp(pitch + step, -pitchLimit, pitchLimit);
    manualPitchRate = Math.abs(pitch) === pitchLimit ? 0 : nextRate;

    // Gravity trades airspeed for altitude in climbs and reverses in dives.
    speed = clamp(speed - gravity * Math.sin(pitch) * dt, 0, speeds[k]);
    if (roll) {
      roll += dt * 4.5;
      if (roll >= Math.PI * 2) roll = 0;
    }
  }
  pitchRate = dt ? (pitch - priorPitch) / dt : 0;
  bankRate = dt ? (bank - priorBank) / dt : 0;
  fuel = Math.max(0, fuel - dt * fuelBurn(throttle));
  plane.rotation.set(pitch, yaw, bank - roll, "YXZ");
  forward.set(0, 0, -1).applyQuaternion(plane.quaternion);
  let sink = auto ? 0 : Math.max(0, 61 - speed) * 1.25;
  p.addScaledVector(forward, dt * speed);
  if (!auto) p.y -= sink * dt;
  plane.position.copy(p);
  let deck = Math.abs(p.x) < 38 && Math.abs(p.z) < 195,
    ground = height(p.x, p.z);
  for (const nozzle of plane.userData.nozzles) {
    nozzle.visible = fuel > 0;
    nozzle.material.uniforms.power.value = throttle;
    nozzle.material.uniforms.time.value = t + nozzle.position.x;
  }
  let dy = speed * forward.y - sink;
  if (deck && p.x > 19 && p.z > 7 && p.z < 57 && p.y < 37)
    return finish("Tower impact. Stay over the yellow centerline.");
  if (!auto && deck && p.y <= 14) {
    const error = landingError(p, yaw, bank, roll, speed, dy);
    return finish(error || "Safe touchdown.", !error);
  }
  if (p.y <= ground + 2)
    return finish(ground ? "Terrain impact" : landingPanel.hidden ? "Water impact" : "Water impact. Stay above the deck until you cross its edge.");
  let range = Math.max(Math.abs(p.x), Math.abs(p.z), p.y);
  if (range > 9200) return finish("Left the training range.", false, "outOfRange");
  plane.visible = !cockpit;
  pit.visible = cockpit;
  camera.quaternion.copy(plane.quaternion);
  camera.position.copy(p);
  if (cockpit)
    camera.position.addScaledVector(forward, 4).addScaledVector(up, 1);
  else {
    camera.rotation.set(pitch, yaw, bank * 0.19, "YXZ");
    camera.position.add(
      new V(0, 6, Math.max(25, 16 / aspect)).applyQuaternion(camera.quaternion),
    );
  }
  if (cockpit) {
    displays[0]("AIRSPEED", Math.round(speed), speed / speeds[k]);
    displays[1]("ALTITUDE", Math.round(p.y), p.y / 2000);
    displays[2]("FUEL", Math.ceil(fuel) + "%", fuel / 100);
  }
  camera.updateMatrixWorld();
  let lock = weapons(dt);
  const reserve = returnReserve(p.distanceTo(home), speeds[k]);
  const low = fuel <= reserve;
  base.classList.toggle("return", low);
  const path = approach(p, yaw, speed);
  const inbound = launch > 7 && (assisting || path.visible);
  landingPanel.hidden = !inbound;
  assistButton.hidden = !inbound || (!assisting && (!path.available || roll || !fuel));
  if (inbound) {
    landingPanel.classList.toggle("active", assisting);
    setText(approachLabel, (assisting ? "ASSIST ON" : "CARRIER") + " · " + Math.round(path.distance) + " m");
    setText(approachInstruction, assisting ? "Landing automatically" : approachCue(path, p.y, speed, dy, bank, roll));
    setText(assistButton, (assisting ? "Cancel" : "Land assist") + (touchControls.matches ? "" : " [L]"));
  }
  if (inbound && (assisting || path.distance < 900)) base.hidden = true;
  else mark(base, home, true);
  for (let a of targets)
    if (a.g.visible) mark(a.el, a.g.position, false, a === lock, a.position);
  let ahead = p.clone().addScaledVector(forward, speed * 2);
  let danger = ahead.y < height(ahead.x, ahead.z) + 20 || p.y - ground < 25;
  let msg = auto
    ? "CATAPULT LAUNCH"
    : range > 7600
      ? "TURN BACK · RANGE LIMIT"
      : !fuel
        ? "FUEL EMPTY · GLIDE OR EJECT"
        : speed < 61
          ? "STALL · THROTTLE UP"
          : danger && !inbound
            ? "TERRAIN · PULL UP"
            : low
              ? "LOW FUEL · RETURN TO BASE"
              : "";
  warning.classList.toggle("launch", auto);
  if (msg !== warning.textContent) {
    warning.textContent = msg;
    if (msg && !auto) beep(800);
  }
  hud.classList.toggle("cockpit", cockpit);
  const heading = ((-T.MathUtils.radToDeg(yaw) % 360) + 360) % 360;
  setText(headingLabel, String(Math.round(heading) % 360).padStart(3, "0") + "°");
  tape.style.transform = `translateX(-${((heading + 90) / 5 + 0.5) * tickWidth}px)`;
  bankIndicator.style.transform = `rotate(${bank - roll}rad)`;
  cross.classList.toggle("locked", !!lock?.g.visible);
  radar(p, yaw, targets, lock, home, low, t, canyon ? positions : null);

  setText(speedLabel, `SPD ${Math.round(speed)} m/s`);
  setText(throttleLabel, `THR ${Math.round(throttle * 100)}%`);
  setText(altitudeLabel, `ALT ${Math.round(p.y)} m`);
  setText(climbLabel, `VS ${Math.round(dy)} m/s`);
  fuelLabel.classList.toggle("low", low);
  fuelLabel.style.setProperty("--fuel", Math.ceil(fuel) + "%");
  const {hits,points,cleared,objective} = combat(flight);
  setText(scoreLine, points + " PTS · " + (objective ? "BRONZE" : canyon ? "0/1 BRONZE" : hits + "/3 BRONZE"));
  setText(fuelLabel, `FUEL ${Math.ceil(fuel)}%`);
  setText(hitsLabel, canyon ? `CLR ${cleared}/6` : `HIT ${hits}/18`);
  setText(ammo, `GUN ${flight.rounds} · MSL ${flight.missiles}`);
  if (t >= gainUntil && gain.textContent) gain.textContent = "";
  setText(
    guide,
    inbound
      ? assisting
        ? "Steer or change throttle to take over"
        : "AIM 85 m/s · DECK 14 m · DESCEND 6 m/s"
      : launch > 7 && p.distanceTo(home) < 1200 && p.y < 350 && forward.dot(home.clone().sub(p).normalize()) > 0.6
      ? "Approach along the deck from either end"
      : launch < 12
      ? !touchControls.matches
        ? "ARROWS Fly · W/S Throttle · R Roll · SPACE Gun · M Missile · C View"
        : "Stick to fly · Center targets for lock"
      : "SHIP " +
          Math.round(p.distanceTo(home)) +
          " m · " +
          (cockpit ? "COCKPIT" : "CHASE"),
  );
  keepTargetsClear(lock);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (volume) {
    volume.gain.setTargetAtTime(
      playing && !paused && !recovery && !muted ? 0.08 : 0,
      audio.currentTime,
      0.04,
    );
    engine.frequency.value = 55 + (speed || 0) * 0.39;
  }
  if (paused) return;
  t += dt;
  if (recovery) {
    recovery.update(
      dt, camera,
      Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft")) + stickX,
      Number(keys.has("ArrowUp")) - Number(keys.has("ArrowDown")) + stickY,
    );
  } else if (playing) fly(dt);
  else {
    pit.visible = false;
    camera.position.set(0, 540, 1700);
    camera.rotation.set(-0.14, -0.095, -0.055);
    show.position
      .set(-1, 0.65, -0.82)
      .normalize()
      .multiplyScalar(
        aspect <= 1 ? 36 / aspect : Math.max(35, 50 / aspect),
      );
    show.lookAt(0, 0, 0);
    plane.rotation.set(
      0.11,
      -0.04 + 0.065 * Math.sin(t * 0.38),
      -0.06 + 0.05 * Math.sin(t * 0.57),
    );
  }
  render();
}
function render() {
  env.update(camera, t);
  renderer.clear();
  renderer.render(scene, camera);
  recovery?.render(renderer, env.update, t);
  if (!playing) {
    renderer.clearDepth();
    renderer.render(preview, show);
  }
}
requestAnimationFrame(frame);
