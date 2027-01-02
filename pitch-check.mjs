import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.route("**/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()) + `
        window.readFlight = () => ({launch, pitch, speed, altitude:p.y});
      `,
    });
  });
  await page.goto(process.env.GAME_URL || "http://127.0.0.1:5174/");
  await page.click("#go");
  const read = () => page.evaluate(() => window.readFlight());
  const until = (time) => page.waitForFunction(
    (t) => window.readFlight().launch >= t, time,
  );
  await until(4);
  assert.ok(Math.abs((await read()).pitch) < 0.005);
  for (const [key, sign] of [["ArrowUp", 1], ["ArrowDown", -1]]) {
    await page.keyboard.down(key);
    await page.waitForFunction((s) => window.readFlight().pitch * s > 0.18, sign);
    await page.keyboard.up(key);
    const release = await read();
    await until(release.launch + 0.5);
    const settled = await read();
    await until(release.launch + 1.5);
    const held = await read();
    assert.ok((settled.pitch - release.pitch) * sign > 0);
    assert.ok(Math.abs(settled.pitch - release.pitch) < 0.055);
    assert.ok(held.pitch * sign >= 0.18);
    assert.ok(Math.abs(held.pitch - settled.pitch) < 0.002);
    assert.ok((held.altitude - settled.altitude) * sign > 0);
  }
} finally {
  await browser.close();
}
