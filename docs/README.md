# RepDomWorld Documentation Index

> **In plain words:** This folder is the map room for RepDomWorld. It holds the big-picture blueprint of how the 3D city works, the decision notes explaining *why* we built things a certain way, security and neighborhood quality audits, and screenshots showing the city in action.

---

## Core Architecture & Guides

| Document | Description |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | End-to-end runtime architecture, Mermaid system diagram, boot sequence, 400 m Web Worker tile streaming, EGM2008 terrain, traffic/pedestrian simulation, and offline pipelines. |
| [../README.md](../README.md) | Project overview, visual showcase, Quick Start, controls, modes, tech stack, commands, and attributions. |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Developer setup, ESLint 200-line modularity rules, security & license rules, and PR verification checklist. |
| [../SECURITY.md](../SECURITY.md) | Client-only security posture, local server warnings, and vulnerability reporting policy. |
| [../LICENSES.md](../LICENSES.md) | Full license audit across ODbL 1.0, Overture Maps, Copernicus DEM, MIT, ISC, and CC0 1.0 assets. |

---

## Architecture Decision Records (ADRs)

| ADR | Decision |
|---|---|
| [ADR-001: Three.js, Vite & 400m Tile Streaming](decisions/ADR-001-threejs-vite-tile-streaming.md) | Why RepDomWorld uses Three.js `0.160.0`, Vite, TypeScript, manifest-indexed lookups, and a 2-worker `CWTL` tile decoding pool. |
| [ADR-002: EGM2008 Graded Terrain & Road Unions](decisions/ADR-002-egm2008-graded-terrain-and-road-unions.md) | Why relief uses bare-earth Copernicus DEM GLO-30 (EGM2008) with 2.0 m/cell road carving and pre-baked binary `road_unions`. |
| [ADR-003: Procedural CC0 Blender Assets & Shaders](decisions/ADR-003-procedural-cc0-blender-assets-and-shaders.md) | Why all hero models are authored from scratch in Blender under CC0 1.0 alongside runtime `<canvas>` PBR maps and custom GLSL shaders. |
| [ADR-004: Client-Only Security & Local Persistence](decisions/ADR-004-client-only-security-and-local-persistence.md) | Why the runtime stays 100% static/client-side with bounded `localStorage` persistence and allowlisted local servers. |

---

## Audits & Verification Reports

| Report | Scope |
|---|---|
| [AUDIT_VERIFICATION.md](AUDIT_VERIFICATION.md) | Automated runtime & static verification report (`54/54` live browser checks, `4/4` static audit suites, 60 FPS telemetry). |
| [NEIGHBORHOOD_AUDIT.md](NEIGHBORHOOD_AUDIT.md) | Complete `2,931`-tile audit across all `16` Santo Domingo neighborhoods, `83` water polygons, and verified OSM overlays. |
| [AUDIT_AND_ARCHITECTURE.md](AUDIT_AND_ARCHITECTURE.md) | Historical Phase 1 baseline codebase audit, verified-vs-estimated coordinate tables, and target modular design. |

---

## Visual Showcase & Audit Screenshots (`docs/AUDIT_SCREENSHOTS/`)

### Landmark & Neighborhood Captures

| Image | Location |
|---|---|
| [zona_colonial_merino_after.png](AUDIT_SCREENSHOTS/zona_colonial_merino_after.png) | Zona Colonial — Calle Arzobispo Meriño & Palacio Consistorial |
| [parque_colon_after.png](AUDIT_SCREENSHOTS/parque_colon_after.png) | Zona Colonial — Parque Colón & Café Conde de Peñalba |
| [plaza_espana_don_diego.png](AUDIT_SCREENSHOTS/plaza_espana_don_diego.png) | Plaza España & Terminal Don Diego waterfront |
| [ozama_waterfront_after.png](AUDIT_SCREENSHOTS/ozama_waterfront_after.png) | Río Ozama waterfront promenade & Avenida del Puerto |
| [ozama_waterfront_topdown.png](AUDIT_SCREENSHOTS/ozama_waterfront_topdown.png) | Río Ozama & Alcázar de Colón top-down aerial view |
| [malecon_after.png](AUDIT_SCREENSHOTS/malecon_after.png) | Malecón (Avenida George Washington) & Caribbean Sea |
| [palacio_nacional_after.png](AUDIT_SCREENSHOTS/palacio_nacional_after.png) | Palacio Nacional in Gazcue |
| [piantini_bluemall_after.png](AUDIT_SCREENSHOTS/piantini_bluemall_after.png) | Piantini & BlueMall financial corridor |
| [mirador_sur_after.png](AUDIT_SCREENSHOTS/mirador_sur_after.png) | Parque Mirador Sur |
| [faro_a_colon_after.png](AUDIT_SCREENSHOTS/faro_a_colon_after.png) | Faro a Colón in Santo Domingo Este |
| [herrera_haina_after.png](AUDIT_SCREENSHOTS/herrera_haina_after.png) | Herrera & Río Haina western corridor |

---

## Module & Directory Guides

- [Runtime Engine (`src/README.md`)](../src/README.md)
- [Offline Mesh & QA Scripts (`scripts/README.md`)](../scripts/README.md)
- [World, DEM & Blender Asset Tools (`tools/README.md`)](../tools/README.md)
- [Automated Verification Suite (`tests/README.md`)](../tests/README.md)
- [Geospatial Corpus (`world/README.md`)](../world/README.md)
- [CC0 3D Models & Textures (`assets/README.md`)](../assets/README.md)
