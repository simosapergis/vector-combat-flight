# Vector flight performance plan

Prioritize smooth flight and responsive controls.
Keep the existing art, resolution, simulation timing, marker accuracy and typography.

## Evidence at a2d5db9

A fresh Chrome session on the local Pages build requested four Latin WOFF2 faces totaling 91,784 bytes.
With gzip HTML, CSS and JavaScript the estimated body total is 246,448 bytes, excluding headers.
The reported 249 KB is plausible but depends on hosting and compression.

A local Chrome probe ran the default F-35 straight ahead in cockpit mode at 1100 x 690.
It stepped fly() 1,200 times at 1/60 s and sampled renders with and without the ship.
It counted changes to the status and guide strings and each panel's value plus lit bar count, including the first paint.

| Simulation interval | Panel changes out of 1,800 redraws | Status changes out of 600 | Guide changes out of 600 |
| --- | ---: | ---: | ---: |
| First 10 seconds | 221 | 228 | 1 |
| Next 10 seconds | 4 | 4 | 481 |

The carrier contributed 105 of 175 draw calls at step 1, 97 of 167 at step 60, 20 of 88 at step 180 and zero of 38 at step 1,200.
Target placement was random.
These counts identify avoidable work.
The probe did not measure live frame times or device GPU cost.

## Implementation order

### 1. Establish a repeatable baseline

- Add a separate Playwright performance scenario using the test-only injection pattern in scenarios.mjs.
  Fix target positions and replay identical inputs for menu, launch, steady chase, cockpit, dense target locks, sustained fire and carrier approach.
- Use fixed steps for deterministic counters and screenshots.
  Run real-time production builds separately with the same viewport, refresh rate and drawing buffer before and after each change.
  Collect at least five warmed runs per case on desktop and a representative physical phone.
- Record median and p95 frame interval, missed refreshes, main-thread style and layout time, DOM mutations, panel redraws, draw calls and triangles.
  Sum both menu render passes and separate cold startup from warmed flight.
  Measure navigation to first usable menu as well as network bytes because world generation runs synchronously.
- Compare per-scenario medians and run-to-run spread.
  Investigate regressions outside baseline noise and avoid absolute FPS gates on shared CI.

### 2. Remove redundant cockpit and HUD work in main.js

- In each displays closure, remember the last value and lit segment count.
  Use clamp(Math.ceil(percent * 20), 0, 20) to preserve the existing threshold.
  Skip canvas drawing and map.needsUpdate only when both match.
  Test first paint, a bar crossing with unchanged text, restart and switching aircraft.
- Create persistent status text nodes once with the existing line breaks.
  Update only changed formatted values, keep the weapons line static and guard guide and marker text writes.
  Preserve the existing warning change check and beep behavior.
  Read the pad mode on media query changes using the same breakpoints as style.css.
- Keep projection and lock feedback at frame rate.
  Preserve the grouped rectangle reads before visibility writes in keepTargetsClear.
  Profile forced layout after the simpler changes.
  Only if still costly, test calculating projected rectangles from measured dimensions with invalidation on content, font, zoom, orientation and control changes.
  Preserve locked-first and nearest-first priority, ship clearance and the locked label offset.
- Require zero redundant panel uploads and text replacements for unchanged displays.
  Replay the baseline and compare every displayed value and marker placement.

### 3. Batch the carrier in world.js

- Start with three ship-local InstancedMesh groups using a unit box and static scale and translation matrices.
  Group 78 cyan lights, 25 yellow dashes and 8 white threshold stripes separately.
  Preserve basic shading for lights and flat standard shading for paint.
  Leave the other eight boxes alone.
- Compute bounds after setting matrices and keep frustum culling enabled.
  Verify at most 11 carrier draws when fully visible and zero when fully outside the frustum.
  Inspect both approach directions, grazing angles, launch and menu for clipping and flicker.
  Check triangle counts because partial visibility now submits whole groups.
- Leave the already instanced trees, tiled terrain and batched effects intact.
  If open-water or mountain flight still misses refreshes, repeat the same view at a lower drawing-buffer size as a diagnostic.
  Investigate ocean, terrain and sky shading if pixel cost dominates before proposing any quality changes.

### 4. Evaluate font savings independently

- Verify cold and cached transfers on the deployed build.
  Latin-only imports can trim emitted assets but Chrome already requests only Latin fonts here.
- If startup warrants it, generate reproducible WOFF2 subsets from pinned sources with license notices.
  Inventory UI strings, CSS capitalization, dynamic numbers, punctuation, arrows and symbols.
  Check original glyph coverage and preserve existing fallback where necessary.
- Compare cold bytes, menu readiness and screenshots for all aircraft, dialogs, warnings and both input modes.
  Keep custom subsets only if measured savings justify maintaining glyph coverage.

## Release checks

Run npm test and npm run build -- --base /vector-combat-flight/ for each implementation change.
Review matched desktop and phone screenshots including portrait, landscape, zoom, lock, camera changes and retry.
Attach before and after counters and timing distributions to each change.
Keep each optimization independently reversible.

## Implementation results

Run `npm run benchmark` for deterministic checks or `npm run benchmark -- /tmp/vector-shots` to capture matching PNGs.
The benchmark seeds the game again immediately before takeoff so changes in Three.js object creation do not move the targets.
It tests desktop, portrait and landscape viewports, an unchanged gauge value crossing a bar boundary, and a chase-camera approach.

| Metric | Baseline | Updated |
| --- | ---: | ---: |
| Desktop first launch frame, total draws | 175 | 81 |
| Desktop first launch frame, carrier draws | 105 | 11 |
| Desktop first launch frame, triangles | 672,066 | 672,234 |
| Cockpit redraws in 1,200 steps | 3,600 | 225 |
| Steps that changed status DOM | 1,200 | 232 |
| Steps that changed guide DOM | 1,200 | 482 |

Instancing trades a small number of extra triangles at partial visibility for fewer draws.
At step 1,200 the carrier contributed zero draws in all three viewports.
Of 21 paired screenshots, 17 matched exactly and four differed by 1 to 14 pixels on the deck.
The Latin imports keep the same four WOFF2 downloads and reduce gzip CSS from 3.05 to 2.57 kB.
Custom font files and shader changes remain deferred.

Five local headless Chrome production runs per build at 1100 × 690 sampled cockpit launch from 0.5 to 3 seconds.
Both builds produced a median frame interval of 16.7 ms with p95 between 16.7 and 16.8 ms.
These results show reduced work at the same observed refresh rate.
Physical phone timing, sustained thermal behavior and deployed network performance remain unverified.
