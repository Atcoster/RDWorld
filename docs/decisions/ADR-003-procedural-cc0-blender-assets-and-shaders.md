# ADR-003: Procedural CC0 Blender Assets, Canvas PBR Materials, and Custom GLSL Shaders

## Status
Accepted

## Date
2026-12-17

## Context
> **In plain words:** Buying or downloading random 3D models from the internet often brings messy copyright rules or models that don't match Dominican streets. Instead, we wrote our own Blender scripts to build every landmark, car, boat, and person from scratch under a "free to share" (CC0) license, and we paint building facades and ocean waves with math right inside your graphics card.

RepDomWorld needs to look unmistakably like Santo Domingo—from coral-limestone colonial facades, *tinacos* (rooftop water tanks), and *motoconchos* to the Malecón coastline and modern glass towers in Piantini—while maintaining:
- **100% clear licensing for open-source and commercial distribution:** No Mixamo-derived meshes, no scraped proprietary textures, and no restrictive third-party 3D store assets.
- **Compact download footprint & memory efficiency:** `44,000+`–`661,000+` city buildings cannot each ship custom `.glb` meshes or multi-megabyte bitmaps.
- **Dynamic atmosphere:** Materials must respond smoothly to time-of-day, sunset IBL reflections, wet asphalt during tropical storms, and night emissive windows.

## Decision
Standardize on a three-pillar open-asset and procedural-rendering pipeline:
1. **Deterministic Blender 5.2 CC0 1.0 Asset Suite (`tools/blender_assets/`, `tools/make_character.py`):**
   - Author all hero 3D models from scratch via reproducible Python scripts (`build_all.py` + `validate_glbs.py`), embedding `export_copyright="RepDomWorld CC0 1.0 Original"`.
   - Inventory covers `67` active CC0 GLBs in `assets/`: `15` landmarks, `9` Dominican vehicles (`taxi`, `guagua`, `motoconcho`, `police`, etc.), `8` maritime vessels/buoys, `26` street/dock/foliage props, `8` rigged Dominican characters (`player_dr.glb` + `ped_*.glb`), and `casual_male.glb`.
   - Legacy Mixamo-derived `Soldier.glb` is strictly excluded and removed from the repository.
2. **Runtime Canvas PBR + Verified Poly Haven CC0 Textures (`src/textures/`):**
   - Generate architectural facade atlases, Sobel normal maps, roughness maps, storefront signage, and road markings procedurally via HTML5 `<canvas>` (`src/textures/facade*.ts`, `normalMap.ts`, `signAtlas.ts`), supplemented by verified CC0 1.0 Poly Haven ground/sky textures in `assets/textures/cc0/` (`cc0Loader.ts`).
3. **Custom GLSL Shaders & Post-Processing (`src/textures/proceduralFacadeShader.ts`, `macroBreakup.ts`, `src/environment/`):**
   - Use `onBeforeCompile` shader hooks for `fwidth`-antialiased window mullions, interior blind masks, night emissive lighting, macro surface breakup, and rain-wetness Fresnel sheen.
   - Render Caribbean Sea & Río Ozama water with multi-band Gerstner waves (`waterShader.ts`), PMREM sunset IBL (`pmremEnv.ts`), and `EffectComposer` + `n8ao` ambient occlusion + `UnrealBloomPass` + cinematic grading (`postProcessing.ts`).

## Alternatives Considered

### Download third-party Sketchfab / Mixamo / proprietary city packs
- **Pros:** Faster initial prototyping for generic characters or cars.
- **Cons:** Incompatible or ambiguous licenses (e.g., Adobe Mixamo Terms of Use forbid redistributing raw `.glb`/`.fbx` files in open repos), inconsistent scale/origin alignment (`minY != 0`), and missing Dominican-specific models (guaguas, motoconchos, Faro a Colón, Alcázar de Colón).
- **Rejected:** Violates clean open distribution and local authenticity.

### Pre-bake static 2K/4K image textures for every building style
- **Pros:** Simpler material setup without `onBeforeCompile` shader chunks.
- **Cons:** Large repository bloat, visible tiling repetition across city blocks, and rigid day/night lighting without per-pane window animation.
- **Rejected:** Procedural `<canvas>` + GLSL facade/macro shaders give crisp detail at any zoom level with minimal storage and dynamic weather/night transitions.

## Consequences
- **Positive:** Every 3D mesh, character rig, and texture in the repository has clear, auditable CC0 1.0 or MIT provenance (`LICENSES.md`).
- **Positive:** Rebuilding or tuning any 3D asset is repeatable in headless Blender via `tools/blender_assets/build_all.py` and verified automatically by `tools/blender_assets/validate_glbs.py`.
- **Trade-off:** Custom `onBeforeCompile` GLSL injections depend on Three.js `r160` shader `#include` chunk names (`three` is pinned at `0.160.0` in `package.json`); upgrading Three.js major versions requires re-verifying shader chunk compatibility.
