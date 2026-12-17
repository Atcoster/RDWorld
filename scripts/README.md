# Offline World Pipeline Scripts (`scripts/`)

This folder holds Node.js (`.mjs`) scripts that process the `world/santo_domingo/` dataset and download CC0 ground textures.

In plain terms: before the browser game loads Santo Domingo, these scripts smooth road elevations in the terrain grid, merge road intersections into clean meshes, verify bridge widths from OpenStreetMap, trim buildings that overlap roads, and fetch CC0 textures.

> **Runtime requirement:** These scripts import TypeScript modules from `../src/` directly (such as `src/world/tileBinaryParser.ts` and `src/geo/zonaColonialOverrides.ts`), so run them with a Node.js version that supports native TypeScript type-stripping (Node 22.6+ / Node 24+). Run all commands from the **repository root**.

---

## Shared Library: `scripts/lib/worldData.mjs`

Helper module ([lib/worldData.mjs](lib/worldData.mjs)) shared across the pipeline scripts:

- `WORLD_DIR`: Resolves to `world/santo_domingo`.
- `loadStrings()`, `loadJsonIfExists()`, `listTileFiles()`, `readTileFile()`: Reads `strings.bin`, JSON overlays, and `tile_<tx>_<tz>.bin` files via `parseTileBinary`.
- `isOpenWaterChannel(x, z, bankMargin)`: Checks whether a world coordinate lies south of the Caribbean coastline or inside `OZAMA_CHANNEL_POLYGON`.
- `readElevationBin(filePath)` / `writeElevationBinV2(filePath, dem)` / `sampleDemLandY(dem, x, z)`: Reads and writes `RDEM` v1/v2 `elevation.bin` heightfields and performs bilinear land sampling with smooth hi-res edge blending.

---

## Pipeline Scripts

### 1. `scripts/flattenRoadsElevation.mjs` — Road Elevation Grading
- **Purpose:** Smooths road centerlines longitudinally (`±9 m` window) and stamps flat cross-sections with cosine-blended shoulders into `elevation.bin`, while masking out open water channels.
- **CLI:** `node scripts/flattenRoadsElevation.mjs`
- **Inputs:**
  - `world/santo_domingo/elevation.bin` (automatically backed up to `elevation.raw.bak.bin` on first run if absent)
  - `world/santo_domingo/tile_*.bin`, `strings.bin`, `verified_overlays.json`, `egm_features.json`
- **Outputs:** Overwrites `world/santo_domingo/elevation.bin` in `RDEM` v2 format (base global grid + `2.5 m` urban hi-res grid over `-2400..3200` X, `-2600..800` Z) and logs cross-slope RMS before/after metrics.

### 2. `scripts/bakeRoadPolygons.mjs` — Road Union Mesh Baking
- **Purpose:** Converts road polylines into clean, non-overlapping per-tile asphalt and cobblestone polygons (`polygon-clipping`), separates Zona Colonial cobblestone streets, triangulates with `earcut` + Rivara longest-edge bisection so triangles hug terrain slopes, and extracts exterior curb segments.
- **CLI:** `node scripts/bakeRoadPolygons.mjs`
- **Inputs:** `world/santo_domingo/tile_*.bin`, `strings.bin`, `verified_overlays.json`, `egm_features.json`, and `BRIDGE_EXCLUSIONS` from `src/geo/bridgeExclusions.ts`.
- **Outputs:**
  - `world/santo_domingo/road_unions/ru_<tx>_<tz>.bin` (`RDRU` v1 binary mesh files)
  - `world/santo_domingo/road_unions/index.json` (tile manifest listing all baked union keys)

### 3. `scripts/enrichBridgesAndWidths.mjs` — OSM Bridge & Width Enrichment
- **Purpose:** Queries the live OpenStreetMap v0.6 API (`/api/0.6/ways`) for bridge and arterial ways in central Santo Domingo (`-5000..5000` X, `-5000..1500` Z), chains contiguous true motorway/trunk/primary/secondary bridge segments into curved overpasses (`osm_elevado_*`), and derives lane-based road width overrides.
- **CLI:** `node scripts/enrichBridgesAndWidths.mjs` *(requires internet access to `api.openstreetmap.org`)*
- **Inputs:** `world/santo_domingo/tile_*.bin`, `strings.bin`, `egm_features.json` (backed up to `egm_features.raw.bak.json`), `verified_overlays.json` (backed up to `verified_overlays.raw.bak.json`).
- **Outputs:** Updates `world/santo_domingo/egm_features.json` (`overpasses` and `verifiedBridgeWayIds`) and `world/santo_domingo/verified_overlays.json` (`roadOverrides.byId`).

### 4. `scripts/cleanBuildingFootprints.mjs` — Building-vs-Road Clearance
- **Purpose:** Indexes Ozama bridge OBBs (`BRIDGE_EXCLUSIONS`), elevated overpass corridors, and ground roads (with `+0.55 m` curb margin), then runs `polygon-clipping.difference()` against building footprints (excluding `HERO_BUILDING_OVERRIDES` and already suppressed IDs). Buildings reduced below `14.0 m²` or `25%` of original area are suppressed; partially overlapping ones are clipped.
- **CLI:** `node scripts/cleanBuildingFootprints.mjs`
- **Inputs:** `world/santo_domingo/tile_*.bin`, `strings.bin`, `verified_overlays.json`, `egm_features.json`.
- **Outputs:** `world/santo_domingo/cleaned_buildings.json` (`{ version: 1, suppressedIds, clippedByTile }`).

### 5. `scripts/fetchCc0Textures.mjs` — Poly Haven CC0 Texture Downloader
- **Purpose:** Queries `api.polyhaven.com/files/<asset>` and downloads missing 1K JPG PBR maps (skipping files already present and `> 20 KB`):
  - `asphalt_03` -> `asphalt_03_rough_1k.jpg`
  - `concrete_pavers_02` (fallback `concrete_floor_02`) -> `sidewalk_cc0_{diff,nor_gl,rough}_1k.jpg`
  - `cobblestone_floor_08` (fallback `cobblestone_05`) -> `cobble_cc0_{diff,nor_gl,rough}_1k.jpg`
- **CLI:** `node scripts/fetchCc0Textures.mjs` *(requires internet access to `api.polyhaven.com`)*
- **Inputs:** Poly Haven public API.
- **Outputs:** JPG textures under `assets/textures/cc0/`.

### 6. `scripts/auditWorldQuality.mjs` — Offline Data Quality Gate
- **Purpose:** Validates all generated world artifacts before shipping:
  1. `elevation.bin` v2 header, finite-value check (`0` NaNs), and sample sanity against `elevation.raw.bak.bin`.
  2. Every `ru_<tx>_<tz>.bin` listed in `road_unions/index.json` parses cleanly with finite coordinates and total size `< 120 MB`.
  3. `egm_features.json` contains `>= 5` valid overpasses (none `< 120 m`) and `verifiedBridgeWayIds`.
  4. `cleaned_buildings.json` exists, is `< 40 MB`, and exposes `suppressedIds` and `clippedByTile`.
  5. All 9 required asphalt, sidewalk, and cobble CC0 1K JPGs exist in `assets/textures/cc0/` (`> 20 KB` each).
- **CLI:** `node scripts/auditWorldQuality.mjs` (exits non-zero on failure).

---

## Typical End-to-End Pipeline Order

```powershell
node scripts/enrichBridgesAndWidths.mjs
node scripts/flattenRoadsElevation.mjs
node scripts/bakeRoadPolygons.mjs
node scripts/cleanBuildingFootprints.mjs
node scripts/fetchCc0Textures.mjs
node scripts/auditWorldQuality.mjs
```
