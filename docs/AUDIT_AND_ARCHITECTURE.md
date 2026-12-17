# RepDomWorld — Phase 1 Technical Audit & Target Architecture

> Workspace: Repository root (`RepDomWorld`)  
> Engine: Three.js r160 (ES Modules, zero bundler, offline local HTTP via `serve.py`)  
> Geospatial Corpus: Santo Domingo, Dominican Republic (`world/santo_domingo/`, 2,931 binary OSM tiles)

---

## 1. Phase 1 Codebase Audit (Baseline State)

Before the architectural upgrade, RepDomWorld consisted of 7 compact ES modules in `src/`, a static `index.html`, a Python `no-store` server (`serve.py`), and a pre-extracted binary OpenStreetMap tile corpus in `world/santo_domingo/`.

### 1.1 Binary Tile Format & Geospatial Corpus
Verified directly against `src/geodata.js` and `world/santo_domingo/manifest.json`:

- **Projection Origin:** `lat0 = 18.47`, `lon0 = -69.9` (Gazcue / central Santo Domingo).
- **Scale:** 1 real meter = 1 Three.js world unit (`KY = 110540.0 m/deg`, `KX = KY * cos(18.47°) ≈ 104846.0476 m/deg`).
- **Axis Convention:** `+X` = East, `-Z` = North, `+Z` = South, `+Y` = Up.
  - `x = (lon - lon0) * KX`
  - `z = (lat0 - lat) * KY`
- **Tile Grid:** `tile_size = 400.0m`, `tile_range = [-42, 36, -36, 19]` (`79 × 56` grid bounds, spanning `~31.6 km` E-W by `~22.4 km` N-S; 2,931 populated `.bin` tiles totaling `7.97 MB`).
- **Binary Tile Header (v1):** Magic `0x4C545743` (`"CWTL"`), version `1`, `(tx, tz)`, `(ts, lat0, lon0)`, counts `(nRoads, nBld, nPoi, nLu)`. Coordinates inside each tile are stored relative to `(tx * ts, tz * ts)`.
- **String Table (`strings.bin`, 485 KB):** 22,270 interned UTF-8 strings including 6,646 named streets, real building names (Catedral Primada, Alcázar de Colón, Palacio Nacional, Teatro Nacional, Faro a Colón, BlueMall, Ágora Mall, Acrópolis Center), and official OSM `place=neighbourhood` nodes.

### 1.2 Baseline Bugs & Architectural Gaps Identified

| # | Severity | File & Location | Issue Found | Resolution Owner |
|---|---|---|---|---|
| **B1** | **High** | `src/world.js:155-168` | `nearestStreetName(x, z, maxD)` compared raw tile-local `rd.pts[i], rd.pts[i+1]` against world `(x, z)` **without adding `rec.ox` / `rec.oz`**, causing street names to break everywhere outside tile `(0, 0)`. | `@world-builder` |
| **B2** | **High** | `src/world.js:146-153` | `collCells(cx, cz)` returned only the **first** tile whose 64m hash grid contained key `cx,cz`, dropping building collisions for overlapping footprints along tile borders. | `@world-builder` |
| **B3** | **Medium** | `src/world.js:450-464` | `buildPOIs()` rendered 16,250 POI nodes as floating yellow square `THREE.Points` dots (`size: 2.2`), cluttering every street view while discarding POI names/tags. | `@world-builder` + `@ui-integration` |
| **B4** | **Medium** | `src/player.js:6` | `CHAR_URLS` prioritized `./assets/Soldier.glb` (a Mixamo sci-fi armored soldier with redistribution risk) and lacked camera-vs-building anti-clipping, vehicle-entry state, or teleportation. | `@pedestrians-player` |
| **B5** | **Medium** | `src/traffic.js:63-181` | Vehicles ran on isolated road polylines without a connected intersection graph, teleported at polyline ends, had no traffic signals, no car-following/braking, only 1 box-car mesh, and were non-drivable. | `@traffic-vehicles` |
| **B6** | **Medium** | `src/textures.js` & `src/world.js` | Single flat 128×128 `MeshLambertMaterial` facade set applied uniformly across the entire city (no PBR normal/roughness maps, no neighborhood architectural identity, no roof parapets or Dominican rooftop props). | `@pbr-environment` + `@world-builder` |
| **B7** | **Medium** | `src/main.js:40-90, 156` | Static midday sky, flat green ground plane covering the Caribbean Sea south of the Malecón, no dynamic time-of-day or tropical weather, and default spawn near arbitrary `(0, 0)` instead of iconic Zona Colonial. | `@pbr-environment` + `@ui-integration` |
| **B8** | **Low** | `src/hud.js:4-46` | Duplicated WGS84 projection constants (`KY`/`kx`), monochrome monospace debug text, no neighborhood indicator, no fast-travel map, no environment controls, and no driving instrumentation. | `@gis-architect` + `@ui-integration` |

---

## 2. Verified vs. Estimated Data Transparency Table

Every spatial coordinate and architectural dimension in `src/geo_santo_domingo.js` has been audited directly against `world/santo_domingo/tile_*.bin` and `strings.bin`.

### 2.1 Iconic Landmarks (15 Total — All Verified Inside `tile_range [-42..36, -36..19]`)

| Landmark ID | Display Name | WGS84 `(lat, lon)` | World `(x, z)` m | Tile `(tx, tz)` | GLB Asset | Provenance |
|---|---|---|---|---|---|---|
| `zona_colonial` | Zona Colonial (Calle El Conde) | `18.472850, -69.885600` | `(1509.8, -315.0)` | `(3, -1)` | Area / OSM district | `verified_osm` (OSM place + Calle El Conde) |
| `catedral_primada` | Catedral Primada de América | `18.472967, -69.883991` | `(1678.5, -328.0)` | `(4, -1)` | `catedral_primada.glb` | `verified_osm` (named `building=cathedral`) |
| `parque_colon` | Parque Colón | `18.473505, -69.884003` | `(1677.2, -387.4)` | `(4, -1)` | Area / OSM park | `verified_osm` (Cristóbal Colón POI + park LU) |
| `alcazar_de_colon` | Alcázar de Colón | `18.477459, -69.882740` | `(1809.6, -824.5)` | `(4, -3)` | `alcazar_de_colon.glb` | `verified_osm` (named OSM building) |
| `fortaleza_ozama` | Fortaleza Ozama (Torre del Homenaje) | `18.473132, -69.881683` | `(1920.5, -346.2)` | `(4, -1)` | `fortaleza_ozama.glb` | `verified_osm` (keep footprint beside El Polvorín) |
| `malecon` | Malecón (Obelisco Macho) | `18.464603, -69.893899` | `(639.7, 596.6)` | `(1, 1)` | `malecon_obelisco.glb` | `verified_osm` (`man_made=obelisk` POI) |
| `faro_a_colon` | Faro a Colón | `18.478581, -69.867940` | `(3361.4, -948.5)` | `(8, -3)` | `faro_a_colon.glb` | `verified_osm` (208m×63.6m OSM footprint) |
| `palacio_nacional` | Palacio Nacional | `18.474580, -69.897822` | `(228.4, -506.3)` | `(0, -2)` | `palacio_nacional.glb` | `verified_osm` (119.6m×91m OSM footprint) |
| `plaza_de_la_cultura` | Plaza de la Cultura Juan Pablo Duarte | `18.471350, -69.909450` | `(-990.8, -149.2)` | `(-3, -1)` | Area / OSM park | `verified_osm` (558m×414m park + 6 museums) |
| `teatro_nacional` | Teatro Nacional Eduardo Brito | `18.470826, -69.911053` | `(-1158.9, -91.3)` | `(-3, -1)` | `teatro_nacional.glb` | `verified_osm` (named OSM building, `h=28m`) |
| `estadio_quisqueya` | Estadio Quisqueya Juan Marichal | `18.488146, -69.926519` | `(-2780.4, -2005.9)` | `(-7, -6)` | `estadio_quisqueya.glb` | `verified_osm` (`building=stadium`, 172m×165m) |
| `agora_mall` | Ágora Mall | `18.483364, -69.939224` | `(-4112.5, -1477.3)` | `(-11, -4)` | `agora_mall.glb` | `verified_osm` (185m×148m OSM footprint) |
| `bluemall` | BlueMall Santo Domingo | `18.472644, -69.941068` | `(-4305.8, -292.3)` | `(-11, -1)` | `bluemall.glb` | `verified_osm` (`h=69m`, `lv=23` OSM building) |
| `acropolis_center` | Acrópolis Business Mall | `18.469496, -69.939325` | `(-4123.1, 55.7)` | `(-11, 0)` | `acropolis_center.glb` | `verified_osm` (111m×113m OSM footprint) |
| `parque_mirador_sur` | Parque Mirador Sur | `18.444200, -69.956500` | `(-5923.8, 2851.9)` | `(-15, 7)` | Area / OSM park | `verified_osm` (5.5km park LU + Gobernación) |

### 2.2 Verified vs. Procedurally Estimated Elements

| Data Layer | Source / Provenance | Accuracy & Notes |
|---|---|---|
| Road centerlines, classifications, lane counts, one-way flags, street names | **`verified_osm`** | Extracted directly from OSM ways (`47,221` roads, `6,646` named streets). |
| Building footprints & tagged heights (`b.h`, `b.lv`) | **`verified_osm`** | Exact OSM footprints (`44,237` buildings). Where `b.h == 0 && b.lv == 0`, heights are inferred deterministically from neighborhood architectural profiles (`minFloors..maxFloors`). |
| 16 Neighborhood centers & sector boundaries | **`verified_osm`** (centers) / **`documented_estimate`** (simplified polygons) | Centers match OSM `place=neighbourhood|village` nodes; polygons trace real arterial avenues (27 de Febrero, JFK, Máximo Gómez, Lincoln, Churchill, 30 de Marzo, Ozama). |
| Caribbean Sea coastline (`COASTLINE_POINTS`) & Río Ozama (`RIO_OZAMA_POINTS`) | **`verified_osm`** | Traced from southernmost OSM coastal roads (Autopista 30 de Mayo, Av. George Washington, Paseo Padre Billini, Blvd. Johnny Pacheco, Autopista Las Américas) offset `~55–75m` seaward plus OSM Ozama bridges & water polygon (`tile_5_-1.bin`). |
| Landmark 3D geometry & interior facade textures | **`documented_estimate`** | Hand-crafted original CC0 Blender 5.2 architectural models & procedural PBR textures inspired by real Santo Domingo landmarks and Dominican urban typology. |
| Rooftop tinacos, AC units, street trees, traffic cycles, pedestrian density | **`documented_estimate`** | Deterministic procedural urban enrichment seeded by OSM IDs and neighborhood density profiles. |

---

## 3. Target Modular Architecture

```
                         ┌──────────────────────────────┐
                         │    src/geo_santo_domingo.js  │
                         │  ORIGIN · KY/KX · LANDMARKS  │
                         │ NEIGHBORHOODS · COASTLINE/R. │
                         └──────────────┬───────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        ▼                               ▼                               ▼
┌───────────────────┐         ┌───────────────────┐          ┌────────────────────┐
│  src/textures.js  │         │  src/geodata.js   │          │ src/environment.js │
│ Procedural 512px  │         │ Binary Tile v1 &  │          │ Sky GLSL · Sun/Fog │
│ PBR Maps & Night  │         │ strings.bin I/O   │          │ Mar Caribe · Rain  │
└─────────┬─────────┘         └─────────┬─────────┘          └──────────┬─────────┘
          │                             │                               │
          └──────────────┬──────────────┘                               │
                         ▼                                              │
              ┌────────────────────┐      ┌─────────────────────┐       │
              │    src/world.js    │◄────►│  src/landmarks.js   │       │
              │ 400m Streaming LOD │      │ 11 Hero GLBs + Coll │       │
              │ PBR Bldgs & Roads  │      └─────────────────────┘       │
              └──────────┬─────────┘                                    │
                         │                                              │
        ┌────────────────┼──────────────────────┐                       │
        ▼                ▼                      ▼                       │
┌───────────────┐ ┌──────────────┐    ┌───────────────────┐             │
│src/traffic.js │ │src/player.js │    │src/pedestrians.js │             │
│ Road Graph AI │ │ CC0 Rigged + │    │ Sidewalk/Crosswalk│             │
│ Lights & Cars │ │ Cam AntiClip │    │ Dominican Street  │             │
└───────┬───────┘ └──────┬───────┘    └─────────┬─────────┘             │
        │                │                      │                       │
        └───────┬────────┘                      │                       │
                ▼                               │                       │
       ┌─────────────────┐                      │                       │
       │ src/vehicles.js │                      │                       │
       │ Drivable Physics│                      │                       │
       │ Horn · ChaseCam │                      │                       │
       └────────┬────────┘                      │                       │
                │                               │                       │
                └───────────────┬───────────────┴───────────────────────┘
                                ▼
                     ┌────────────────────┐
                     │    src/main.js     │
                     │ Loop · URL Hooks · │
                     │   window.__rdw     │
                     └─────────┬──────────┘
                               │
                 ┌─────────────┴─────────────┐
                 ▼                           ▼
       ┌──────────────────┐       ┌─────────────────────┐
       │    src/hud.js    │       │  src/navigation.js  │
       │ Tactical Plate · │       │ Distance-Aware 3D   │
       │ Minimap · Drawer │       │ Landmark/POI Labels │
       └──────────────────┘       └─────────────────────┘
```

### 3.1 Key Shared API Contracts
- **`src/geo_santo_domingo.js`**: Single source of truth for `ORIGIN`, `TILE_SIZE`, `TILE_RANGE`, `KY`, `KX`, `latLonToWorld`, `worldToLatLon`, `NEIGHBORHOODS`, `getNeighborhoodAt`, `getNeighborhoodById`, `LANDMARKS`, `getLandmarkById`, `COASTLINE_POINTS`, `RIO_OZAMA_POINTS`, `getCoastlineZAtX`.
- **`src/textures.js`**: Shared PBR material registry (`getStyleFacadeMaterials`, `getPBRMaterials`, `setWeatherWetness`, `setNightEmissive`) with `userData.keep = true` so tile disposal never destroys cached GPU textures.
- **`src/world.js` + `src/landmarks.js`**: `WorldManager` streams 400m tiles (load radius `R = 3`, unload `unloadR = 5`), suppresses OSM extrusions inside landmark `exclusionRadius`, exposes multi-tile `collide(x, z, r)`, `nearestStreetName`, `getNearestRoadPoint`, `getTrafficLightsNear`, `getNearbyPOIs`, and manages `LandmarkManager`.
- **`src/environment.js`**: `EnvironmentManager` drives sky dome, sun/moon shadows, fog, Mar Caribe water mesh (following `COASTLINE_POINTS`), and tropical rain/storm particles; exposes `getState()` consumed by traffic, pedestrians, world lighting, and HUD.
- **`src/traffic.js` & `src/vehicles.js`**: Connected road graph AI traffic (right-hand Dominican driving, signal cycles, car-following, parked cars) plus enter/exit (`F`/`E`) and summon (`V`) drivable vehicle controller.
- **`src/pedestrians.js` & `src/player.js`**: Sidewalk-navigating pedestrians with neighborhood density scaling + CC0 rigged `Player` with building-aware camera anti-clipping and `teleport(x, z, facing)`.
- **`src/hud.js` & `src/navigation.js`**: Anti-slop tactical Santo Domingo HUD, live GPS minimap, interactive 15-landmark / 16-neighborhood fast-travel map (`M`), studio environment controls (`Tab`), and screen-space decluttered 3D labels (`L`).

---

## 4. Performance & Memory Engineering Guidelines

1. **Zero Material / Texture Leaks:** All procedural textures and shared `MeshStandardMaterial` instances set `userData.keep = true`; `disposeGroup()` disposes only per-tile `BufferGeometry` buffers.
2. **Instanced Rendering & Batching:** Buildings are merged per architectural style material per tile; street props, palms, rooftop tinacos, AI vehicles, and rain streaks use `InstancedMesh` or merged `BufferGeometry` batches.
3. **Distance LOD:** Tiles beyond 2 tile radii from the player skip micro-props (rooftop AC/tinacos, small street signs, pedestrian crowds); hero landmark GLBs stream dynamically within `1600m`.
4. **Shadow Stability:** Directional sunlight shadow frustum (`2048×2048` PCFSoftShadowMap) snaps to shadow-map texel increments around the player to eliminate shadow shimmering during walking and high-speed driving.
5. **Verification Hooks:** `main.js` supports `?landmark=<id>`, `?time=<hours>`, `?weather=<mode>`, `?drive=1`, and `?autotest=1` plus `window.__rdw` for automated QA verification.
