import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";

const server = process.env.GAME_URL
  ? null
  : await createServer({
      server: { host: "127.0.0.1", hmr: false },
    });
await server?.listen();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  await page.route("**/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        `
        // Keep a single unobstructed target at the chosen distance until firing.
        const liveWeapons = weapons;
        let range, offset;
        window.lineUp = (distance, lateral) => {
          range = distance;
          offset = lateral;
          for (const a of targets) a.g.visible = false;
          targets[0].g.visible = true;
          launch = 10;
          speed = 170;
          p.set(0, 180, 400);
          pitch = bank = yaw = 0;
          gunTimer = 0;
        };
        weapons = dt => {
          if (range) {
            targets[0].g.position.copy(p);
            targets[0].g.position.x += offset;
            targets[0].g.position.z -= Math.sqrt(range ** 2 - offset ** 2);
          }
          const target = liveWeapons(dt);
          if (shots.length) { range = 0; keys.delete("Space"); }
          return target;
        };
        window.roundComplete = () => !range && shots.length === 0;
      `,
    });
  });
  await page.goto(process.env.GAME_URL || server.resolvedUrls.local[0]);
  await page.tap("#go");
  const results = [];
  for (const [distance, lateral] of [
    [1300, 80],
    [1750, 80],
    [1800, 0],
    [1801, 0],
  ]) {
    await page.evaluate((args) => window.lineUp(...args), [distance, lateral]);
    const marker = page.locator("#marks span").nth(1);
    await page.waitForFunction(
      (d) =>
        document
          .querySelectorAll("#marks span")[1]
          .textContent.includes(d + "m"),
      distance,
    );
    const label = await marker.textContent();
    await page.keyboard.down("Space");
    await page.waitForFunction(() => window.roundComplete());
    await page.keyboard.up("Space");
    results.push([distance, label, await marker.isHidden()]);
  }
  console.table(results);
  assert.deepEqual(results, [
    [1300, "GUN + MSL 1300m", true],
    [1750, "GUN + MSL 1750m", true],
    [1800, "GUN + MSL 1800m", true],
    [1801, "MSL ONLY 1801m", false],
  ]);
  assert.match(await page.textContent("#score"), /^175 PTS/);
} finally {
  await browser.close();
  await server?.close();
}
