# ADR-002: EGM2008 Graded Terrain and Pre-Baked Road Unions

## Status
Accepted

## Date
2026-12-17

## Context
> **In plain words:** Real cities are not flat pancakes, and real intersections are not simple straight strips stacked on top of each other. If roads overlap blindly, the ground flickers and cars bump over fake steps. So we built a real height map of Santo Domingo's hills and waterfront, carved smooth beds for the streets, and pre-glued intersections together offline before the game even starts.

Early iterations of RepDomWorld used a flat ground plane and per-segment road ribbons extruded independently at runtime:
- **Coastal and hillside distortion:** Without a real Digital Elevation Model (DEM), hills in Gazcue, Ciudad Nueva, and the Ozama river bluffs were flat, and ground meshes overlapped the Río Ozama and Caribbean Sea.
- **Noisy DEM artifacts along streets:** Raw 30 m satellite DEMs include building rooftops/tree canopy bias and stair-step across narrow streets, causing tilted roads and floating curbs.
- **Z-fighting at intersections:** Overlapping road quads at T-junctions and plazas flickered (`z-fighting`), while runtime `polygon-clipping` + `earcut` triangulation across thousands of segments was too expensive to run on every tile load in the browser.

## Decision
Adopt a two-part offline geospatial conditioning pipeline paired with lightweight runtime binary loaders:
1. **EGM2008 Bare-Earth + Civil-Graded `elevation.bin` (`tools/terrain/build_graded_world.py`, `src/terrain/elevationGrid.ts`):**
   - Generate `world/santo_domingo/elevation.bin` (binary magic `0x4D454452`, version `2`) referenced to the **EGM2008** vertical datum (`WATER_Y = 0.0`) from **Copernicus DEM GLO-30** bare-earth filtering plus hydrographic breaklines.
   - Store both a city-wide `1024 × 736` base grid (`x: [-16800, 14800]`, `z: [-14400, 8000]`) and a `2.0 m/cell` high-resolution urban core grid (`1300 × 1100` over `x: [200, 2800]`, `z: [-1600, 600]`) with flat road-bed carving, port terraces, and extracted retaining walls/steps (`world/santo_domingo/egm_features.json`).
   - Blend seamlessly between the global and hi-res grids at runtime (`getLandSurfaceY()`), while `buildTileTerrain()` (`src/world/terrainMesh.ts`) adapts mesh subdivision (`96`, `64`, `48`, or `32` segments per 400 m tile).
2. **Pre-Baked Binary Road Unions (`scripts/bakeRoadPolygons.mjs`, `src/world/roadUnionLoader.ts`, `src/world/roadUnionMesh.ts`):**
   - Offline Node script unions per-tile asphalt and cobblestone road capsules using `polygon-clipping` and triangulates clean non-overlapping polygons with `earcut`, writing `2,802` binary `ru_<tx>_<tz>.bin` files (`0x55524452`, version `1`) plus `road_unions/index.json`.
   - At runtime, `WorldManager.pump()` fetches `ru_<tx>_<tz>.bin` alongside `tile_<tx>_<tz>.bin` and drapes vertices onto `getLandSurfaceY()` with shoulder skirts, falling back to runtime ribbon/junction meshes when no pre-baked union exists.
3. **BVH Walkable Surface Acceleration (`src/world/bvhSetup.ts`, `src/bridges/index.ts`):**
   - Bridge decks (`buildOzamaBridges`), overpasses, steps, port aprons, and road surfaces are indexed with `three-mesh-bvh` for fast, accurate vertical surface queries (`sampleWalkSurfaceY`).

## Alternatives Considered

### Flat `y = 0` terrain with runtime height offsets
- **Pros:** Zero DEM preprocessing or terrain shader/grid sampling.
- **Cons:** Destroys Santo Domingo's real topography (Zona Colonial plateau vs. Don Diego port apron, Río Ozama embankments, Malecón cliffs) and makes bridges/underpasses unrealistic.
- **Rejected:** Real 1:1 relief is core to RepDomWorld's authenticity.

### Run `polygon-clipping` and `earcut` dynamically in the browser per tile
- **Pros:** No pre-baked `road_unions/*.bin` files in `world/`.
- **Cons:** Polygon boolean unions on dense street grids take tens to hundreds of milliseconds per tile, causing severe main-thread stutters when streaming tiles at driving speed.
- **Rejected:** Baking unions once offline shrinks runtime cost to a fast typed-array read.

### Raw ungraded Copernicus DEM without bare-earth filtering or road carving
- **Pros:** Fewer offline Python steps.
- **Cons:** Canopy/building bias in 30 m DEMs produces bumpy, laterally tilted roads and sunken waterfront aprons.
- **Rejected:** Civil road-bed grading and port terrace stamping are essential for clean street rendering and Rapier vehicle suspension stability.

## Consequences
- **Positive:** Smooth, z-fighting-free street intersections and realistic Santo Domingo elevation transitions from the Río Ozama waterfront up into the Zona Colonial plateau and outer sectors.
- **Positive:** Fast O(1) bilinear elevation sampling in `src/terrain/elevationGrid.ts` and instant typed-array road mesh construction in `src/world/roadUnionMesh.ts`.
- **Trade-off:** Any updates to OSM road widths, `BRIDGE_EXCLUSIONS`, or DEM grading require re-running `tools/terrain/build_graded_world.py` and `scripts/bakeRoadPolygons.mjs` to keep `elevation.bin`, `egm_features.json`, and `road_unions/` synchronized.
