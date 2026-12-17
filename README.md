# RepDomWorld — Santo Domingo 1:1 3D Open-World Engine

**Explore a living 1:1 digital twin of Santo Domingo, Dominican Republic right in your browser.**

> **In plain words:** RepDomWorld turns real map data and elevation measurements of Santo Domingo into a playable 3D city. You can walk down the cobblestone streets of Zona Colonial, drive a Dominican *taxi* or *motoconcho* along the Malecón, fly over the Río Ozama in an aerial tour, and watch the Caribbean weather shift from bright midday sun to a tropical rainstorm—all running locally in WebGL with zero backend servers.

---

## Visual Showcase

| Zona Colonial (Calle Arzobispo Meriño) | Parque Colón & Calle El Conde |
|---|---|
| ![Zona Colonial Calle Arzobispo Meriño](docs/AUDIT_SCREENSHOTS/zona_colonial_merino_after.png) | ![Parque Colón and Calle El Conde](docs/AUDIT_SCREENSHOTS/parque_colon_after.png) |

| Río Ozama Waterfront & Don Diego | Malecón & Mar Caribe |
|---|---|
| ![Río Ozama Waterfront](docs/AUDIT_SCREENSHOTS/ozama_waterfront_after.png) | ![Malecón](docs/AUDIT_SCREENSHOTS/malecon_after.png) |

| Piantini & BlueMall | Gazcue & Palacio Nacional |
|---|---|
| ![Piantini and BlueMall](docs/AUDIT_SCREENSHOTS/piantini_bluemall_after.png) | ![Palacio Nacional in Gazcue](docs/AUDIT_SCREENSHOTS/palacio_nacional_after.png) |

More screenshots and side-by-side audit comparisons are indexed in [docs/README.md](docs/README.md).

---

## Quick Start

### 1. Run in Development Mode (Vite + TypeScript)
```bash
git clone https://github.com/Atcoster/RDWorld.git
cd RDWorld
npm install
npm run dev
```
Open the localhost URL shown by Vite (bound to `127.0.0.1`). On Windows, double-clicking [jugar.bat](jugar.bat) checks for `npm` and runs `npm run dev -- --open`.

### 2. Build & Serve Locally with Python (`serve.py`)
```bash
npm run build
python serve.py
```
`serve.py` compiles nothing itself—it serves the pre-built `dist/` bundle alongside `world/` and `assets/` on `http://127.0.0.1:8471` (or the next free port up to `8490`) with `Cache-Control: no-store`.

### 3. Optional Launch URL Parameters
Append query parameters to jump directly to a scene or state:
- `?landmark=catedral_primada` (or any landmark/neighborhood ID such as `malecon`, `palacio_nacional`, `bluemall`, `faro_a_colon`)
- `?time=17.75` (hour of day `0`–`24`)
- `?weather=rain` (`clear`, `partly_cloudy`, `rain`, `storm`)
- `?drive=1` (summons a vehicle near spawn on boot)
- `?view=top` or `?satellite=1` (boots directly in Explore 3D orbital view)

---

## Controls & Modes

| Mode / Feature | Activation | Controls |
|---|---|---|
| **Walking** | Default mode (or `Esc` from other modes) | `W A S D` / `Arrows` move · `Shift` (hold) or `CapsLock` (toggle) sprint · `1`–`4` speed tiers (`2.2`–`12.0 m/s`) · `Space` jump · `P` First/Third-person · `C` camera preset · `Left/Right Drag` orbit · `Wheel` zoom · `Right Click` context menu |
| **Explore 3D (Aerial)** | `T` or top mode bar | `Left Drag` orbit · `Right/Middle Drag` or `W A S D` / `Arrows` pan · `Wheel` zoom · `Double Click` fly to point · `R` orient North · `Esc` / `T` exit |
| **Guided Flight** | `G` or top mode bar | `84 s` `10`-stop tour across Santo Domingo landmarks · Flight bar: Play/Pause, Previous/Next stop, timeline scrubber, Finish (`Esc` / `G`) |
| **Driving** | `V` summon vehicle · `F` / `E` enter or exit | `W` / `Up` accelerate · `S` / `Down` brake/reverse · `A D` / `Left Right` steer · `Space` handbrake/drift · `Shift` boost · `H` horn · `K` headlights · `C` camera · `R` recenter · `Right Drag` orbit |
| **Full-City Map** | `M` or toolbar | Search & filter `15` landmarks and `16` neighborhoods · `Click` set GPS route · `Double Click` fast-travel · `Right Click` context menu · `Esc` close |
| **Studio Drawer** | `Tab` or toolbar | Time-of-day slider & presets · Day/night auto-cycle · Weather presets · Vehicle selector · Traffic/pedestrian density · 3D label toggle (`L`) · Live FPS, tile, draw-call & triangle telemetry |

---

## City Corpus Highlights (`world/santo_domingo/`)

- **1:1 Metric World:** Origin at `18.47° N, 69.9° W` (`1` Three.js unit = `1 m`), spanning `79 × 56` tile bounds (`400 m × 400 m` per tile) across `2,931` binary `.bin` tiles.
- **Geodata Scale (`manifest.json`):** `527,537` nodes, `47,221` roads (`6,646` named streets), `661,715` buildings (OpenStreetMap + Overture Maps `2026-11-18.0`), `39,872` POIs, `1,123` landuse polygons, `43,987` interned strings, and `2,802` pre-baked road union tiles.
- **EGM2008 Relief (`elevation.bin`):** Copernicus DEM GLO-30 bare-earth global grid (`1024 × 736`) fused with a `2.0 m/cell` high-resolution urban core grid (`1300 × 1100`) featuring carved road beds, port terraces, retaining walls, and stairs.
- **Curated Geography & CC0 Assets:** `15` hero landmarks, `16` Santo Domingo neighborhoods, and `67` active original CC0 1.0 Blender `.glb` models (landmarks, Dominican vehicles, maritime fleet, props, and rigged characters) plus Poly Haven CC0 ground/sky textures.

---

## Tech Stack & Commands

### Key Dependencies (`package.json`)
| Package | Version | Role |
|---|---|---|
| `three` | `0.160.0` | Core WebGL2 3D renderer, scene graph, and GLTF loading |
| `@dimforge/rapier3d-compat` | `^0.21.0` | Rigid-body vehicle chassis suspension dynamics |
| `n8ao` & `postprocessing` | `^1.9.3` / `^6.34.1` | Screen-space ambient occlusion, HDR bloom, and cinematic grading |
| `three-mesh-bvh` | `^0.7.8` | Accelerated raycasting on road, bridge, and step surfaces |
| `earcut` & `polygon-clipping` | `^3.0.2` / `^0.15.7` | Offline road union boolean merging & polygon triangulation |
| `rbush` | `^4.0.1` | 2D R-tree spatial indexing |
| `vite` & `typescript` | `^6.3.5` / `^5.8.0` | ES module bundling, Web Worker compilation, and static typing |
| `eslint` & `typescript-eslint` | `^9.39.0` / `^8.48.0` | Linting and strict 200-line module limit on `src/**/*.ts` |

### npm Scripts
| Command | Description |
|---|---|
| `npm run dev` | Start Vite development server on `127.0.0.1` |
| `npm run build` | Build production static bundle into `dist/` |
| `npm run preview` | Serve `dist/` locally via Vite preview |
| `npm run typecheck` | Run `tsc --noEmit` across TypeScript sources |
| `npm run lint` | Run ESLint across `src/**/*.ts` (`max-lines: 200`) |

---

## Architecture & Documentation Index

### System & Decision Docs
- [System Architecture (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md) — Mermaid system flowchart, boot sequence, worker streaming, terrain/road unions, simulation, and offline pipelines
- [Documentation Index (`docs/README.md`)](docs/README.md) — Full index of docs, ADRs, audits, and showcase PNGs
- [ADR-001: Three.js, Vite & 400m Tile Streaming](docs/decisions/ADR-001-threejs-vite-tile-streaming.md)
- [ADR-002: EGM2008 Graded Terrain & Road Unions](docs/decisions/ADR-002-egm2008-graded-terrain-and-road-unions.md)
- [ADR-003: Procedural CC0 Blender Assets & Shaders](docs/decisions/ADR-003-procedural-cc0-blender-assets-and-shaders.md)
- [ADR-004: Client-Only Security & Local Persistence](docs/decisions/ADR-004-client-only-security-and-local-persistence.md)

### Project Policies, Audits & Module Guides
- [Contributing Guide (`CONTRIBUTING.md`)](CONTRIBUTING.md)
- [Security Policy (`SECURITY.md`)](SECURITY.md)
- [License Audit (`LICENSES.md`)](LICENSES.md)
- [Verification Report (`docs/AUDIT_VERIFICATION.md`)](docs/AUDIT_VERIFICATION.md) & [Neighborhood Audit (`docs/NEIGHBORHOOD_AUDIT.md`)](docs/NEIGHBORHOOD_AUDIT.md)
- **Directory Guides:** [src/](src/README.md) · [scripts/](scripts/README.md) · [tools/](tools/README.md) · [tests/](tests/README.md) · [world/](world/README.md) · [assets/](assets/README.md)

---

## Attribution & Licenses

- **Map Data:** `© OpenStreetMap contributors` ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)) and **Overture Maps Foundation** (`2026-11-18.0`, CDLA-Permissive-2.0 / ODbL 1.0).
- **Elevation Data:** Copernicus DEM GLO-30 (© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the EU and ESA; EGM2008 vertical datum).
- **3D Models & Textures:** Original Blender models & runtime procedural PBR materials (**CC0 1.0 Universal**); ground/sky textures via **Poly Haven** (**CC0 1.0 Universal**).
- **Engine & Shaders:** RepDomWorld application code and custom GLSL shaders (**MIT**), and Three.js r160 (**MIT**). See [LICENSES.md](LICENSES.md) for the complete compliance matrix.
