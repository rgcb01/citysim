# CitySim

Lightweight isometric city and industry simulation. Prototype 0.2, dependency-free Canvas 2D and ES modules.

Run `python -m http.server 8000` and visit http://localhost:8000. Run `node test.mjs` for smoke tests.

Connect buildings to the starting road. Quarry on stone deposits, build utilities and housing, and attach modules next to recycling. Scroll to zoom; right drag or WASD to pan. Save locally. New world accepts a reproducible seed; leave it blank for a random world. Coastlines, beaches, forests, stone deposits and stepped terrain are generated from the seed. Existing 0.1 saves migrate as flat legacy worlds. Terrain height is visual for now; road grades and terraforming are future work.

## Pages

In Settings → Pages select GitHub Actions, then run CitySim Pages. The workflow validates JavaScript and simulation before deploying static files.

## Roadmap

M0: initial city loop and modules. M1: procedural terrain and seeds. M2: roads and zoning. M3: citizens and traffic. M4: modular buildings. M5: public services. M6: natural resources. M7: production chains. M8: physical logistics. M9: economy. M10: industrial specialization. M11: regions and trade.

Population and economy are aggregate approximations; individual citizens and vehicle routing are not implemented.
