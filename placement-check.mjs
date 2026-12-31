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
  await page.route("**/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        `
    window.lineUpOnShore = () => {
      const approaches = targets.flatMap(({g},index)=>[-1200,1200].map(offset=>{
        const target = g.position;
        const from = new V(Math.sign(target.x)*650,240,target.z+offset);
        const point = new V();
        let clearance=Infinity;
        for(let i=1;i<96;i++){
          point.lerpVectors(from,target,i/100);
          clearance=Math.min(clearance,point.y-height(point.x,point.z));
        }
        return {from,index,clearance,distance:from.distanceTo(target)};
      })).filter(a=>a.distance<1790).sort((a,b)=>a.clearance-b.clearance);
      const {from,index,clearance,distance}=approaches[0];
      const target=targets[index].g.position;
      p.copy(from);
      const dir=target.clone().sub(p).normalize();
      yaw=Math.atan2(-dir.x,-dir.z);
      pitch=Math.asin(dir.y);
      launch=10;
      speed=90;
      throttle=speed/speeds[k];
      return {index,clearance,distance,target:target.toArray(),blocked:approaches.filter(a=>a.clearance<0).length};
    };
    `,
    });
  });
  await page.goto(process.env.GAME_URL || server.resolvedUrls.local[0]);
  await page.tap("#go");
  const info = await page.evaluate(() => window.lineUpOnShore());
  console.log(info);
  const marker = page.locator("#marks span").nth(info.index + 1);
  await page.waitForFunction(
    (i) =>
      document
        .querySelectorAll("#marks span")
        [i + 1].textContent.includes("GUN"),
    info.index,
  );
  await page.keyboard.down("Space");
  await page.waitForFunction(
    () => !document.querySelector("#status").textContent.includes("GUN 600"),
  );
  await page.keyboard.up("Space");
  await page.screenshot({ path: "/tmp/shore-view.jpg" });
  await page.waitForFunction(() =>
    document.querySelector("#score").textContent.startsWith("50 PTS"),
  );
  assert.ok(await marker.isHidden());
  assert.equal(info.blocked, 0);
  assert.match(await page.textContent("#score"), /50 PTS/);
} finally {
  await browser.close();
  await server?.close();
}
