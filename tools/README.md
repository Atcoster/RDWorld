# Offline Python & Blender Build Tools (`tools/`)

This folder holds the **offline Python and Blender generators** used to build Santo Domingo's geospatial world data, EGM2008 DEM terrain grading, 66 CC0 1.0 `.glb` 3D assets, and OSM verification audits.

In plain terms: none of the files in `tools/` run in the browser. Developers run them offline on their workstation to bake map tiles, sculpt 3D buildings/vehicles/characters in Blender, grade elevation grids, or audit map data.

> **Paths & Cache Configuration:** All scripts in `tools/` resolve `ROOT` and `assets/` dynamically relative to `__file__` and store temporary/cached data under `tempfile.gettempdir()` by default. You can override external cache or output directories with environment variables (`OVERTURE_CACHE_DIR`, `EGM_CACHE_DIR`, `REPDOM_SCRATCH_DIR`, `REPDOM_RENDER_DIR`, `REPDOM_CHAR_OUT`).

---

## Top-Level Scripts

| Script | Purpose & Dependencies |
|---|---|
| [build_2026_world.py](build_2026_world.py) | Downloads AWS Terrain Tiles (Terrarium z=13 DEM) and 2026 Overture Maps (`2026-11-18.0`) buildings/places via `duckdb`, `numpy`, and `Pillow`; fuses them into the 2,931 `world/santo_domingo/` tiles while preserving existing OSM IDs, `HERO_EXCLUSIONS`, and `SUPPRESSED_BUILDING_IDS`, and sets bridge flags (`flags \|= 2`). |
| [build_egm_world.py](build_egm_world.py) | Applies Copernicus DEM GLO-30 (EGM2008 vertical datum) using `pyproj`, `scipy`, `shapely`, `tifffile`, and `numpy`, performs hydrographic breakline/bank conditioning and seawall building cleanup, and writes `world/santo_domingo/elevation.bin` and `egm_features.json`. |
| [make_character.py](make_character.py) | Legacy standalone Blender script that procedurally builds and rigs the low-poly animated male character exported as `assets/casual_male.glb` (with walk cycle preview `assets/preview_walk.png`). |

---

## Terrain Grading Package (`tools/terrain/`)

Replaces raw satellite/DSM canopy artifacts with a bare-earth Copernicus DEM GLO-30 surface and flat civil-engineered road corridors:

- [terrain/__init__.py](terrain/__init__.py): Package marker for `tools/terrain/`.
- [terrain/bare_earth.py](terrain/bare_earth.py): Loads cached Copernicus GLO-30 GeoTIFFs (`cop30_n18_W070.tif`, `cop30_n18_W071.tif`), applies coastal/Ozama water masks, and enforces the Zona Colonial escarpment breakline (`CLIFF_Z` / `CLIFF_X`) separating the upper colonial plateau from Av. Caamaño Deñó & Don Diego.
- [terrain/road_grading.py](terrain/road_grading.py): Reads road polylines from `tile_*.bin`, smooths longitudinal elevation profiles (`gaussian_filter1d` + max-grade clamping, with smoothstep ramps on cliff connectors), and carves flat cross-sections into the DEM grid.
- [terrain/terraces.py](terrain/terraces.py): Defines and stamps paved `PORT_APRONS` (Don Diego, Avenida del Puerto, Sans Soucí) and `CURATED_RETAINING_WALLS` / steps into `egm_features.json`.
- [terrain/build_graded_world.py](terrain/build_graded_world.py): Orchestrates bare-earth + road-carved generation across both the `1024×736` global grid and the `1300×1100` (`2.0 m/cell`) urban hi-res grid (`200..2800` X, `-1600..600` Z), writing `world/santo_domingo/elevation.bin` (v2 `RDEM`), `egm_features.json` (schema v2), and `manifest.json`.

---

## Blender 5.2 CC0 Asset Generators (`tools/blender_assets/`)

All 66 runtime `.glb` models in `assets/{landmarks,vehicles,maritime,props,characters}/` are generated deterministically from scratch in Blender 5.2 (`export_copyright="RepDomWorld CC0 1.0 Original"`):

| Script | Responsibility |
|---|---|
| [blender_assets/common.py](blender_assets/common.py) | Shared Blender 5.2 helpers: metric `1 unit = 1 m` scale, Blender `-Y` forward -> glTF `+Z` forward, `Z=0` ground plane -> `Y=0`, Principled BSDF materials, and GLB export settings. |
| [blender_assets/build_all.py](blender_assets/build_all.py) | Master 9-step runner invoking all landmark, vehicle, maritime, prop, and character modules to regenerate all 66 CC0 GLBs. |
| [blender_assets/build_landmarks.py](blender_assets/build_landmarks.py) | Builds 11 core Santo Domingo landmarks (`catedral_primada`, `alcazar_de_colon`, `fortaleza_ozama`, `faro_a_colon`, `palacio_nacional`, `teatro_nacional`, `estadio_quisqueya`, `agora_mall`, `bluemall`, `acropolis_center`, `malecon_obelisco`). |
| [blender_assets/build_landmarks_extra.py](blender_assets/build_landmarks_extra.py) | Builds 4 Zona Colonial & waterfront landmarks (`palacio_consistorial`, `cafe_conde_penalba`, `puerta_san_diego`, `terminal_don_diego`). |
| [blender_assets/build_terminal_don_diego.py](blender_assets/build_terminal_don_diego.py) & [blender_assets/don_diego_textures.py](blender_assets/don_diego_textures.py) | 1:1 Sansouci Terminal Don Diego builder plus procedural embedded PNG signage/banners (5x7 bitmap font, no external fonts). |
| [blender_assets/build_vehicles.py](blender_assets/build_vehicles.py) | Builds 9 Dominican LHD vehicles (`sedan`, `suv`, `pickup`, `taxi`, `guagua`, `bus`, `truck`, `motoconcho`, `police`). |
| [blender_assets/build_maritime.py](blender_assets/build_maritime.py) | Builds 8 Río Ozama & Caribbean vessels/buoys (`cargo_ship`, `ferry_don_diego`, `yacht_sport`, `fishing_boat`, `tugboat`, `buoy`, `speedboat`, `sailboat`). |
| [blender_assets/build_props.py](blender_assets/build_props.py) | Builds 10 core vegetation and street props (`palm_royal`, `palm_coconut`, `street_tree`, `tree_tropical`, `traffic_light`, `street_sign`, `tinaco`, `colonial_lamp`, `bollard`, `cafe_terrace`). |
| [blender_assets/build_props_extra.py](blender_assets/build_props_extra.py) | Builds 12 additional street, plaza, foliage, and rooftop props (`trash_bin`, `hydrant`, `parked_moto`, `street_barrier`, `manhole_cover`, `cafe_umbrella_set`, `historic_railing`, `colonial_tree_oak`, `bus_stop_shelter`, `utility_box`, `rooftop_ac_dish`, `market_stall`). |
| [blender_assets/build_waterfront_props.py](blender_assets/build_waterfront_props.py) | Builds 4 port & dock props (`dock_pier`, `cleat_bollard`, `port_crane`, `terminal_canopy`). |
| [blender_assets/build_characters.py](blender_assets/build_characters.py) | Builds 3 rigged, animated CC0 characters (`player_dr`, `ped_casual_1`, `ped_casual_2`) with `Idle`, `Walk`, and (`player_dr`) `Run` NLA clips. |
| [blender_assets/build_characters_extra.py](blender_assets/build_characters_extra.py) | Builds 5 diverse animated Dominican NPCs (`ped_casual_3`, `ped_casual_4`, `ped_vendor`, `ped_student`, `ped_worker`) with `Idle` and `Walk` NLA clips. |
| [blender_assets/build_player_dr.py](blender_assets/build_player_dr.py) | Standalone high-detail generator & studio render script for `assets/characters/player_dr.glb`. |
| [blender_assets/validate_glbs.py](blender_assets/validate_glbs.py) | Pure-Python GLB validator checking glTF v2 magic/chunk integrity, triangle counts, UV presence, metric bounding boxes, ground alignment (`minY`), and required character animations across all 66 GLBs. |

Run GLB validation from the repository root with Python 3:

```powershell
python tools/blender_assets/validate_glbs.py
```

---

## Geospatial Audit Tools (`tools/audit/`)

- [audit/fetch_osm_overlays.py](audit/fetch_osm_overlays.py): Queries read-only OpenStreetMap APIs (`/api/0.6/map`, Nominatim `/search`, and Overpass probe) across 15 Santo Domingo bounding boxes and caches ODbL 1.0 verification snapshots into [audit/verified_osm_overlays.json](audit/verified_osm_overlays.json).
- [audit/audit_world.py](audit/audit_world.py): Parses all 2,931 `tile_*.bin` files, checks anomalies across the 16 neighborhoods, updates `world/santo_domingo/manifest.json`, emits `world/santo_domingo/verified_overlays.json`, and generates `docs/NEIGHBORHOOD_AUDIT.md`.
