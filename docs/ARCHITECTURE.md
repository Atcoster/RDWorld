# RepDomWorld — System Architecture

> **In plain words:** Think of RepDomWorld as a miniature, living copy of Santo Domingo running right inside your web browser. At the bottom is real map and height data cut into 2,931 square city blocks (tiles). While you walk, drive, or fly, background helpers unpack only the squares near you, drape streets and buildings over real hills and bridges, run simulated cars, boats, and people on top, and paint tropical sunlight and rain through a graphics pipeline.

---

## 1. High-Level System Overview

```mermaid
flowchart TD
  subgraph Offline["Offline Data & Asset Pipeline"]
    OSM["OSM & Overture Maps Data"] --> WorldPy["tools/build_2026_world.py"]
    DEM["Copernicus DEM GLO-30"] --> TerrainPy["tools/terrain/build_graded_world.py"]
    WorldPy --> Corpus["world/santo_domingo/ (2,931 tiles)"]
    TerrainPy --> ElevBin["elevation.bin + egm_features.json"]
    Corpus --> RoadBake["scripts/bakeRoadPolygons.mjs"]
    RoadBake --> RoadUnions["road_unions/ (2,802 tiles)"]
    Blender["tools/blender_assets/build_all.py"] --> Assets["assets/ (CC0 GLBs & Textures)"]
  end

  subgraph Runtime["Browser Runtime (Vite + TypeScript + Three.js)"]
    Entry["src/main.ts -> bootApp()"] --> Geo["GeoData & Elevation Grid"]
    Geo --> Workers["Web Worker Pool (tileWorker.ts)"]
    Workers --> WorldMgr["WorldManager (400m Streaming & LOD)"]
    Assets --> WorldMgr
    ElevBin --> WorldMgr
    RoadUnions --> WorldMgr

    WorldMgr --> Bridges["Bridges & Landmarks + BVH"]
    WorldMgr --> TrafficSim["Traffic RoadGraph & Vehicles (Rapier3D)"]
    WorldMgr --> PedSim["PedestrianManager & Player"]
    WorldMgr --> Maritime["MaritimeManager (Ozama & Sea)"]
    Env["EnvironmentManager (Sky, Ocean, Weather)"] --> Post["PostProcessPipeline (n8ao + Bloom + Grade)"]
    Bridges --> Post
    TrafficSim --> Post
    PedSim --> Post
    Maritime --> Post
    UI["HUD, Minimap, Full Map & Studio"] --> Frame["startAppFrameLoop()"]
    Frame --> Post
  end
```

---

## 2. World Coordinate System & Geospatial Corpus

All subsystems share a single metric projection centered in Gazcue (`src/geo/projection.ts`):

- **Origin (`ORIGIN`):** `18.47° N`, `69.9° W` (`lat: 18.47, lon: -69.9`)
- **Metric Scale:** `1 Three.js world unit = 1 meter` (`KY = 110540.0 m/deg`, `KX = KY * cos(18.47°) ≈ 104846.05 m/deg`)
- **Axes:** `+X` = East, `-Z` = North, `+Z` = South, `+Y` = Up (`WATER_Y = 0.0`)
- **Tile Grid (`world/santo_domingo/manifest.json`):** `400 m × 400 m` tiles across `tile_range = [-42, 36, -36, 19]` (`79 × 56` grid bounds), with `2,931` populated binary v1 `.bin` tiles (`tile_*.bin`), `47,221` roads (`6,646` named streets), `661,715` buildings (OSM + Overture Maps `2026-11-18.0`), `39,872` POIs, `1,123` landuse polygons, and `43,987` interned UTF-8 strings in `strings.bin`.
- **Curated Geography (`src/geo/`):** `15` iconic landmarks (`src/geo/landmarks.ts`) and `16` neighborhoods (`src/geo/neighborhoodLookup.ts`) with polygon containment and nearest-center fallback, plus coastline, Río Ozama channel polygons, bridge exclusions, waterfront structures, and Zona Colonial road overrides.

---

## 3. Runtime Boot Sequence & Frame Loop

Startup is orchestrated by `src/main.ts` -> `bootApp()` (`src/app/bootApp.ts`):

1. **DOM & WebGL2 Setup:** Queries HUD/canvas DOM elements (`src/app/domRefs.ts`), parses URL query parameters (`?landmark=`, `?time=`, `?weather=`, `?drive=1`, `?view=top`/`?satellite=1`, `?autotest=1`), and creates the `THREE.WebGLRenderer` (capped at `devicePixelRatio <= 2`) plus a `THREE.PerspectiveCamera(62, aspect, 0.35, 6000)`.
2. **Manifest & Elevation Load:** `GeoData.init()` (`src/geo/geodata.ts`) fetches `manifest.json` (`existingTiles` set) and `strings.bin`. `initElevation()` (`src/terrain/elevationGrid.ts`) loads `world/santo_domingo/elevation.bin` (v2 EGM2008 global + hi-res urban grids).
3. **Environment & Post-Processing:** Constructs `EnvironmentManager` (`src/environment/environmentManager.ts`) and `PostProcessPipeline` (`src/environment/postProcessing.ts`), applying any initial `?time=` or `?weather=` parameters.
4. **BVH, World & Maritime Initialization:** Calls `initBvhAcceleration()` (`src/world/bvhSetup.ts`), constructs `WorldManager` (`src/world/worldManager.ts`), registers `buildOzamaBridges()` (`src/bridges/index.ts`) as a BVH-indexed walkable surface, and asynchronously initializes `MaritimeManager` (`src/maritime/maritimeManager.ts`).
5. **Player & Simulation Subsystems:** Resolves spawn target (`src/app/spawnTravel.ts`, restoring valid non-water `localStorage` coordinates or defaulting to `catedral_primada`), primes initial tiles around the player, then creates `Traffic`, `PedestrianManager`, `VehicleController`, `NavigationLabels`, `Hud`, `WalkControlsBar`, `AmbientWildlifeManager`, and `AmbientAudioManager`.
6. **Input, Debug API & Loop:** Binds `SatelliteController`, `GuidedFlightController`, `LandmarkCardController`, `ExperienceBarController`, global hotkeys (`src/app/hotkeys.ts`), and `window.__rdw` (`src/app/debugApi.ts`), then enters `startAppFrameLoop()` (`src/app/frameLoop.ts`).

### Per-Frame Execution (`startAppFrameLoop`)
1. Clamp `dt <= 0.05s` and read `env.getState()`.
2. Update initial loading progress until `minInitialTiles = 4` tiles load (or fallback timeout).
3. Step active locomotion (`VehicleController` if driving/carjacking, else `Player` in walking mode with traffic separation).
4. Determine tile streaming anchor (`GuidedFlightController`, `SatelliteController`, or `Player` position) and call `world.update()` + `world.pump()`.
5. Update `EnvironmentManager`, `PostProcessPipeline`, `MaritimeManager`, `Traffic`, `PedestrianManager`, `AmbientWildlifeManager`, `AmbientAudioManager`, `NavigationLabels`, and `Hud`.
6. Auto-save player coordinates to `localStorage` on movement/visibility change/unload (`src/app/playerPersistence.ts`).

---

## 4. Tile Streaming & Web Worker Pipeline

```mermaid
flowchart LR
  Update["WorldManager.update(x, z)"] --> Queue["Sorted Radius Queue (R = 3)"]
  Queue --> Pump["WorldManager.pump() (maxConcurrent = 6)"]
  Pump --> GeoFetch["GeoData.loadTile() checks existingTiles"]
  Pump --> UnionFetch["loadRoadUnion() checks road_unions/index.json"]
  GeoFetch --> Worker["tileWorkerClient.ts -> Pool of 2 tileWorker.ts"]
  Worker --> Transfer["Zero-copy Transferable Float32Arrays"]
  Transfer --> Build["buildWorldTile()"]
  UnionFetch --> Build
  Build --> Coll["SpatialCollisionIndex + 64m Cell Grid"]
  Update --> Unload["Unload tiles > unloadR (5) via disposeGroup()"]
```

- **Zero 404 Fetching:** Both `GeoData.loadTile()` and `loadRoadUnion()` check `manifest.json` (`existingTiles`) and `road_unions/index.json` (`2,802` tiles) before issuing network requests.
- **Background Decoding (`src/world/tileWorkerClient.ts`, `src/world/tileWorker.ts`):** A round-robin pool of 2 ES-module Web Workers runs `parseTileBinary()` (`src/world/tileBinaryParser.ts`) on `CWTL` (`0x4C545743`) tiles and transfers vertex typed arrays back without copying.
- **LOD & Memory Hygiene (`src/world/worldManager.ts`, `src/world/tileDispose.ts`):** Each tile separates structural geometry (`group`), mid-distance detail (`detailGroup`), and close micro-props (`microDetailGroup`). Shared materials and textures carry `userData.keep = true`, so `disposeGroup()` frees only per-tile `BufferGeometry` buffers when unloading beyond `unloadR = 5`.
- **Cross-Tile Collision (`src/world/spatialIndex.ts`):** Building footprints and Parque Colón obstacles populate a 64 m spatial hash grid (`globalColl`) plus `SpatialCollisionIndex`, while `pruneAdjacentTilePropsAgainstNewTile()` prevents props from clipping across tile borders.

---

## 5. Terrain, Bridges, Roads & Buildings

- **EGM2008 Graded Terrain (`src/terrain/elevationGrid.ts`, `src/world/terrainMesh.ts`):** `elevation.bin` (v2, magic `0x4D454452`) stores a city-wide `1024 × 736` base grid and a `2.0 m/cell` high-resolution core grid (`1300 × 1100` over `x: [200, 2800]`, `z: [-1600, 600]`). `buildTileTerrain()` generates adaptive grid resolution (`96`, `64`, `48`, or `32` segments per tile) blended with optional satellite imagery (`src/world/satelliteImagery.ts` — Esri World Imagery or EOX Sentinel-2).
- **Pre-Baked Road Unions & Fallback Ribbons (`src/world/roadUnionLoader.ts`, `src/world/roadUnionMesh.ts`, `src/world/roadGeometry.ts`):** When a pre-baked `ru_<tx>_<tz>.bin` (`0x55524452`) exists, asphalt and cobblestone surfaces plus vertical shoulder skirts drape directly onto `getLandSurfaceY()`; otherwise `roadGeometry.ts` builds mitered ribbons, junction caps, lane markings, sidewalks, and curbs. Zona Colonial narrow heritage streets and cobblestone surfaces come from `src/geo/zonaColonialOverrides.ts` and `verified_overlays.json`.
- **Bridges, Overpasses & Steps (`src/bridges/`, `src/world/egmStepsWalls.ts`, `src/world/portAprons.ts`, `src/world/caamanoCorridor.ts`):** `buildOzamaBridges()` constructs major Ozama crossings and floating pontoon spans; `egm_features.json` supplies urban overpasses, retaining walls, steps, and Don Diego port aprons. All walkable decks receive `three-mesh-bvh` acceleration (`ensureGroupBoundsTree`).
- **Buildings & Landmarks (`src/world/buildingBuilder.ts`, `src/world/buildingExtrude.ts`, `src/landmarks/`):** OSM/Overture footprints extrude into batched style meshes with deterministic floor heights when height tags are missing, storefront signage (`buildingStorefronts.ts`), and rooftop props (`tinaco`, AC units). `LandmarkManager` (`src/landmarks/landmarkManager.ts`) streams `15` CC0 hero GLB landmarks and suppresses overlapping OSM footprints within each landmark's `exclusionRadius`.

---

## 6. Traffic, Vehicles, Pedestrians & Maritime Simulation

- **Traffic & Road Graph (`src/traffic/`):** `Traffic` builds a directed `RoadGraph` (`roadGraphBuilder.ts`) from streamed road segments, enforces right-hand driving, intersection `SignalSystem` cycles, car-following headway, Zona Colonial heavy-vehicle restrictions, police/AMET incident dispatch (`policeAndAmet.ts`), and instanced rendering across `9` CC0 Dominican vehicle types (`sedan`, `suv`, `pickup`, `taxi`, `guagua`, `bus`, `truck`, `motoconcho`, `police`).
- **Drivable Vehicles & Rapier3D Suspension (`src/vehicles/`):** `VehicleController` lets the player summon (`V`) or enter/exit (`F`/`E`) nearby vehicles. `vehiclePhysics.ts` simulates gear shifting, torque, boost, handbrake drifting, and wet-road slip, while `rapierSuspension.ts` runs an async `@dimforge/rapier3d-compat` rigid-body 4-corner spring-damper chassis simulation (with automatic kinematic fallback).
- **Pedestrians & Player (`src/pedestrians/`, `src/player/`):** `PedestrianManager` populates sidewalks, crosswalks, plazas, bus stops, and tourist seating using `8` rigged CC0 Dominican character GLBs (`player_dr.glb` + `ped_*.glb`) plus instanced contact shadows and procedural outfits. `Player` supports 1st/3rd-person cameras, 4 speed tiers, coyote-time jumping, click-to-walk, and sidewalk `Path-Assist`.
- **Maritime & Wildlife (`src/maritime/`, `src/world/ambientWildlife.ts`, `src/audio/ambientAudio.ts`):** `MaritimeManager` places moored vessels, buoys, port cranes, and moving river/sea traffic along `MARITIME_ROUTES`, complemented by ambient birds/wildlife and synthesized environmental Web Audio.

---

## 7. Atmosphere, Shaders, Post-Processing & UI

- **Sky, Sun, Ocean & Rain (`src/environment/`):** `EnvironmentManager` coordinates dynamic Caribbean sky domes (`skyShaders.ts`), directional sun/moon texel-snapped PCFSoft shadows (`lightingShadows.ts`), PMREM HDR environment maps with sunset sky blending (`pmremEnv.ts`), multi-band Gerstner wave ocean/river shaders (`waterShader.ts`, `oceanWater.ts`, `ozamaRiver.ts`), and rain/lightning particles (`weatherSystem.ts`).
- **Procedural Materials & Facade Shaders (`src/textures/`):** `src/textures/` generates `<canvas>` PBR maps (diffuse, Sobel normal, roughness), storefront sign atlases, and `onBeforeCompile` GLSL shaders for `fwidth`-antialiased window mullions, blinds, night emissive rooms (`proceduralFacadeShader.ts`), and macro noise / rain wetness Fresnel sheen (`macroBreakup.ts`).
- **Post-Processing (`src/environment/postProcessing.ts`):** Runs an `EffectComposer` pipeline (`HalfFloatType` MSAA render target when WebGL2 supports it) with `RenderPass` -> `N8AOPass` (`n8ao`) -> `UnrealBloomPass` (adaptive day/golden-hour/night thresholds) -> `OutputPass` -> `CINEMATIC_GRADE_SHADER` (sun veil, vignette, vibrance, sharpening).
- **UI & Camera Modes (`src/ui/`, `src/app/`):** Bilingual ES/EN interface (`src/ui/i18n.ts`) with a location plate, 3-mode experience selector (Walking, Explore 3D orbital camera, 10-stop Guided Flight), GPS minimap, full-city searchable fast-travel map (`M`), Studio environment/telemetry drawer (`Tab`), landmark story cards, and decluttered 3D labels (`L`).

---

## 8. Offline Data, Asset & Quality Pipeline

- **Geospatial & DEM Builders (`tools/`):** `tools/build_2026_world.py` fuses OSM + Overture Maps `2026-11-18.0` into `world/santo_domingo/`; `tools/terrain/build_graded_world.py` (and `tools/build_egm_world.py`) builds EGM2008 `elevation.bin` + `egm_features.json`; `tools/audit/` validates OSM overlays and neighborhood audits.
- **Node Mesh Conditioning (`scripts/`):** `scripts/bakeRoadPolygons.mjs` generates `road_unions/ru_*.bin`; `scripts/cleanBuildingFootprints.mjs`, `scripts/enrichBridgesAndWidths.mjs`, `scripts/flattenRoadsElevation.mjs`, `scripts/fetchCc0Textures.mjs`, and `scripts/auditWorldQuality.mjs` refine geometries, textures, and QA checks.
- **Blender 5.2 Asset Pipeline (`tools/blender_assets/`):** `build_all.py` deterministically builds `66` CC0 GLBs (plus `tools/make_character.py` for `casual_male.glb`), validated by `validate_glbs.py`.

---

## Related Documentation

- [Documentation Index](README.md)
- [Project Overview & Quick Start](../README.md)
- [ADR-001: Three.js, Vite & 400m Tile Streaming](decisions/ADR-001-threejs-vite-tile-streaming.md)
- [ADR-002: EGM2008 Graded Terrain & Road Unions](decisions/ADR-002-egm2008-graded-terrain-and-road-unions.md)
- [ADR-003: Procedural CC0 Blender Assets & Shaders](decisions/ADR-003-procedural-cc0-blender-assets-and-shaders.md)
- [ADR-004: Client-Only Security & Local Persistence](decisions/ADR-004-client-only-security-and-local-persistence.md)
- [Runtime Source Index](../src/README.md)
