import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 690 },
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        `
      window.canyonTest = {
        approach() {
          launch = 20;
          p.set(-2100, 330, 5550);
          speed = 180;
          yaw = pitch = bank = 0;
        },
        clearThree() {
          // Line up each pass, then let weapon assist and missile physics resolve it.
          for (const target of targets.slice(0, 9)) {
            p.copy(target.g.position);
            p.y += 230;
            p.z += 300;
            forward.subVectors(target.g.position, p).normalize();
            missileTimer = 0;
            weaponTaps.add("KeyM");
            if (weapons(0) !== target) throw Error("No lock on clear approach");
            for (let frame = 0; frame < 360 && shots.length; frame++) weapons(1/60);
            if (target.g.visible) throw Error("Missed canyon target");
          }
          finish("Safe touchdown.", true);
        }
      };
    `,
    });
  });
  await page.goto(process.env.GAME_URL || "http://127.0.0.1:5173/");
  await page.click("#canyon");
  for (const [width, height] of [
    [390, 844],
    [740, 360],
    [1100, 690],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    await page.screenshot({ path: "/tmp/canyon-menu-" + width + ".jpg" });
  }
  await page.click("#go");
  await page.waitForSelector("#positions div");
  assert.equal(await page.locator("#positions div").count(), 6);
  for (const [width, height] of [
    [390, 844],
    [740, 360],
    [1100, 690],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.canyonTest.approach());
    await page.waitForTimeout(350);
    await page.screenshot({ path: "/tmp/canyon-flight-" + width + ".jpg" });
  }
  await page.evaluate(() => window.canyonTest.clearThree());
  assert.equal(await page.locator("#positions .cleared").count(), 3);
  assert.equal(await page.textContent(".rank"), "Gold");
  const track = page.locator(".track");
  assert.equal(
    await track.evaluate((el) => getComputedStyle(el).getPropertyValue("--segments")),
    "6",
  );
  assert.equal(await track.locator("div").evaluate((fill) => fill.style.width), "50%");
  await page.click("dialog button:last-child");
  assert.match(await page.textContent("#bestMedal"), /Gold/);
  await page.click("#island");
  assert.match(await page.textContent("#bestMedal"), /No medal/);
  await page.reload();
  await page.click("#records");
  await page.click('[data-book="1"]');
  assert.match(
    await page.textContent(".logbook"),
    /Most positions cleared3 \/ 6/,
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.click("#go");
  assert.equal(await page.isVisible("#positions"), false);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
