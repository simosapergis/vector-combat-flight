import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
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
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  page.setDefaultTimeout(9000);
  await page.route("**/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        `
    window.approach = (x,y,z,v,heading=0)=>{
      p.set(x,y,z);
      yaw=heading;
      pitch=bank=roll=0;
      speed=v;
      throttle=v/speeds[k];
      launch=45;
    };
    window.touchDown = () => {
      pitch = -.06;
      window.advanceFlight(.5);
    };
    window.advanceFlight = seconds => {
      for(let i=0;i<seconds*30 && !paused;i++) fly(1/30);
    };
    `,
    });
  });
  await page.goto(process.env.GAME_URL || server.resolvedUrls.local[0]);
  for (const [i, width, height] of [
    [0, 844, 390],
    [1, 390, 844],
    [2, 1100, 690],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator("nav button").nth(i).tap();
    await page.tap("#go");
    await page.evaluate(() => window.approach(21, 26, 480, 88));
    await page.waitForSelector("#assist:visible");
    assert.match(await page.textContent("#approach b"), /left/);
    await page.screenshot({ path: "/tmp/landing-guide-" + width + ".jpg" });
    await page.evaluate(() => window.approach(120, 165, 1550, 174));
    await page.tap("#assist");
    await page.waitForSelector("#approach.active");
    await page.keyboard.press("ArrowRight");
    await page.waitForSelector("#approach:not(.active)");
    if (i === 0) {
      // Cancelling assistance just before a manual touchdown keeps the assisted rate.
      await page.evaluate(() => {
        window.approach(0, 14.4, 140, 80);
        window.touchDown();
      });
      assert.equal(await page.textContent(".points"), "50 PTS");
      await page.tap("dialog button");
      await page.evaluate(() => {
        window.approach(0, 14.4, 140, 80);
        window.touchDown();
      });
      assert.equal(await page.textContent(".points"), "150 PTS");
      await page.tap("dialog button");
      await page.evaluate(() => window.approach(21, 26, 480, 88));
    } else
      await page.evaluate(
        (end) =>
          window.approach(140, 167, 1600 * end, 174, end === 1 ? 0 : Math.PI),
        i === 1 ? -1 : 1,
      );
    if (i === 2) await page.keyboard.press("l");
    else await page.tap("#assist");
    await page.waitForSelector("#approach.active");
    await page.evaluate(() => window.advanceFlight(2));
    await page.screenshot({ path: "/tmp/landing-active-" + width + ".jpg" });
    await page.evaluate(() => window.advanceFlight(18));
    assert.equal(await page.textContent("dialog h2"), "Landing complete");
    assert.equal(await page.textContent(".points"), "50 PTS");
    console.log("Landing passed", width);
    await page.tap("dialog button:last-of-type");
  }
} finally {
  await browser.close();
  await server?.close();
}
