import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const args = process.argv.slice(2);
const verifyOptimized = args.includes("--verify-optimized");
const [output] = args.filter((arg) => arg !== "--verify-optimized");
if (output) await mkdir(output, { recursive: true });

// Inject into the development module only. Sample renders separately from
// fixed-step simulation so these counts never depend on browser refresh rate.
function installProbe() {
  const carrier = scene.children.find(
    (o) => o.children[0]?.geometry?.parameters.width === 66,
  );
  const panels = pit.children.filter((o) => o.material.map?.isCanvasTexture);
  const versions = () => panels.map((o) => o.material.map.version);
  const observer = new MutationObserver(() => {});
  for (const selector of ["#status", "#guide"])
    observer.observe($(selector), {
      childList: true,
      characterData: true,
      subtree: true,
    });
  window.sample = (step) => {
    if (!step) {
      last = 0;
      frame(0);
      return;
    }
    if (step === 1) {
      window.resetSeed();
      start();
      cockpit = true;
    }
    const before = versions();
    let clockUpdates = 0,
      status = 0,
      guide = 0;
    for (let i = window.previousStep || 0; i < step; i++) {
      t += 1 / 60;
      fly(1 / 60);
      const changes = observer.takeRecords();
      // The clock ticks every second even when all other instruments are steady.
      if (changes.some((m) => timer.contains(m.target))) clockUpdates++;
      if (changes.some((m) => $("#status").contains(m.target) && !timer.contains(m.target)))
        status++;
      if (changes.some((m) => $("#guide").contains(m.target))) guide++;
    }
    window.previousStep = step;
    carrier.visible = false;
    render();
    const other = renderer.info.render.calls;
    carrier.visible = true;
    render();
    const { calls, triangles } = renderer.info.render;
    return {
      step,
      calls,
      carrier: calls - other,
      triangles,
      status,
      clockUpdates,
      guide,
      redraws: versions().map((v, i) => v - before[i]),
    };
  };
  window.checkBars = () => {
    const draw = (percent) => displays[0]("AIRSPEED", 31, percent);
    draw(0.1);
    const before = versions()[0];
    draw(0.1);
    const unchanged = versions()[0];
    draw(0.1001);
    return [unchanged - before, versions()[0] - unchanged];
  };
  window.approach = () => {
    cockpit = false;
    p.set(0, 60, 700);
    pitch = -0.07;
    speed = 80;
    fly(1 / 60);
    render();
  };
}

const server = await createServer({
  server: { host: "127.0.0.1", hmr: false },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  for (const [width, height] of [
    [1100, 690],
    [390, 844],
    [844, 390],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 900,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      let seed = 42;
      window.resetSeed = () => {
        seed = 42;
      };
      Math.random = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    });
    await page.route("**/main.js*", async (route) => {
      const response = await route.fetch();
      const source = (await response.text()).replaceAll(
        "requestAnimationFrame(frame);",
        "",
      );
      await route.fulfill({
        response,
        body: source + "\n(" + installProbe.toString() + ")();",
      });
    });
    await page.goto(server.resolvedUrls.local[0]);
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((font) => font.status === "loaded")
        .length;
    });
    assert.equal(loaded, 4, "Expected all four Latin faces to load");
    const shot = async (name) => {
      if (output)
        await page.screenshot({
          path: output + "/" + width + "-" + name + ".png",
          animations: "disabled",
        });
    };
    const results = [];
    for (const step of [0, 1, 60, 180, 600, 1200]) {
      const row = await page.evaluate((n) => window.sample(n), step);
      if (row) results.push(row);
      await shot(step);
    }
    console.log(width);
    console.table(results.map((r) => ({ ...r, redraws: r.redraws.join("/") })));
    assert.deepEqual(results[0].redraws, [1, 1, 1]);
    assert(results[0].carrier > 0);
    assert.equal(results.at(-1).carrier, 0);
    if (verifyOptimized) {
      assert(results[0].carrier <= 11);
      assert.equal(results[1].guide, 0);
      assert(results.at(-1).status < 10);
      assert.equal(results.at(-1).clockUpdates, 10);
      assert.deepEqual(results.at(-1).redraws, [1, 0, 3]);
      assert.deepEqual(await page.evaluate(() => window.checkBars()), [0, 1]);
    }
    await page.evaluate(() => window.approach());
    await shot("approach");
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
