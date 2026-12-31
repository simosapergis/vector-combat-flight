import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  p.on("pageerror", console.log);
  await p.route("**/main.js*", async (route) => {
    const res = await route.fetch();
    await route.fulfill({
      response: res,
      body:
        (await res.text()) +
        `
 window.goldFlight=()=>{
   Object.assign(flight,{gunKills:5,missileKills:7,rounds:350,missiles:14})
   fuel=30
   finish("Safe touchdown.",true)
 }
 window.missileActive=()=>shots.some(o=>o.big)
 window.stressWeapons=()=>{
   const original=shoot
   const counts={gun:0,missile:0}
   shoot=(big,lock)=>{counts[big?'missile':'gun']++;original(big,lock)}
   keys.add('Space');keys.add('KeyM')
   try{
    for(let i=0;i<3300;i++){
      weapons(1/60)
      if(shots.some(o=>o.big&&o.age<.14&&o.rack.visible)) throw Error('Mount reloaded during release')
    }
    return {...counts,active:shots.length}
   } finally {shoot=original;clear();resetWeapons()}
 }
 window.testApproach=(fast)=>{launch=60;fuel=12;speed=fast?149:78;throttle=speed/speeds[k];p.set(0,34,1000);pitch=0}
 window.touchdown=()=>{p.set(0,14.4,140);pitch=-.05}
 window.testTarget=()=>{speed=170;throttle=.55;launch=8;p.set(0,180,-800);yaw=pitch=0;targets[0].g.position.set(0,180,-1400)}
 `,
    });
  });
  await p.goto(process.env.GAME_URL);
  const shot = async (n) => {
    await p.waitForTimeout(500);
    await p.screenshot({ path: "/tmp/" + n + ".jpg" });
  };
  await shot("fixedmobile");
  await p.tap("#go");
  const checkViewport = async () => {
    await p.waitForFunction(() => {
      const { width, height, offsetLeft, offsetTop } = visualViewport;
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
      const cross = rect("#cross");
      const fillsScreen = (box) =>
        Math.abs(box.left - offsetLeft) < 1 &&
        Math.abs(box.top - offsetTop) < 1 &&
        Math.abs(box.width - width) < 1 &&
        Math.abs(box.height - height) < 1;
      return (
        fillsScreen(rect("canvas")) &&
        fillsScreen(rect("#hud")) &&
        Math.abs(cross.left + cross.width / 2 - offsetLeft - width / 2) < 1 &&
        Math.abs(cross.top + cross.height / 2 - offsetTop - height / 2) < 1
      );
    });
  };
  await checkViewport();
  // Simulate a browser that keeps a zoomed visual viewport after rotation.
  const session = await p.context().newCDPSession(p);
  const initialViewport = await p.evaluate(() => {
    const meta = document.querySelector("meta[name=viewport]");
    const initial = meta.content;
    meta.content = "width=device-width,initial-scale=1";
    return initial;
  });
  await p.setViewportSize({ width: 844, height: 390 });
  await checkViewport();
  await p.tap("#cam");
  await session.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1.75 });
  await p.waitForFunction(() => visualViewport.scale > 1.7, null, { timeout: 5000 });
  await checkViewport();
  await session.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await p.evaluate((content) => {
    document.querySelector("meta[name=viewport]").content = content;
  }, initialViewport);
  await p.setViewportSize({ width: 390, height: 844 });
  await checkViewport();
  await p.setViewportSize({ width: 980, height: 580 });
  await checkViewport();
  await shot("fixedpit");
  await p.evaluate(() => window.testTarget());
  await p.keyboard.down("m");
  await p.waitForFunction(() => window.missileActive());
  await p.keyboard.up("m");
  await p.waitForFunction(
    () => document.querySelector("#status").textContent.includes("HIT 1/18"),
    null,
    { timeout: 6000 },
  );
  assert.match(await p.textContent("#score"), /^25 PTS/);
  const counts = await p.evaluate(() => window.stressWeapons());
  console.log("Sustained fire", counts);
  assert.deepEqual(counts, {gun:600, missile:23, active:0});
  for (const fast of [true, false]) {
    await p.evaluate((f) => window.testApproach(f), fast);
    await p.waitForTimeout(300);
    assert.match(await p.textContent("#warn"), /LOW FUEL/);
    await p.evaluate(() => window.touchdown());
    await p.waitForSelector("dialog[open]", { timeout: 5000 });
    console.log(await p.textContent("dialog"));
    assert(
      (await p.textContent("dialog")).includes(
        fast ? "Aircraft lost" : "Landing complete",
      ),
    );
    await p.tap("dialog button:first-of-type");
  }
  await p.evaluate(()=>window.goldFlight());
  assert.equal(await p.textContent(".points"),"657 PTS");
  assert.equal(await p.textContent(".rank"),"Gold");
  for (const [width,height] of [[1100,690],[390,844],[844,390],[568,320]]) {
    await p.setViewportSize({width,height});
    await shot("award-"+width);
    assert.ok(await p.locator("dialog").evaluate(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight));
  }
  await p.reload();
  await p.tap("#records");
  assert.match(await p.textContent("dialog"),/657 ptsHighest medalGoldMost targets12 \/ 18Safe jet landings2Completed flights3/);
} finally {
  await b.close();
}
