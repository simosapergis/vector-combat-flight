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
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.route("**/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        `
 window.splashdownTest = () => {
   Object.assign(flight, {gunKills:2,missileKills:6,rounds:595,missiles:16});
   modal("Safe splashdown",debrief(flight,89,"survived").html,true);
 };
 window.landTest = (hits, landed = true) => {
   Object.assign(flight, {gunKills:hits,rounds:600-hits*4});
   fuel=30;
   finish(landed ? "Safe touchdown." : "Water impact", landed);
 };`,
    });
  });
  await p.goto(process.env.GAME_URL || server.resolvedUrls.local[0]);
  await p.tap("#go");
  const land = (hits) => p.evaluate((n) => window.landTest(n), hits);
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("GUN"),
  );
  assert.deepEqual(
    await p.evaluate(() => {
      window.landTest(12);
      window.highlights = [];
      const dialog = document.querySelector("dialog");
      const observer = new MutationObserver(() => {
        const active = dialog.querySelectorAll(".stat.counting");
        if (active.length)
          window.highlights.push(
            Array.from(active, (row) => row.firstElementChild.textContent),
          );
        if (!dialog.querySelector(".count[data-rolling]"))
          observer.disconnect();
      });
      observer.observe(dialog, {
        attributes: true,
        subtree: true,
        attributeFilter: ["class", "data-rolling"],
      });
      return Array.from(
        document.querySelectorAll(".count, .earned"),
        (el) => el.dataset.rolling ?? el.textContent,
      );
    }),
    ["0", "+0", "+0", "+0", "+0", "+0", "+0", "+0"],
  );
  await p.waitForSelector(".stat.counting");
  assert.ok(await p.locator(".badge").isHidden(), "Badge shown during tally");
  await p.waitForSelector(".count:not([data-rolling])");
  assert.ok(await p.locator(".badge").isVisible());
  await p.evaluate(() =>
    Promise.all(
      document
        .querySelector("dialog")
        .getAnimations({ subtree: true })
        .map((a) => a.finished),
    ),
  );
  const seen = await p.evaluate(() => window.highlights);
  assert.ok(seen.every((names) => names.length === 1));
  assert.deepEqual(
    [...new Set(seen.flat())],
    [
      "Gun kills",
      "Missile kills",
      "Targets destroyed",
      "Manual landing",
      "Rounds used",
      "Missiles used",
      "Fuel used",
    ],
  );
  assert.equal(await p.textContent(".points"), "860 PTS");
  assert.deepEqual(await p.locator(".earned").allTextContents(), [
    "+600",
    "+0",
    "+25",
    "+150",
    "+22",
    "+48",
    "+15",
  ]);
  assert.equal(await p.locator("[data-rolling]").count(), 0);
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [1100, 690],
    [844, 390],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height });
    await p.screenshot({ path: "/tmp/new-award-" + width + ".png" });
    assert.ok(
      await p
        .locator("dialog")
        .evaluate(
          (el) =>
            el.clientWidth >= el.scrollWidth &&
            el.clientHeight >= el.scrollHeight,
        ),
      "Overflow at " + width,
    );
  }
  await p.tap("dialog button");
  await p.evaluate(() => window.landTest(3, false));
  await p.waitForSelector(".stat.counting .deduction");
  assert.ok(await p.locator(".badge").isHidden());
  await p.waitForSelector(".count:not([data-rolling])");
  assert.equal(await p.textContent(".deduction"), "-50");
  assert.equal(await p.textContent(".points"), "125 PTS");
  assert.equal(await p.textContent(".rank"), "Bronze");
  assert.ok(await p.locator(".badge").isVisible());
  await p.screenshot({ path: "/tmp/vector-loss.png" });
  await p.tap("dialog button");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await land(18);
  assert.ok(await p.locator(".badge").isVisible());
  assert.ok(
    await p
      .locator(".count")
      .evaluate((el) => !el.hasAttribute("data-rolling")),
  );
  assert.equal(
    await p
      .locator("dialog")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  assert.equal(await p.locator("[data-rolling]").count(), 0);
  assert.match(await p.textContent(".hint"), /All 18/);
  assert.equal(await p.textContent(".points"), "1159 PTS");
  await p.screenshot({ path: "/tmp/new-award-ace.png" });
  await p.tap("dialog button");
  await p.evaluate(() => window.splashdownTest());
  assert.equal(await p.textContent(".points"), "250 PTS");
  console.log(await p.locator(".stats").last().innerText());
  assert.match(
    await p.locator(".stats").last().textContent(),
    /99 pts missed/i,
  );
  assert.match(await p.textContent(".locked-bonus"), /Land the jet safely/);
  assert.equal(await p.locator(".locked-bonus .earned").count(), 0);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [1468, 953],
  ]) {
    await p.setViewportSize({ width, height });
    await p.screenshot({ path: "/tmp/bonus-" + width + ".png" });
    assert.ok(
      await p
        .locator("dialog")
        .evaluate(
          (el) =>
            el.clientHeight >= el.scrollHeight &&
            el.clientWidth >= el.scrollWidth,
        ),
      "Splashdown overflow at " + width,
    );
  }
  await p.tap("dialog button");
  await land(2);
  assert.match(await p.textContent(".locked-bonus"), /Destroy 3 targets/);
  await p.tap("dialog button");
  await p.evaluate(() => window.landTest(1, false));
  assert.match(
    await p.textContent(".locked-bonus"),
    /Destroy 3 targets and land the jet safely/,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
