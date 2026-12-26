# Vector Combat Flight performance decisions and results

The largest improvement came during carrier takeoff under heavy CPU pressure.
At 18× Chrome CPU throttling, the optimized game went from **52.8 to 59.0 FPS** during launch, and the share of frame intervals longer than 25 ms fell from **13.6% to 1.6%**.
At 6× throttling, both builds sustained 60 FPS while the optimized build spent **27% less time on main-thread tasks**.

## What we compared

| Branch | Commit | Contents |
| --- | --- | --- |
| `codex/performance-baseline` | `f94279e` | Original game at `a2d5db9` plus the benchmark |
| `codex/performance-improvements` | `46d7d17` | Same benchmark plus cockpit, HUD, carrier and font changes |

The goal was to preserve the game's appearance and responsiveness while reducing the work required for each frame.
A fresh Chrome session on the local Pages build requested four fonts totaling 91,784 bytes.
With gzip compression for HTML, CSS and JavaScript, the estimated initial body size was 246,448 bytes before headers.
That small initial download and the repeated work observed during play led us to prioritize rendering and HUD updates.

## Decisions and measured effects

### 1. Redraw cockpit instruments only when their appearance changes

Each of the three instruments uses a 256 × 192 canvas as a texture in the 3D cockpit.
The original game repainted all three canvases and marked their textures for upload on every cockpit frame.
During steady flight, the same fuel percentage and bar count could remain visible for hundreds of frames.

In [main.js](main.js), each instrument now remembers its last displayed value and number of lit bars.
The bar count is `clamp(Math.ceil(percent * 20), 0, 20)`, which preserves the original 20-segment threshold.
The first call paints the instrument, and subsequent calls skip painting and setting `map.needsUpdate` when both values match.
Checking the bars separately matters because the gauge can cross a segment boundary while its rounded number stays the same.

| Instrument | Original redraws | Optimized redraws |
| --- | ---: | ---: |
| Airspeed | 1,200 | 175 |
| Altitude | 1,200 | 43 |
| Fuel | 1,200 | 7 |
| **Total** | **3,600** | **225** |

The 20-second flight required **93.75% fewer redraws**.
The first ten seconds required 221 redraws across all three panels, and the next ten required four.
These counts track requests to update textures through their version numbers.
The fixed-step benchmark renders selected frames, so the counts represent requested updates rather than completed GPU transfers.

### 2. Update HUD text only when the displayed text changes

The original HUD rebuilt the status panel with `innerHTML` every frame, including the permanent weapons line.
The updated game creates three text nodes and their line breaks once, then updates each row only when its formatted text changes.
The weapons line is static.
The guide and target labels also skip duplicate text writes, and the existing warning check preserves the timing of warning sounds.

The guide now uses the same media query as [style.css](style.css) for touch controls, covering coarse pointers or a viewport up to 900 pixels wide.
This replaces a per-frame read of the pad's computed style.
CSS now assigns the ship, target and locked-target colors, and marker visibility changes only when the hidden state changes.

Marker projection and lock feedback still run each frame so labels follow moving targets.
The overlap checks still measure control and label rectangles before applying visibility changes.
Keeping those measurements preserves the priority of locked and nearby targets when text widths or viewport dimensions change.

| Steps with a DOM change out of 1,200 | Original | Optimized | Reduction |
| --- | ---: | ---: | ---: |
| Status panel | 1,200 | 232 | 80.7% |
| Guide | 1,200 | 482 | 59.8% |

The benchmark counts a step once if any text in the corresponding panel changes.
The guide changes more often after 12 seconds because it starts showing the distance to the ship.
The timing tests measure the combined effect of all changes, so they cannot assign a specific share of the CPU savings to the HUD.

### 3. Batch the carrier's repeated deck details

The carrier originally contained 119 separate meshes.
The first desktop launch frame drew 105 of them, making the carrier the largest immediate opportunity to reduce draw calls.
The terrain already used tiles, the trees used instancing, and the particle effects shared a batch.

In [world.js](world.js), three Three.js `InstancedMesh` objects now draw the 78 cyan lights, 25 yellow dashes and 8 white threshold stripes.
Each group shares one box geometry sized for its details and uses a translation matrix for each position.
The lights retain their unlit material, while the paint retains flat shading.
The eight other carrier parts draw separately, giving the fully visible carrier a maximum of 11 draws.

Each batch has a bounding sphere computed after placement so Three.js can skip it when it falls outside the camera view.
The trade-off is that a visible part of a batch can cause the renderer to submit the whole group.

| Desktop cockpit frame | Carrier draws before → after | Total draws before → after | Triangles before → after |
| --- | ---: | ---: | ---: |
| First launch frame | 105 → 11 | 175 → 81 | 672,066 → 672,234 |
| 1 second | 97 → 11 | 166 → 80 | 671,958 → 672,222 |
| 3 seconds | 20 → 7 | 84 → 71 | 619,458 → 620,598 |
| 10 seconds | 0 → 0 | 56 → 56 | 619,122 → 619,122 |
| 20 seconds | 0 → 0 | 38 → 38 | 469,246 → 469,246 |

The first frame needed **54% fewer scene draws** and **90% fewer carrier draws** at the cost of 168 additional triangles.
At 20 seconds, the carrier contributed zero draws in all three tested viewports.
The benefit is concentrated near the ship, especially during takeoff.

### 4. Limit the build to the Latin fonts the game uses

The four Fontsource imports in [main.js](main.js) now select the Latin versions of Barlow 600 and 700, Barlow Condensed 700 and Barlow Condensed 800 italic.
This removes unused language variants from the build while preserving the font faces Chrome already selected.

| Local Pages build | Original | Optimized |
| --- | ---: | ---: |
| Emitted font files, including WOFF fallbacks | 24 | 8 |
| Latin WOFF2 files requested by Chrome | 4 | 4 |
| Font download | 91,784 bytes | 91,784 bytes |
| Gzip CSS | 3.05 KB | 2.57 KB |
| Gzip JavaScript | 150.71 KB | 150.94 KB |

The packaging change saved 0.48 KB of compressed CSS, partly offset by 0.23 KB of additional JavaScript.
Custom character subsets were deferred because they would require checking every dynamic label, number, symbol and fallback against the original fonts.
The current change provides no font transfer savings in the tested browser.

## Frame timing under CPU pressure

The real-time test used local production builds in headless Chrome at 1100 × 690 with a device scale factor of 1.
It seeded target placement, started the F-35 in cockpit view and let it fly straight for eight seconds.
The test alternated which build ran first in each pair and used Chrome DevTools Protocol to set CPU throttling.
It measured intervals between `requestAnimationFrame` callbacks from 0.25 to 3 seconds during launch and from 3 to 8 seconds once airborne.
The first 250 ms were excluded from frame timing to reduce the effect of switching views.

The table reports the median of each run's result across five pairs at 6× and four pairs at 18×.
A slow frame is an interval longer than 25 ms, between one and two refresh intervals at 60 Hz.
The p95 interval is the time within which 95% of sampled frames arrived.

| CPU setting and phase | FPS before → after | p95 before → after | Slow frames before → after |
| --- | ---: | ---: | ---: |
| 6× launch | 60.0 → 60.0 | 16.7 → 16.8 ms | 0% → 0% |
| 6× airborne | 60.0 → 60.0 | 16.7 → 16.7 ms | 0% → 0% |
| 18× launch | 52.8 → 59.0 | 33.4 → 16.8 ms | 13.6% → 1.6% |
| 18× airborne | 59.5 → 59.9 | 16.8 → 16.8 ms | 0.84% → 0.17% |

All four 18× launch pairs showed higher FPS and fewer slow frames after optimization.
The first pair was slower overall, so the individual results are included below.

| 18× launch pair | FPS before → after | Slow frames before → after |
| --- | ---: | ---: |
| 1 | 41.1 → 54.4 | 46.2% → 10.2% |
| 2 | 52.6 → 58.8 | 14.0% → 2.0% |
| 3 | 53.0 → 59.6 | 13.1% → 0.6% |
| 4 | 53.1 → 59.2 | 13.0% → 1.3% |

Chrome's task metrics cover the full eight-second sample, including the initial view change.
Script and layout time are components of main-thread time.

| CPU setting | Main-thread time before → after | Script time before → after | Layout time before → after |
| --- | ---: | ---: | ---: |
| 6× | 2.31 → 1.68 s | 1.35 → 0.92 s | 0.39 → 0.30 s |
| 18× | 6.67 → 4.83 s | 3.89 → 2.59 s | 1.08 → 0.82 s |

Five additional unthrottled production runs per build sampled launch from 0.5 to 3 seconds.
Both builds had a median interval of 16.7 ms and p95 between 16.7 and 16.8 ms.
The main benefit on this machine was extra CPU capacity at 60 FPS, which translated into smoother takeoff when CPU time became scarce.

## Visual and gameplay verification

The production build and `npm test` passed on the optimized branch.
The gameplay suite covered all three aircraft, camera switching, firing, target destruction, retry, mobile rotation and zoom, and both successful and failed landings.

The screenshot comparison covered the menu, five cockpit frames and a chase-camera approach at 1100 × 690, 390 × 844 and 844 × 390.
Of 21 pairs, 17 were pixel-identical.
The remaining four differed by 1 to 14 pixels each, totaling 27 changed pixels on the carrier deck.
Resolution, anti-aliasing, terrain detail, tree density, shaders and flight physics were preserved.

The original portrait layout crops the outer cockpit instruments and lets touch controls cover part of the panel at 390 × 844.
The same issue appears in both builds and remains a separate layout decision.

## Reproducing the comparison

The shared [benchmark](benchmark.mjs) uses Playwright and installed Google Chrome.
It resets the random seed immediately before takeoff so changes in Three.js object creation cannot shift target placement.
The F-35 flies straight in cockpit view without steering or throttle inputs for 1,200 steps of 1/60 second, equivalent to 20 seconds of simulated flight.
Each row reports draw calls and triangles at the sampled frame, while the HUD and redraw counts cover the steps since the previous sample.

Run these commands from the repository with dependencies installed.

```sh
git switch codex/performance-baseline
npm run benchmark -- /tmp/vector-before | tee /tmp/vector-before.txt

git switch codex/performance-improvements
npm run benchmark -- /tmp/vector-after --verify-optimized | tee /tmp/vector-after.txt
npm test
npm run build -- --base /vector-combat-flight/
```

The optional `--verify-optimized` flag checks carrier draw limits, steady-flight HUD and instrument updates, and a bar crossing with unchanged text.
The fixed-step benchmark measures work and captures screenshots.
The CPU-throttled measurements used a separate local real-time harness because fixed simulation steps cannot reveal missed refreshes.

## Limits and remaining decisions

Chrome CPU throttling models CPU pressure on the test machine.
The 18× setting is a stress test and does not correspond to a specific phone.
Physical phone GPU performance, sustained thermal behavior, battery use and deployed network timing remain unmeasured.

Further changes to marker layout calculations require profiling with dense target locks, where stale measurements could cause labels to overlap.
Any changes to ocean, terrain or sky shading should follow evidence of a GPU bottleneck on physical hardware.
