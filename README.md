# CitySim

Lightweight isometric city and industry simulation. Prototype 0.1, dependency-free Canvas 2D and ES modules.

Run `python -m http.server 8000` and visit http://localhost:8000. Run `node test.mjs` for smoke tests.

Connect buildings to the starting road. Quarry on stone deposits, build utilities and housing, and attach modules next to recycling. Scroll to zoom; right drag or WASD to pan. Save locally.

## Pages

In Settings → Pages select GitHub Actions, then run CitySim Pages. The workflow validates JavaScript and simulation before deploying static files.

## Roadmap

M0: initial city loop and modules. M1: zoning and physical logistics. M2: services, production and economy. M3: industrial specialization and regional trade.

Population and economy are aggregate approximations; individual citizens and vehicle routing are not implemented.
