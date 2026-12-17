# ADR-001: Three.js, Vite, and 400m Web-Worker Tile Streaming

## Status
Accepted

## Date
2026-12-17

## Context
> **In plain words:** Santo Domingo is a huge city with hundreds of thousands of buildings and tens of thousands of streets. If we tried to load the whole city into your browser at once, your computer would freeze. Instead, we cut the city into a checkerboard of small squares (tiles) and load only the squares around you in the background while you walk, drive, or fly.

RepDomWorld models a 1:1 metric scale (`1 world unit = 1 meter`) digital twin of Santo Domingo, Dominican Republic (`18.4° N–18.6° N`, `70.06° W to 69.76° W`). The `world/santo_domingo/` corpus spans a `79 × 56` tile bounds (`tile_range = [-42, 36, -36, 19]`, `400 m × 400 m` per tile) with `2,931` populated binary tiles containing:
- `527,537` nodes and `47,221` road polylines (`6,646` named streets)
- `661,715` building footprints (OpenStreetMap + Overture Maps `2026-11-18.0`)
- `39,872` POI nodes, `1,123` landuse polygons, and `43,987` interned strings in `strings.bin`

Key engineering constraints:
- **Zero-lag 60 FPS frame budget:** Decoding binary `.bin` tiles and building Three.js meshes must not stall the main render loop.
- **No unnecessary HTTP 404s:** Ocean and empty grid cells outside the `2,931` populated tiles must be skipped before calling `fetch()`.
- **Offline-capable local runtime:** Everything must run cleanly from local static assets via Vite or a local HTTP server without relying on external runtime game backends.
- **Strict modularity:** TypeScript source files under `src/` are capped at 200 non-blank, non-comment lines (`eslint.config.mjs`).

## Decision
Use **Three.js (`0.160.0`)** + **Vite (`^6.3.5`)** + **TypeScript (`^5.8.0`)** with a **400 m binary tile streaming architecture** backed by a dedicated **Web Worker pool**:
1. **Manifest-indexed tile lookup (`src/geo/geodata.ts`):** `GeoData.init()` loads `manifest.json` (`existingTiles` set of `2,931` keys) and `strings.bin` once at boot so `loadTile(tx, tz)` short-circuits non-existent ocean tiles with zero 404 requests.
2. **Off-thread binary parsing (`src/world/tileWorkerClient.ts`, `src/world/tileWorker.ts`):** A round-robin pool of 2 ES-module Web Workers decodes v1 `CWTL` (`0x4C545743`) binary tile payloads and transfers typed `Float32Array` buffers back with zero-copy `Transferable` ownership (falling back gracefully to main-thread `parseTileBinary()` if Workers are unavailable).
3. **Radius-based streaming & LOD (`src/world/worldManager.ts`):** `WorldManager` streams tiles within load radius `R = 3` around the active camera/player anchor (max `6` concurrent fetches), unloads tiles beyond `unloadR = 5` via `disposeGroup()`, and toggles `detailGroup` / `microDetailGroup` visibility by distance and aerial altitude.
4. **Shared `userData.keep = true` GPU resources:** Shared PBR materials and textures are marked `userData.keep = true` so tile unloading disposes per-tile `BufferGeometry` without leaking or breaking cached GPU textures.

## Alternatives Considered

### Load the entire city as a single static GLTF/JSON scene
- **Pros:** Simpler runtime loader with no tile boundaries or queue logic.
- **Cons:** Tens of megabytes of geometry and hundreds of thousands of footprints would exceed browser memory limits and cause multi-second stalls on boot.
- **Rejected:** Impossible to maintain 60 FPS or fast startup across `2,931` tiles.

### Parse binary tiles synchronously on the main thread
- **Pros:** No worker message passing or transferable buffer setup.
- **Cons:** Decoding dense urban tiles (`tile_*.bin` + `DataView` loops) alongside Three.js frame rendering causes visible frame spikes during driving and fast flight.
- **Rejected:** Offloading decoding to `tileWorker.ts` keeps `maxDt` smooth during streaming.

### Heavy full-stack game engine (Unity/Unreal WebGL export)
- **Pros:** Built-in editor and terrain streaming tools.
- **Cons:** Huge multi-hundred-MB WASM downloads, opaque asset formats, slower iteration, and poor integration with lightweight HTML/CSS accessibility HUDs and custom geospatial pipelines.
- **Rejected:** Three.js + Vite + TypeScript produces fast builds, direct WebGL/GLSL control, and crisp native DOM UI overlays.

## Consequences
- **Positive:** Smooth 60 FPS city streaming across all 16 Santo Domingo neighborhoods with zero ocean 404s, fast boot (`minInitialTiles = 4`), and clean memory reclamation when moving across the city.
- **Positive:** Strict Vite ES worker bundling (`worker: { format: "es" }`) works identically in `npm run dev` and production `npm run build` (`dist/`).
- **Trade-off:** Cross-tile features (adjacent building collision overlap, prop pruning near tile borders, and street snapping) require explicit multi-tile spatial structures (`SpatialCollisionIndex`, `pruneAdjacentTilePropsAgainstNewTile`).
- **Trade-off:** Developers must maintain `manifest.json`'s `existingTiles` list whenever regenerating tiles in `world/santo_domingo/`.
