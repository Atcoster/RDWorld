# Verification & Challenge Tests (`tests/`)

This folder holds the automated verification and stress-testing scripts for RepDomWorld.

In plain terms: these scripts act like automated inspectors. One Python script checks all map files, 3D models, and license records on disk, while the `.mjs` scripts launch a headless Chromium browser (via `playwright-core`) to drive around Santo Domingo, verify terrain heights, check UI layout, and catch runtime errors.

---

## Test Suite Inventory

| File | Runner | What It Verifies |
|---|---|---|
| [verify_audit.py](verify_audit.py) | Python 3 | Read-only M7 audit gate: checks `docs/NEIGHBORHOOD_AUDIT.md` (16 neighborhoods, 2,931 tiles, valid `AUD-*` rows), `world/santo_domingo/manifest.json` (2,931 unique tiles), `verified_overlays.json`, runs `tools/blender_assets/validate_glbs.py` across all 66 GLBs, verifies zero `Soldier.glb` references in `src/` and `index.html`, and checks `LICENSES.md`. |
| [verify_world.mjs](verify_world.mjs) | Node + `playwright-core` | Full M7 visual, UI, performance & gameplay gate: serves the app over local HTTP (`python -m http.server`), checks world boot (`tilesLoaded >= 4`), `#nav-labels` non-overlap, frame stalls (`<= 250 ms`), draw-call/triangle budgets, and captures audit screenshots in `docs/AUDIT_SCREENSHOTS/`. |
| [verify_egm_remediation.mjs](verify_egm_remediation.mjs) | Node + `playwright-core` + `vite preview` | Verifies EGM2008 DEM elevations (Zona Colonial, Don Diego, Río Ozama, Puente Duarte), indexed terrain meshes, 3D steps/retaining walls, port aprons, urban overpasses, and instanced vegetation. |
| [verify_graded_roads.mjs](verify_graded_roads.mjs) | Node + `playwright-core` + `vite preview` | Verifies graded road cross-sections (left/center/right surface height difference `<= 0.25 m`), Av. Caamaño & Don Diego escarpment views, and confirms zero sunken traffic vehicles (`y >= surfaceY - 0.12 m`). |
| [verify_vehicles_and_player.mjs](verify_vehicles_and_player.mjs) | Node + `playwright-core` + `vite preview` | Verifies 4-wheel vehicle slope pose (YXZ Euler pitch/roll on sloped streets, no sunken cars) and checks `player_dr.glb` animations (`Idle`, `Walk`, `Run`), walking gait, and driving pose. |
| [challenge_geo_integrity.mjs](challenge_geo_integrity.mjs) | Node | Data & geo-integrity challenger probing the 2,931-tile corpus, maritime/seawall safety, and building/road overlaps. **Note:** This script still references pre-TypeScript `src/*.js` and `vendor/three.module.js` paths, so its imports need updating to `src/**/*.ts` before running against the current TypeScript codebase. |
| [challenge_runtime_edge.mjs](challenge_runtime_edge.mjs) | Node + `playwright-core` | Empirical runtime stress probe: 200% traffic density at Zona Colonial boundaries, pedestrian diversity & road-stuck checks, `?drive=1` vehicle controls, desktop (`1280×720`) & mobile (`390×844`) HUD/accessibility font-size checks, and fast-travel GPU/draw-call leak probing. |

---

## Prerequisites & How to Run

### 1. Static Audit & GLB Check (Python)
Run from the repository root:

```powershell
python tests/verify_audit.py
```

### 2. Headless Browser Checks (Playwright-core)
1. Build the production bundle first for the `vite preview`-based scripts (`verify_egm_remediation.mjs`, `verify_graded_roads.mjs`, `verify_vehicles_and_player.mjs`):

```powershell
npm run build
```

2. **Environment note:** `playwright-core` is an external dev-only browser automation dependency (not bundled in `package.json`). The `.mjs` scripts resolve repo paths relative to `import.meta.url`, default temporary screenshot/reference outputs to `os.tmpdir()` (except `verify_world.mjs` screenshots in `docs/AUDIT_SCREENSHOTS/`), and support environment variable overrides (`PLAYWRIGHT_PATH`, `PYTHON_BIN`, `ARTIFACT_DIR`, `REF_IMAGES_DIR`). Ensure `playwright-core` and Chromium are available on your machine (or set `PLAYWRIGHT_PATH`).
3. Run a verification script from the repository root:

```powershell
node tests/verify_world.mjs
node tests/verify_egm_remediation.mjs
node tests/verify_graded_roads.mjs
node tests/verify_vehicles_and_player.mjs
node tests/challenge_runtime_edge.mjs
```
