# RepDomWorld Runtime Source (`src/`)

This folder holds the **browser runtime** for RepDomWorld — the 3D engine, TypeScript modules, shaders, physics, AI traffic, pedestrians, maritime fleet, UI, and Web Worker tile decoder that run in the user's browser.

In plain terms: when you open the app, everything you see, hear, walk on, or drive is powered by the TypeScript modules in `src/`.

---

## Boot Flow (`src/main.ts` -> Frame Loop)

1. **Entrypoint** ([main.ts](main.ts)): Imports global stylesheets ([styles/index.ts](styles/index.ts)) and the app bootstrapper ([app/index.ts](app/index.ts)).
2. **Bootstrap** ([app/index.ts](app/index.ts) -> [app/bootApp.ts](app/bootApp.ts)): When the `<canvas id="c">` element exists, `bootApp()` runs:
   - Reads URL query parameters (`?landmark=`, `?time=`, `?weather=`, `?drive=`, `?satellite=`, `?autotest=`) and initializes `THREE.WebGLRenderer` (`ACESFilmicToneMapping`, `PCFSoftShadowMap`, pixel ratio capped at `2`).
   - Initializes `GeoData("./world/santo_domingo/")` ([geo/geodata.ts](geo/geodata.ts)) to fetch `manifest.json` and `strings.bin`.
   - Initializes the 1:1 EGM2008 heightfield via `initElevation("./world/santo_domingo/elevation.bin")` ([terrain/elevationGrid.ts](terrain/elevationGrid.ts)).
   - Sets up `EnvironmentManager` and `PostProcessPipeline` ([environment/index.ts](environment/index.ts)), plus BVH raycast acceleration via `initBvhAcceleration()` ([world/bvhSetup.ts](world/bvhSetup.ts)).
   - Creates `WorldManager` ([world/worldManager.ts](world/worldManager.ts)), mounts the Río Ozama bridges (`buildOzamaBridges` from [bridges/index.ts](bridges/index.ts)), and initializes `MaritimeManager` ([maritime/index.ts](maritime/index.ts)).
   - Spawns `Player`, `Traffic`, `PedestrianManager`, `VehicleController`, `NavigationLabels`, `Hud`, experience mode controls (`SatelliteController`, `GuidedFlightController`, `ExperienceBarController`, `LandmarkCardController`), `AmbientWildlifeManager`, `AmbientAudioManager`, and `WalkControlsBar`.
   - Exposes runtime diagnostics on `window.__rdw` via `attachDebugApi` ([app/debugApi.ts](app/debugApi.ts)) and starts `startAppFrameLoop(rt)` ([app/frameLoop.ts](app/frameLoop.ts)).
3. **Frame Loop** ([app/frameLoop.ts](app/frameLoop.ts)): Steps player or vehicle physics, pumps `WorldManager` tile streaming around the player or aerial camera, updates environment/lighting/night lights/foliage wind/maritime vessels/wildlife/traffic/pedestrians/audio/HUD, and renders through `PostProcessPipeline`.

---

## Subsystems Overview (17 Folders)

| Folder | Files | Key Entry File(s) | Responsibility |
|---|---|---|---|
| `app/` | 14 | [app/index.ts](app/index.ts), [app/bootApp.ts](app/bootApp.ts), [app/frameLoop.ts](app/frameLoop.ts) | Application boot, frame loop, camera mode orchestration (`walk` / `explore` / `drive`), satellite & guided flight, hotkeys, and `localStorage` persistence |
| `audio/` | 1 | [audio/ambientAudio.ts](audio/ambientAudio.ts) | Web Audio API procedural soundscape (`AmbientAudioManager`) mixing ocean waves, breeze, urban hum, rain, and chirping birds by location and weather |
| `bridges/` | 5 | [bridges/index.ts](bridges/index.ts), [bridges/majorBridges.ts](bridges/majorBridges.ts), [bridges/overpasses.ts](bridges/overpasses.ts) | 3D procedural geometry for the 5 Río Ozama bridges (`buildOzamaBridges`, including `floatingBridge.ts`) and curved urban overpasses (`buildUrbanOverpasses`) |
| `environment/` | 19 | [environment/index.ts](environment/index.ts), [environment/environmentManager.ts](environment/environmentManager.ts), [environment/postProcessing.ts](environment/postProcessing.ts) | Time-of-day sky dome, sun/bounce/night lights, PMREM reflections, Caribbean Sea & Río Ozama water/foam shaders, weather/rain, N8AO + bloom + filmic grading |
| `geo/` | 23 | [geo/index.ts](geo/index.ts), [geo/projection.ts](geo/projection.ts), [geo/geodata.ts](geo/geodata.ts) | Flat-metric WGS84 projection (`18.47° N, -69.90° E`), coastline & Ozama channel polygons, 16 neighborhoods, landmarks, waterfront structures, maritime routes, and Zona Colonial overrides |
| `landmarks/` | 7 | [landmarks/index.ts](landmarks/index.ts), [landmarks/landmarkManager.ts](landmarks/landmarkManager.ts), [landmarks/catalog.ts](landmarks/catalog.ts) | Distance-based streaming/unloading of 15 hero landmark GLBs with procedural historic fallbacks and circle/OBB colliders |
| `maritime/` | 9 | [maritime/index.ts](maritime/index.ts), [maritime/maritimeManager.ts](maritime/maritimeManager.ts), [maritime/vesselCatalog.ts](maritime/vesselCatalog.ts) | Ports, piers, channel buoys, moored & moving vessels (`cargo_ship`, `ferry_don_diego`, boats), wake quads, and navigation lights |
| `pedestrians/` | 28 | [pedestrians/index.ts](pedestrians/index.ts), [pedestrians/pedManager.ts](pedestrians/pedManager.ts), [pedestrians/pedAssetLoader.ts](pedestrians/pedAssetLoader.ts) | Sidewalk graph builder, crowd pooling (`MAX_PEDS = 96`), rigged CC0 GLB & procedural pedestrians, street vendors/kiosks, AMET/Politur roles, seated tourists, and vehicle avoidance |
| `player/` | 13 | [player/index.ts](player/index.ts), [player/playerController.ts](player/playerController.ts), [player/playerModel.ts](player/playerModel.ts) | Third/first-person player controller, rigged CC0 GLB character (`player_dr.glb` -> `casual_male.glb` fallback), click-to-walk navigation, path assist, seating, and collision |
| `styles/` | 21 | [styles/index.ts](styles/index.ts), [styles/tokens.css](styles/tokens.css), [styles/base.css](styles/base.css) | Design tokens and modular CSS sheets for loading screen, HUD plates, minimap, full map modal, speedometer, studio drawer, walk bar, landmark cards, and mobile layout |
| `terrain/` | 6 | [terrain/index.ts](terrain/index.ts), [terrain/elevationGrid.ts](terrain/elevationGrid.ts), [terrain/surfaceQuery.ts](terrain/surfaceQuery.ts) | `elevation.bin` v1/v2 loader (`initElevation`), bilinear land/hi-res sampling (`getLandSurfaceY`), bridge deck & overpass elevation queries (`getSurfaceY`), and open-water tests |
| `textures/` | 36 | [textures/index.ts](textures/index.ts), [textures/cc0Loader.ts](textures/cc0Loader.ts), [textures/pbrMaterials.ts](textures/pbrMaterials.ts) | Runtime Poly Haven CC0 1K map loader (`CC0_PATHS`), procedural canvas PBR maps (asphalt, cobblestone, facades, roofs, signage, foliage), and wetness/night emissive shaders |
| `traffic/` | 42 | [traffic/index.ts](traffic/index.ts), [traffic/trafficManager.ts](traffic/trafficManager.ts), [traffic/roadGraph.ts](traffic/roadGraph.ts) | Lane-aware road graph, intersections & traffic signals, instanced vehicle pools (9 Dominican types), parked vehicles, driver/moto occupants, headway/obstacle avoidance, and police response |
| `types/` | 1 | [types/n8ao.d.ts](types/n8ao.d.ts) | TypeScript ambient module declaration for `n8ao` (`N8AOPass`, `N8AOConfiguration`) |
| `ui/` | 33 | [ui/index.ts](ui/index.ts), [ui/hudManager.ts](ui/hudManager.ts), [ui/navigationLabels.ts](ui/navigationLabels.ts) | Main HUD (`Hud`), rotatable canvas minimap, full-screen searchable city map, 3D projected navigation labels, studio environment drawer, landmark story cards, and world context menu |
| `vehicles/` | 17 | [vehicles/index.ts](vehicles/index.ts), [vehicles/vehicleController.ts](vehicles/vehicleController.ts), [vehicles/rapierSuspension.ts](vehicles/rapierSuspension.ts) | Player driving controller (`VehicleController`), `@dimforge/rapier3d-compat` WASM suspension rig, cockpit gauges & cameras, carjack state machine, collisions, and procedural engine/horn audio |
| `world/` | 57 | [world/index.ts](world/index.ts), [world/worldManager.ts](world/worldManager.ts), [world/worldTileBuilder.ts](world/worldTileBuilder.ts) | `400m x 400m` tile streaming (`R = 3`, `unloadR = 5`), binary tile & road-union decoding, building extrusion/clipping, terrain/road/landuse/prop meshing, spatial collision index, BVH, and seabirds |

---

## Web Worker Tile Decoding (`tileWorker`)

Binary `.bin` world tiles are parsed off the main thread so camera movement stays smooth:

- **Worker script** ([world/tileWorker.ts](world/tileWorker.ts)): Receives `{ id, buf }`, decodes the tile via `parseTileBinary(new Uint8Array(buf))` ([world/tileBinaryParser.ts](world/tileBinaryParser.ts)), and posts `{ id, tile }` back using zero-copy `Transferable` `ArrayBuffer` lists for road, building, and landuse coordinate arrays.
- **Worker pool client** ([world/tileWorkerClient.ts](world/tileWorkerClient.ts)): Maintains a round-robin pool of `POOL_SIZE = 2` module Web Workers (`decodeTileInWorker`) and automatically falls back to synchronous `parseTileBinary` if `Worker` is unavailable or fails to initialize.

---

## ESLint & Modularity Rules ([eslint.config.mjs](../eslint.config.mjs))

TypeScript modules under `src/**/*.ts` are checked with ESLint flat config (`@eslint/js` + `typescript-eslint`, `ecmaVersion: 2022`, browser + worker globals):

- **200-line file cap**: `"max-lines": ["error", { max: 200, skipBlankLines: true, skipComments: true }]` enforces small, single-responsibility files across every subsystem.
- **Unused variables warning**: `@typescript-eslint/no-unused-vars` warns on unused bindings unless prefixed with `_`.
- **Verification commands** (from repository root):

```powershell
npm run typecheck; npm run lint; npm run build
```
