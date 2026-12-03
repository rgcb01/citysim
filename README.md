# CitySim

Lightweight isometric city and industry simulation. Prototype 0.4.2, dependency-free Canvas 2D and ES modules.

Run `python -m http.server 8000` and visit http://localhost:8000. Run `node test.mjs` for smoke tests.

Drag roads from the central road and paint rectangular residential, commercial and industrial zones. Preview shows total cost; invalid or unaffordable drags are cancelled entirely. The first building of each zone type develops automatically with road access and demand, even before utilities; population and productive operation require utilities. Further development needs power, water, and demand. Demand bars show built/total lots and the HUD explains blocked development. Utilities and quarry are still hand-placed. Bulldoze clears both a building and its zone. Quarry on stone deposits, build utilities and housing, and attach modules next to recycling. Inspect is the default tool: pressing Inspect opens its panel immediately, retaining the last selected lot if available. Click any building or terrain, including its roof, to see actual capacity, road connection and zoning status. Close with Escape or ×. Scroll to zoom; right drag or WASD to pan. Save locally. New world accepts a reproducible seed; leave it blank for a random world. Coastlines, beaches, forests, stone deposits and stepped terrain are generated from the seed. Existing 0.1 and 0.2 saves migrate without losing buildings. 0.1 worlds remain flat. Terrain height is visual for now; road grades and terraforming are future work.

## Pages

In Settings → Pages select GitHub Actions, then run CitySim Pages. The workflow validates JavaScript and simulation before deploying static files.

## Roadmap

M0: initial city loop and modules. M1: procedural terrain and seeds. M2: roads and zoning (implemented). M3: citizens and traffic. M4: modular buildings. M5: public services. M6: natural resources. M7: production chains. M8: physical logistics. M9: economy. M10: industrial specialization. M11: regions and trade.

M3.1–M3.2: residents now have persistent IDs, housing assignments, a working-age proxy (half the population), capacity-limited employment and shortest connected-road commutes. Existing jobs are retained when reachable; new workers select the closest available job. Road edits recalculate assignments. Production uses assigned labor. Population growth remains aggregate; M3.3 adds animated cars on assigned road routes, outbound/return travel with short dwell periods and a 96-car rendering budget. M3.4 replaces looping commute playback with a persistent 24-hour city clock (32 real seconds at 1×). Residents follow staggered work, home, shopping and rest schedules. Shops are selected by reachable road distance. Development updates every two city hours; the economy settles at midnight. Pause freezes the clock and speed scales it. Trips sharing a single access tile do not spawn cars. Work hours are currently visual/activity state; production remains based on assigned labor, not clocked attendance. Traffic collisions and congestion are later phases.
