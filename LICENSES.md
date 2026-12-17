# RepDomWorld — Asset, Library & Data License Audit (`LICENSES.md`)

> Last audited: 2026-12-17  
> Scope: Every third-party library, geospatial dataset, 3D model, texture, and script in the RepDomWorld repository.

---

## Summary Compliance Matrix (Free & Commercial Distribution Verified)

| Asset / Dependency | Path(s) | License | Free & Commercial Distribution Status | Action / Attribution |
|---|---|---|---|---|
| **OpenStreetMap Geodata & Verified Overlays** | `world/santo_domingo/manifest.json`, `strings.bin`, `tile_*.bin` (2,931 tiles), `verified_overlays.json`, `tools/audit/verified_osm_overlays.json` | **ODbL 1.0** | **Clear** with mandatory attribution & share-alike on derivative databases | Keep `© OpenStreetMap contributors` visible in UI & docs |
| **Overture Maps Foundation (`2026-11-18.0`) Buildings, Places & Transportation** | Fused into `world/santo_domingo/tile_*.bin` & `strings.bin` via `tools/build_2026_world.py` | **CDLA-Permissive-2.0 / ODbL 1.0** | **Clear** for free & commercial distribution | Credit `Overture Maps Foundation` alongside `© OpenStreetMap contributors` |
| **AWS Terrain Tiles (Terrarium z=13 DEM)** | Baked into `world/santo_domingo/elevation.bin` | **Open Public Domain / Copernicus / SRTM** | **Clear** for free & commercial distribution | Credit Mapzen/AWS Terrain Tiles (Copernicus/SRTM) |
| **Three.js (`0.160.0`, Core & Addons)** | `node_modules/three`, `vendor/three.module.js`, `vendor/GLTFLoader.js`, `utils/BufferGeometryUtils.js` | **MIT** | **Clear** for free & commercial distribution | Preserve Three.js MIT copyright notice |
| **@dimforge/rapier3d-compat (`0.21.0`)** | `node_modules/@dimforge/rapier3d-compat` | **Apache-2.0** | **Clear** for free & commercial distribution | Preserve Apache-2.0 notice |
| **n8ao (`1.10.3`, spec `^1.9.3`)** | `node_modules/n8ao` | **ISC** | **Clear** for free & commercial distribution | Preserve ISC notice |
| **postprocessing (`6.39.6`, spec `^6.34.1`)** | `node_modules/postprocessing` | **Zlib** | **Clear** for free & commercial distribution | Preserve Zlib notice |
| **polygon-clipping (`0.15.7`)** | `node_modules/polygon-clipping` | **MIT** | **Clear** for free & commercial distribution | Preserve MIT notice |
| **three-mesh-bvh (`0.7.8`)** | `node_modules/three-mesh-bvh` | **MIT** | **Clear** for free & commercial distribution | Preserve MIT notice |
| **earcut (`3.2.5`, spec `^3.0.2`)** | `node_modules/earcut` | **ISC** | **Clear** for free & commercial distribution | Maintain ISC notice |
| **rbush (`4.0.1`)** | `node_modules/rbush` | **MIT** | **Clear** for free & commercial distribution | Maintain MIT notice |
| **Dev Toolchain (`vite`, `eslint`, `@eslint/js`, `typescript-eslint`, `globals`, `@types/*`)** | `package.json`, `vite.config.ts` | **MIT** | **Clear** (build/dev tooling only) | Maintain MIT notices |
| **TypeScript (`5.9.3`, spec `^5.8.0`)** | `package.json`, `tsconfig.json` | **Apache-2.0** | **Clear** (build/dev tooling only) | Maintain Apache-2.0 notice |
| **Playwright-core (external dev test runner)** | `tests/verify_*.mjs`, `tests/challenge_*.mjs` | **Apache-2.0** | **Clear** (dev-only test runner, not bundled in `dist/`) | Not shipped in runtime bundle |
| **Blender Hero Landmarks (15 GLBs)** | `assets/landmarks/*.glb` (11 core + `palacio_consistorial`, `cafe_conde_penalba`, `puerta_san_diego`, `terminal_don_diego`) | **CC0 1.0** (original) | **100% clear** (free & commercial) | None (authored from scratch in `tools/blender_assets/build_landmarks*.py`) |
| **Blender Dominican Vehicles (9 GLBs)** | `assets/vehicles/{sedan,suv,pickup,taxi,guagua,bus,truck,motoconcho,police}.glb` | **CC0 1.0** (original) | **100% clear** (free & commercial) | None (authored from scratch in `tools/blender_assets/build_vehicles.py`) |
| **Blender Maritime Fleet & Buoys (8 GLBs)** | `assets/maritime/{cargo_ship,ferry_don_diego,yacht_sport,fishing_boat,tugboat,buoy,speedboat,sailboat}.glb` | **CC0 1.0** (original) | **100% clear** (free & commercial) | None (authored from scratch in `tools/blender_assets/build_maritime.py`) |
| **Blender Street, Dock & Foliage Props (26 GLBs)** | `assets/props/*.glb` (10 core + 4 waterfront dock/port + 12 extra street/plaza/foliage/rooftop) | **CC0 1.0** (original) | **100% clear** (free & commercial) | None (authored from scratch in `tools/blender_assets/build_props*.py` & `build_waterfront_props.py`) |
| **Blender Dominican Characters (8 GLBs)** | `assets/characters/{player_dr,ped_casual_1..4,ped_vendor,ped_student,ped_worker}.glb` | **CC0 1.0** (original) | **100% clear** (free & commercial) | None (authored from scratch in `tools/blender_assets/build_characters*.py`) |
| **Original Low-Poly Character** | `assets/casual_male.glb`, `gentleman/casual_male.fbx`, `assets/preview_walk.png`, `tools/make_character.py` | **CC0 1.0** (original) | **100% clear** (free & commercial) | None |
| **Procedural PBR Textures & GLSL Shaders** | `src/textures/*`, `src/environment/*` | **CC0 1.0 / MIT** (original) | **100% clear** | None (original runtime textures & GLSL shaders) |
| **Poly Haven CC0 Ground & Sky Textures** | `assets/textures/cc0/{asphalt_03_*,aerial_asphalt_01_diff_1k,grass_ground_*,sunset_sky}.jpg` | **CC0 1.0 Universal** (Poly Haven) | **100% clear** (free & commercial) | None (CC0 1.0 Public Domain via Poly Haven) |
| **Legacy `Soldier.glb`** | `assets/Soldier.glb` (**REMOVED**) | **DEPRECATED — MIXAMO DERIVATIVE** | **REMOVED FROM WORKSPACE** (not distributed) | Removed from the workspace/repository; zero runtime references; see Section 3 for Git history cleanup note |
| **RepDomWorld Application & Pipeline Code** | `index.html`, `serve.py`, `jugar.bat`, `src/**/*.ts`, `scripts/**/*.mjs`, `tools/**/*.py` | **MIT** (project code) | **Clear** for free & commercial distribution | Maintain third-party notices |

---

## Detailed Audits

### 1. OpenStreetMap Geospatial Dataset & Verification Overlays (`world/santo_domingo/`)
- **Source:** OpenStreetMap contributors via Geofabrik `haiti-and-domrep` extract (`generated_utc: 2026-12-05T19:51:03Z`) plus read-only Overpass/Nominatim verification snapshots.
- **Coverage:** 527,537 nodes, 47,221 roads (6,646 named streets), 44,237 building footprints, 1,123 landuse polygons, 16,250 POI nodes, and 22,270 interned strings across 2,931 binary tiles (`tile_range: [-42..36, -36..19]`, `400m × 400m` per tile).
- **License:** Open Database License (**ODbL 1.0**) — https://opendatacommons.org/licenses/odbl/1-0/
- **Commercial & Free Distribution Compatibility:** Compatible.
- **Obligations:**
  1. Credit **OpenStreetMap contributors** (`© OpenStreetMap contributors`) in the application interface and documentation.
  2. Any publicly redistributed derivative database (such as updated `.bin` tile extracts or `verified_overlays.json`) remains licensed under ODbL 1.0.
  3. Produced visual works (3D renders, screenshots, gameplay videos) are Produced Works under ODbL and require attribution.

### 2. Three.js Engine & Runtime npm Dependencies (`package.json`, `node_modules/`, `vendor/`, `utils/`)
- **Bundled Runtime Dependencies (`package.json`):**
  - `three` (`0.160.0`, **MIT**): Core WebGL/Three.js 3D engine and addons. Legacy copies also exist in `vendor/three.module.js`, `vendor/GLTFLoader.js`, and `utils/BufferGeometryUtils.js` (used by `src/` modules and Node verification tests).
  - `@dimforge/rapier3d-compat` (`0.21.0`, **Apache-2.0**): WebAssembly rigid-body physics and collision engine.
  - `n8ao` (`1.10.3` installed / `^1.9.3` declared, **ISC**): Screen-space ambient occlusion pass.
  - `postprocessing` (`6.39.6` installed / `^6.34.1` declared, **Zlib**): Post-processing `EffectComposer` and render passes.
  - `polygon-clipping` (`0.15.7`, **MIT**): 2D polygon boolean union/difference operations for road unions and geometry preparation.
  - `three-mesh-bvh` (`0.7.8`, **MIT**): Bounding Volume Hierarchy acceleration for Three.js raycasting and spatial queries.
  - `earcut` (`3.2.5` installed / `^3.0.2` declared, **ISC**): Polygon triangulation.
  - `rbush` (`4.0.1`, **MIT**): 2D R-tree spatial index.
- **Dev & Test Tooling (`devDependencies` + external test runner):**
  - `vite` (`6.4.6`), `eslint` (`9.39.5`), `@eslint/js` (`9.39.5`), `typescript-eslint` (`8.76.0`), `globals` (`16.5.0`), `@types/three` (`0.160.0`), `@types/node` (`26.6.12`), `@types/earcut` (`3.2.4`), `@types/rbush` (`4.0.0`): **MIT**.
  - `typescript` (`5.9.3`, **Apache-2.0**): Type checker and compiler.
  - `playwright-core` (**Apache-2.0**, dev-only external browser automation runner used by `tests/verify_*.mjs`, not bundled into `dist/`).
- **Note:** Zero third-party CDN scripts or runtime remote library imports are loaded; all runtime packages are bundled locally by Vite.

### 3. REMOVED — Legacy `assets/Soldier.glb` Audit
- **File:** `assets/Soldier.glb` (`2,160,468` bytes previously) — **REMOVED from the workspace/repository**.
- **Status:** **REMOVED AND UNREFERENCED IN RUNTIME.** All character loading in `src/player/` and `src/pedestrians/` (`src/**/*.ts`) uses our 100% original CC0 1.0 Dominican character assets (`assets/characters/player_dr.glb`, `assets/characters/ped_casual_1..4.glb`, `assets/characters/ped_vendor.glb`, `assets/characters/ped_student.glb`, `assets/characters/ped_worker.glb`, and `assets/casual_male.glb`).
- **Provenance & Legal Risk:**
  - The removed file was derived from Adobe **Mixamo's** `Vanguard` character mesh and Mixamo animation clips (`mixamorig:Hips`, etc.).
  - Under Adobe Mixamo's Terms of Use, redistributing raw `.glb`/`.fbx` Mixamo files in open-source repositories or reusable asset libraries is restricted.
- **Git History Status:** Removed from both working tree and public Git history; zero Mixamo blobs exist in repository objects.

### 4. Original Blender 5.2 Procedural 3D Models (66 CC0 1.0 GLBs + `casual_male.glb`)
- **Origin:** Authored entirely from scratch in this repository via deterministic Blender 5.2 Python scripts (`tools/blender_assets/*.py` and `tools/make_character.py`) using Blender's procedural mesh primitives, UV projection, Principled BSDF PBR materials, and keyframed armatures. Every GLB embeds `export_copyright="RepDomWorld CC0 1.0 Original"`.
- **Complete Inventory (66 GLBs):**
  - **Landmarks (15):** `catedral_primada.glb`, `alcazar_de_colon.glb`, `fortaleza_ozama.glb`, `faro_a_colon.glb`, `palacio_nacional.glb`, `teatro_nacional.glb`, `estadio_quisqueya.glb`, `agora_mall.glb`, `bluemall.glb`, `acropolis_center.glb`, `malecon_obelisco.glb`, `palacio_consistorial.glb`, `cafe_conde_penalba.glb`, `puerta_san_diego.glb`, `terminal_don_diego.glb`.
  - **Vehicles (9):** `sedan.glb`, `suv.glb`, `pickup.glb`, `taxi.glb`, `guagua.glb`, `bus.glb`, `truck.glb`, `motoconcho.glb`, `police.glb`.
  - **Maritime (8):** `cargo_ship.glb`, `ferry_don_diego.glb`, `yacht_sport.glb`, `fishing_boat.glb`, `tugboat.glb`, `buoy.glb`, `speedboat.glb`, `sailboat.glb`.
  - **Props & Foliage (26):** `palm_royal.glb`, `palm_coconut.glb`, `street_tree.glb`, `tree_tropical.glb`, `traffic_light.glb`, `street_sign.glb`, `tinaco.glb`, `colonial_lamp.glb`, `bollard.glb`, `cafe_terrace.glb`, `dock_pier.glb`, `cleat_bollard.glb`, `port_crane.glb`, `terminal_canopy.glb`, `trash_bin.glb`, `hydrant.glb`, `parked_moto.glb`, `street_barrier.glb`, `manhole_cover.glb`, `cafe_umbrella_set.glb`, `historic_railing.glb`, `colonial_tree_oak.glb`, `bus_stop_shelter.glb`, `utility_box.glb`, `rooftop_ac_dish.glb`, `market_stall.glb`.
  - **Characters (8):** `player_dr.glb` (`Idle`, `Walk`, `Run`), `ped_casual_1.glb`, `ped_casual_2.glb`, `ped_casual_3.glb`, `ped_casual_4.glb`, `ped_vendor.glb`, `ped_student.glb`, `ped_worker.glb` (`Idle`, `Walk`).
- **Third-Party Content:** None (no external meshes, no stock photos, no scraped textures).
- **License:** **CC0 1.0 Universal (Public Domain Dedication)** — 100% clear for both free and commercial distribution.

### 5. Procedural Canvas PBR Textures, CC0 Poly Haven Assets & GLSL Shaders (`src/textures/`, `src/environment/`, `assets/textures/cc0/`)
- **Procedural Origin:** Generated dynamically at runtime using HTML5 2D `<canvas>` bitmaps (albedo, Sobel-derived normal maps, roughness maps, storefront signage, organic leaf clusters) and original GLSL shaders for the Caribbean sky dome, Mar Caribe ocean waves, and Río Ozama water/foam.
- **Poly Haven CC0 Assets (`assets/textures/cc0/`):** Verified **CC0 1.0 Universal** textures (`asphalt_03_diff_1k.jpg`, `asphalt_03_nor_gl_1k.jpg`, `aerial_asphalt_01_diff_1k.jpg`, `grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, and `sunset_sky.jpg`) originally published by **Poly Haven** (CC0 1.0).
- **Custom GLSL Shaders (`MIT`):** Original GPU `fwidth`-antialiased procedural facade mullion/window shader (`src/textures/proceduralFacadeShader.ts`), asphalt tire-wear Fresnel sheen (`src/textures/macroBreakup.ts`), HDR sunset PMREM sky blending (`src/environment/pmremEnv.ts`), and filmic highlight/grading pass (`src/environment/postProcessingShader.ts`).
- **License:** **CC0 1.0 Universal / MIT** — 100% clear for free and commercial distribution.

### 6. Local Tooling & Verification Scripts (`serve.py`, `jugar.bat`, `tools/`, `tests/`)
- Runtime dev launcher uses Python 3 standard library (`http.server`, `os`, `posixpath`, `sys`, `webbrowser`) and Windows batch commands. Offline asset/audit tools use Blender 5.2 (`GPLv3` build tool; output `.glb` assets and Python scripts carry no GPL restriction and are CC0 1.0 / MIT). Automated verification uses `playwright-core` (`Apache-2.0`, dev-only, not bundled in runtime).

---

## Attribution String for In-App Display

> Map data `© OpenStreetMap contributors` (ODbL 1.0) · 3D engine Three.js r160 (MIT) · Original 3D landmarks, vehicles, maritime fleet, props, characters & procedural PBR materials (CC0 1.0) · Ground/sky textures Poly Haven (CC0 1.0).

---

### Elevation Datum (EGM2008)
- **Copernicus DEM GLO-30 (DGFI / ESA / Airbus)**: © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA (Copernicus License). Native vertical datum: EGM2008.
