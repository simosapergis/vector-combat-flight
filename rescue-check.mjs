import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = process.env.GAME_URL
  ? null
  : await createServer({ server: { host: "127.0.0.1", hmr: false } });
await server?.listen();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 690 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.setDefaultTimeout(12000);
  await page.route("**/main.js*", async (route) => {
    const res = await route.fetch();
    await route.fulfill({
      response: res,
      body:
        (await res.text()) +
        `
window.setupFlight=(mode)=>{
 pitchRate=bankRate=0;launch=10; speed=170; throttle=.56; bank=pitch=yaw=roll=0
 p.set(0,100,-320)
 if(mode==='low'){bank=Math.PI;p.y=17;pitch=-.4;flight.gunKills=3}
 if(mode==='dive')pitch=-.27
 if(mode==='deck'){launch=0;speed=0;p.set(0,14,100)}
 if(mode==='edge')p.z=-9140
 if(mode==='land'){p.x=2000;p.y=height(p.x,p.z)+200;speed=85}
}
window.skipFlight=(seconds)=>{
 t+=seconds
 recovery.update(seconds,camera,0,0)
 render()
}
window.hasModel=name=>!!scene.getObjectByName(name)
window.hasRaft=()=>!!scene.getObjectByName("Survival raft")
window.stats=()=>[renderer.info.memory.geometries,renderer.info.memory.textures]
`,
    });
  });
  // Hold back the dynamic module to simulate a cold start on a slow link.
  let releaseModule;
  const gate = new Promise((resolve) => {
    releaseModule = resolve;
  });
  let downloads = 0;
  await page.route("**/rescue-model.js*", async (route) => {
    downloads++;
    await gate;
    await route.continue();
  });
  const requested = page.waitForRequest("**/rescue-model.js*");
  await page.goto(process.env.GAME_URL || server.resolvedUrls.local[0]);
  const shot = async (n) =>
    page.screenshot({ path: "/tmp/seat-" + n + ".jpg", quality: 90 });
  const skip = (seconds) =>
    page.evaluate((dt) => window.skipFlight(dt), seconds);
  const setup = (mode) => page.evaluate((m) => window.setupFlight(m), mode);
  const measure = async (label) => {
    if (!process.env.RESCUE_PROFILE) return;
    const sample = await page.evaluate(async () => {
      const frames = [];
      let before = performance.now();
      for (let i = 0; i < 20; i++) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        frames.push(now - before);
        before = now;
      }
      return {
        averageMs: Math.round(frames.reduce((a, b) => a + b) / frames.length),
        over25: frames.filter((v) => v > 25).length,
        resources: window.stats(),
      };
    });
    console.log(label, sample);
  };
  await page.click("#go");
  await page.waitForSelector("#eject");
  assert.equal(downloads, 0);
  const immediate = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    return (
      document.querySelector("#hud").classList.contains("rescuing") &&
      window.hasModel("Seat launch")
    );
  });
  assert.ok(immediate);
  await requested;
  await page.waitForFunction(
    () =>
      document.querySelector("#telemetry strong").textContent ===
      "Under canopy",
  );
  assert.equal(
    await page.evaluate(() => window.hasModel("Detailed rescue")),
    false,
  );
  releaseModule();
  await page.waitForFunction(() => window.hasModel("Detailed rescue"));
  assert.equal(
    await page.evaluate(() => window.hasModel("Seat launch")),
    false,
  );
  await page.click("#help");
  await page.click("dialog button:last-of-type");
  await page.click("#go");
  assert.equal(
    await page.evaluate(() => window.hasModel("Detailed rescue")),
    false,
  );
  await measure("Flight");
  await shot("start");
  await page.keyboard.press("c");
  await setup("normal");
  await page.keyboard.press("e");
  await page.keyboard.press("e");
  await shot("launch");
  await measure("Launch");
  await page.waitForFunction(
    () =>
      document.querySelector("#telemetry strong").textContent ===
      "Under canopy",
  );
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(550);
  await shot("open");
  assert.equal(await page.evaluate(() => window.hasRaft()), false);
  await page.keyboard.up("ArrowLeft");
  await measure("Canopy");
  await page.keyboard.press("c");
  await page.waitForTimeout(1100);
  await shot("close");
  await page.tap("#cam");
  await skip(21);
  await page.locator("#outcome").waitFor();
  assert.equal(await page.textContent("#outcome strong"), "Safe splashdown");
  assert.ok(await page.isVisible("#feed"));
  await skip(2.6);
  await shot("raft");
  assert.match(await page.textContent("#breakdown"), /^25 PTS/);
  assert.equal(await page.evaluate(() => window.hasRaft()), true);
  await measure("Raft");
  await skip(14);
  assert.ok(!(await page.isVisible("#feed")));
  assert.ok(await page.isVisible("#outcome"));
  await page.click("#again");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  await setup("dive");
  await page.tap("#eject");
  await skip(2.15);
  await page.waitForFunction(() =>
    document.querySelector("#feed").textContent.includes("impact"),
  );
  assert.ok(!(await page.isVisible("#outcome")));
  await shot("impact");
  await measure("Impact");
  await page.tap("#cam");
  await page.waitForTimeout(1100);
  await shot("mobile-close");
  await page.tap("#help");
  await page.tap("dialog button:last-of-type");
  await page.locator("nav button").nth(1).tap();
  await page.tap("#go");
  await setup("low");
  await page.tap("#eject");
  await skip(0.6);
  assert.equal(await page.textContent("#outcome strong"), "Ejection failed");
  await shot("failed");
  assert.match(await page.textContent("#breakdown"), /^0 PTS/);
  await page.tap("#breakdown");
  assert.equal(await page.textContent(".points"), "0 PTS");
  assert.equal(await page.locator(".earned").count(), 0);
  await page.tap("dialog button:last-of-type");
  await page.locator("nav button").nth(2).tap();
  await page.tap("#go");
  await setup("edge");
  await page.tap("#eject");
  await skip(1);
  assert.match(await page.textContent("#feed"), /out of range/);
  await skip(4);
  assert.ok(!(await page.isVisible("#feed")));
  assert.ok(!(await page.isVisible("#outcome")));
  await skip(32);
  await page.tap("#again");
  await page.setViewportSize({ width: 1000, height: 640 });
  for (const mode of ["deck", "land", "deck"]) {
    await setup(mode);
    await page.keyboard.press("e");
    await page.waitForFunction(() => window.hasModel("Detailed rescue"));
    await skip(65);
    await shot(mode);
    const points = mode === "deck" ? 50 : 25;
    assert.ok((await page.textContent("#breakdown")).startsWith(points + " PTS"));
    await page.click("#breakdown");
    assert.equal(await page.textContent(".points"), points + " PTS");
    assert.equal(await page.evaluate(() => window.hasRaft()), false);
    assert.equal(
      await page.textContent("#outcome strong"),
      mode === "deck" ? "Deck landing" : "Safe landing",
    );
    console.log(
      mode,
      await page.textContent("#outcome strong"),
      await page.evaluate(() => window.stats()),
    );
    await page.click("dialog button:first-of-type");
  }
  assert.equal(downloads, 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
