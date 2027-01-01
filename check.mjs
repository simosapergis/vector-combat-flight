import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({
    viewport: { width: 1100, height: 690 },
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto(process.env.GAME_URL || "http://127.0.0.1:5174/");
  const shot = async (n) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: "/tmp/" + n + ".jpg" });
  };
  await shot("newjet");
  for (const [i, name] of ["F-35", "Rafale", "Mirage 2000"].entries()) {
    await p.locator("nav button").nth(i).tap();
    assert.equal(await p.textContent("h1"), name.toUpperCase());
    await p.tap("#go");
    await p.waitForFunction(() =>
      document.querySelector("#status").textContent.includes("ALT 14"),
    );
    await p.waitForFunction(
      () => document.querySelector("#warn").textContent === "",
    );
    await p.tap("#cam");
    await p.keyboard.down("Space");
    await p.keyboard.down("m");
    await p.waitForTimeout(300);
    await p.keyboard.up("Space");
    await p.keyboard.up("m");
    assert.match(await p.textContent("#status"), /GUN 5\d\d · MSL 2[0-3]/);
    await p.keyboard.press("r");
    await p.waitForTimeout(1550);
    await p.keyboard.down("ArrowDown");
    await p.waitForSelector("dialog[open]");
    await p.keyboard.up("ArrowDown");
    assert.match(await p.textContent("dialog"), /Water impact/);
    await p.tap("dialog button:first-of-type");
    await p.waitForFunction(() =>
      document.querySelector("#status").textContent.includes("GUN 600 · MSL 24"),
    );
    if (i === 0) {
      await p.getByRole("button", { name: "Launch missile" }).tap();
      await p.getByRole("button", { name: "Fire gun" }).tap();
      await p.waitForFunction(() => {
        const ammo = document.querySelector("#ammo").textContent;
        return /GUN 59[0-9] · MSL 23/.test(ammo);
      });
    }
    await p.tap("#help");
    await p.tap("dialog button:last-of-type");
    console.log(name, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
