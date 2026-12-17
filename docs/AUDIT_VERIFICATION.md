# RepDomWorld — Automated Audit & Runtime Verification Report (`docs/AUDIT_VERIFICATION.md`)

**Verification Date (UTC):** 2026-12-16T17:38:34Z  
**Gate 1 Verdict:** **PASS** (`54/54` runtime assertions passed, `4/4` static/asset audit suites passed)  
**Verified By:** Milestone M7 (`teamwork_test_writer`)

---

## 1. Canonical Verification Commands Executed

| Suite | Command | Exit Code | Outcome |
|---|---|---:|---|
| Static Audit, Corpus, GLBs & Licenses | `python tests/verify_audit.py` | `0` | **PASS** (4/4 sub-checks) |
| Blender 5.2 GLB Suite (via `verify_audit.py`) | `python tools/blender_assets/validate_glbs.py` | `0` | **PASS** (66/66 GLBs) |
| Live Browser, Visual, UI, Perf & Gameplay | `node tests/verify_world.mjs` | `0` | **PASS** (54/54 checks) |

---

## 2. Static & Dataset Verification (`tests/verify_audit.py`)

- **`docs/NEIGHBORHOOD_AUDIT.md` (read-only check):**
  - All `16` expected `NEIGHBORHOODS` present (`zona_colonial`, `ciudad_nueva`, `san_carlos`, `gazcue`, `piantini`, `naco`, `evaristo_morales`, `bella_vista`, `mirador_sur`, `villa_juana`, `villa_consuelo`, `ensanche_ozama`, `alma_rosa`, `los_mina`, `arroyo_hondo`, `herrera`).
  - Audited tile sum across all 16 neighborhoods: **`2,931 / 2,931`**.
  - Structured issue log rows (`AUD-001`..`AUD-046`, `46` total): every row verified with valid world `(x, z)` and WGS84 `(lat, lon)` coordinates, valid severity, screenshot path, and closed status enum (`completed: 14`, `incomplete: 24`, `estimated: 7`, `blocked: 1`).
- **`world/santo_domingo/manifest.json` & `verified_overlays.json`:**
  - `existingTiles.length === 2931` (0 duplicates; all 2,931 `.bin` files verified present on disk).
  - `verified_overlays.json` valid JSON with keys `schemaVersion`, `generatedUtc`, `license`, `stats`, `suppressedBuildingIds`, `waterClassifications`, `roadOverrides`, `buildingHeightOverrides`, `verifiedBusinessesByTile`.
- **Blender 5.2 GLB Validation:** `66 / 66` GLBs passed (`15` landmarks, `9` vehicles, `8` maritime, `26` props, `8` characters) with valid headers, UVs, ground alignment (`minY = 0.000`), and character armatures/animations.
- **Licensing & `Soldier.glb` Cleanup:** `0` references to `Soldier.glb` in `src/*.js` and `index.html`; `LICENSES.md` documents ODbL 1.0, MIT, CC0 1.0, and deprecation of legacy `assets/Soldier.glb`.

---

## 3. Live Runtime & Visual Verification (`tests/verify_world.mjs`)

- **Server & Browser:** `python -m http.server 18780 --bind 127.0.0.1` (`serve.py` never invoked, clean teardown in `finally`); Playwright-core Chromium (`ANGLE NVIDIA GeForce RTX 5080 Laptop GPU D3D11`).
- **Runtime Errors & Network Health:**
  - Uncaught `pageerror`: **`0`**
  - `console.error`: **`0`**
  - HTTP `>= 400` responses (including boot 404s): **`0`** (eliminated all 11 baseline boot 404s)
  - Failed requests: **`0`**

### 3.1 Baseline vs. Current Metrics (View 1 & View 2)

| Metric | Baseline | Allowed (`<= +10%`) | Current | Status |
|---|---:|---:|---:|---|
| Boot HTTP 404 errors | `11` | `0` | **`0`** | **PASS** |
| View 1 `drawCalls` (Ozama top-down, alt 480) | `750` | `826` | **`577`** | **PASS** (-23.1% vs baseline) |
| View 1 `triangles` | `2,428,833` | `2,671,717` | **`851,125`** | **PASS** (-65.0% vs baseline) |
| View 1 frame stalls (`> 250ms`) | — | `0` | **`0`** (`maxDt=16.8ms`, 60 FPS) | **PASS** |
| View 2 `drawCalls` (Arzobispo Meriño street) | `1614` | `1776` | **`1403`** | **PASS** (-13.1% vs baseline) |
| View 2 `triangles` | `3,755,979` | `4,131,577` | **`2,361,360`** | **PASS** (-37.1% vs baseline) |
| View 2 frame stalls (`> 250ms`) | — | `0` | **`0`** (`maxDt=16.8ms`, 60 FPS) | **PASS** |

### 3.2 Engine, Spatial, UI & Gameplay Checks

| Category | Measured Result | Gate Status |
|---|---|---|
| Maritime (`window.__rdw.getStats().maritime`) | `allInWater === true` across all views (`mooredCount: 14`, `movingCount: 9`, `buoyCount: 12`) | **PASS** |
| Zona Colonial Heavy Vehicle Ban | `busesInColonial === 0` at default spawn & View 2 | **PASS** |
| Active Vehicle Separation (`>= 3.0m`) | `minVehicleCenterDist = 3.75m` (`["sedan", "pickup", 3.75]`, 56 active vehicles) | **PASS** |
| Calle Arzobispo Meriño Width & Surface | `19` Zona Colonial segments, `maxWidth = 6.0m` (`<= 6.5m`), `isCobble = true` | **PASS** |
| NPC Population & Roles | `106` active peds at spawn (`seated: 10`, `conversation: 11`, `politurCount: 6`, `shopPause: 3`, `glbPedCount: 14`) | **PASS** |
| `#nav-labels` & HUD Overlap / `ui-design` | `0` pill-to-pill overlaps, `0` pill-to-HUD overlaps, `0` fonts `<11px`, `0` UI emojis, `0` active blur layers (`<=2` with modal open) | **PASS** |
| Mobile (`390x844`) Responsive & Touch Targets | `overflowX: false`, `9/9` visible HUD buttons `>= 44x44px` | **PASS** |
| Gameplay & Controls | Walk `3.21m` (`WASD`), Summon/Drive `5.00m` (`V`/`WASD`/`F`), Time `14.0` & `20.5`, Weather `rain` (`wetness: 0.309`), Map modal (`M` + `Esc`) | **PASS** |

### 3.3 Representative P0 / P1 / P2 Neighborhood Telemetry

| View / Landmark | Neighborhood | Tiles Loaded | Draw Calls | Triangles | FPS |
|---|---|---:|---:|---:|---:|
| Plaza España / Don Diego (`x=1890, z=-660`) | Zona Colonial | 58 | 1,153 | 1,833,249 | 60 |
| Malecón (`?landmark=malecon`) | Ciudad Nueva | 49 | 683 | 777,333 | 60 |
| Palacio Nacional (`?landmark=palacio_nacional`) | Gazcue | 62 | 1,020 | 1,392,945 | 60 |
| Piantini (`?landmark=bluemall`) | Piantini | 49 | 1,178 | 1,431,170 | 60 |
| Mirador Sur (`?landmark=parque_mirador_sur`) | Mirador Sur | 53 | 958 | 1,283,906 | 60 |
| Faro a Colón (`?landmark=faro_a_colon`) | Ensanche Ozama | 49 | 1,120 | 1,965,159 | 60 |
| Herrera / Haina (`x=-11684, z=4629`) | Herrera | 41 | 693 | 685,407 | 60 |

---

## 4. Captured Screenshots & Visual Inspection (`docs/AUDIT_SCREENSHOTS/`)

All 15 screenshots were visually inspected via `read_file`:

| Screenshot | View / Focus | Visual Inspection Notes |
|---|---|---|
| `docs/AUDIT_SCREENSHOTS/ozama_waterfront_topdown.png` | View 1: Río Ozama / Alcázar (`18.4776, -69.8806`, alt 480) | Continuous water channel, seawalls with pier/slip cutouts, Don Diego cargo ship & crane, Marina Bartolomé Colón yachts, moving boats & wakes, zero east-bank green slab/cutout. |
| `docs/AUDIT_SCREENSHOTS/ozama_waterfront_after.png` | View 1 Aerial 3D (`x=1845, z=-720`) | Waterfront seawall, pedestrian promenade replacing artifact `316385775`, channel buoy, Av. del Puerto traffic. |
| `docs/AUDIT_SCREENSHOTS/zona_colonial_merino_after.png` | View 2: C. Arzobispo Meriño (`18.47351, -69.88449` North) | Narrow `6.0m` cobblestone street, zero OMSA buses, white neoclassical Palacio Consistorial portico on left, curved Café Conde de Peñalba with red/white awning & patio umbrellas on right, organic laurel trees, heritage lantern, non-overlapping labels. |
| `docs/AUDIT_SCREENSHOTS/parque_colon_after.png` | View 2 East: Parque Colón & Café Conde | Wrought-iron perimeter railing with gate gaps, multi-tier laurel trees (`colonial_tree_oak.glb`), café tables/umbrellas, brick plaza paving. |
| `docs/AUDIT_SCREENSHOTS/plaza_espana_don_diego.png` | P0 Plaza España / Terminal Don Diego (`x=1890, z=-660`) | Don Diego pier, canopy, cleats, moored cargo ship, port crane, Puerta de San Diego in background. |
| `docs/AUDIT_SCREENSHOTS/malecon_after.png` | P0 Malecón (`?landmark=malecon`) | Caribbean Sea coastline, coastal park foliage, traffic & HUD at 60 FPS. |
| `docs/AUDIT_SCREENSHOTS/palacio_nacional_after.png` | P0 Palacio Nacional (`?landmark=palacio_nacional`) | Gazcue civic avenues, surrounding buildings & trees at 60 FPS. |
| `docs/AUDIT_SCREENSHOTS/piantini_bluemall_after.png` | P1 Piantini (`?landmark=bluemall`) | High-rise commercial corridor, road markings, manholes, vehicles & pedestrians at 60 FPS. |
| `docs/AUDIT_SCREENSHOTS/mirador_sur_after.png` | P2 Mirador Sur (`?landmark=parque_mirador_sur`) | Residential/park edge along Mirador Sur at 60 FPS. |
| `docs/AUDIT_SCREENSHOTS/faro_a_colon_after.png` | P0/P2 Los Mina / Villa Duarte (`?landmark=faro_a_colon`) | Faro a Colón monument, park walkways, royal palms & PN patrol at 60 FPS. |
| `docs/AUDIT_SCREENSHOTS/herrera_haina_after.png` | P2 Herrera / Haina (`x=-11684, z=4629`) | Western sector road/building streaming cleanly at 60 FPS. |
| `docs/AUDIT_SCREENSHOTS/compare_ref1_ozama_old_vs_new.png` | Side-by-side: Old Build Ref 1 vs. Fixed Ozama Top-Down | Confirms removal of green water slab, east-bank cutout, grey ramp artifact, and label overlap. |
| `docs/AUDIT_SCREENSHOTS/compare_ref2_satellite_vs_new.png` | Side-by-side: Google Maps Satellite Ref 2 vs. Game | Aligns 1:1 with Río Ozama bends, Don Diego berth, Marina Bartolomé Colón slips, and Alcázar promenade. |
| `docs/AUDIT_SCREENSHOTS/compare_ref3_streetview_vs_new.png` | Side-by-side: Street View Ref 3 vs. Game | Aligns with narrow cobblestone Arzobispo Meriño, white Palacio Consistorial portico (left), Café Conde corner & shaded Parque Colón (right). |
| `docs/AUDIT_SCREENSHOTS/compare_ref4_merino_old_vs_new.png` | Side-by-side: Old Build Ref 4 vs. Fixed Arzobispo Meriño | Eliminates wide asphalt, 3 stacked OMSA buses, teal box Palacio Consistorial, harsh black pole, and blocky tree crown. |
