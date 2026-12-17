# Contributing to RepDomWorld

> **In plain words:** Thank you for helping build Santo Domingo in 3D! To keep the project fast, tidy, and safe for everyone to share, we ask contributors to follow a few simple rules: keep every code file short and focused, never commit passwords or private computer paths, only use free-to-share (CC0/MIT/ODbL) art and map data, and run our check commands before opening a Pull Request.

---

## 1. Local Development Setup

### Prerequisites
- **Node.js** (with `npm`)
- **Python 3** (optional, for `serve.py` local production preview and offline DEM/audit tools in `tools/`)
- **Blender 5.2** (only required if regenerating CC0 `.glb` models in `tools/blender_assets/`)

### Install & Run
```bash
git clone https://github.com/Atcoster/RDWorld.git
cd RDWorld
npm install
npm run dev
```
Open the local URL printed by Vite (`http://127.0.0.1:5173/` by default). On Windows, you can also run `jugar.bat` to launch `npm run dev -- --open`.

---

## 2. Available npm Scripts

All scripts are defined in [package.json](package.json):

| Command | Underlying Action | Purpose |
|---|---|---|
| `npm run dev` | `vite --host 127.0.0.1` | Start local Vite HMR dev server bound to localhost. |
| `npm run build` | `vite build` | Build production ES bundle and Web Worker output into `dist/`. |
| `npm run preview` | `vite preview --host 127.0.0.1` | Preview the built `dist/` bundle locally on localhost. |
| `npm run typecheck` | `tsc --noEmit` | Run TypeScript type checking across `src/**/*.ts`, `src/**/*.js`, and `vite.config.ts`. |
| `npm run lint` | `eslint "src/**/*.ts"` | Enforce ESLint rules, including the 200-line file cap. |

---

## 3. Code Quality & Modularity Rules

RepDomWorld enforces strict modularity in [eslint.config.mjs](eslint.config.mjs):

- **200-Line File Limit (`max-lines`):** Every TypeScript file under `src/**/*.ts` must have **at most 200 lines** (excluding blank lines and comments). ESLint treats exceeding 200 lines as a hard **error**.
- **Single-Purpose Modules:** Split large features into focused helpers inside the appropriate subsystem folder (`src/app/`, `src/world/`, `src/vehicles/`, `src/ui/`, etc.) and re-export clean public APIs from the subsystem's `index.ts`.
- **No Unused Symbols (`@typescript-eslint/no-unused-vars`):** Prefix intentionally unused parameters with `_` (for example `_dt`).
- **GPU Resource Discipline:** Any shared `THREE.Material`, `THREE.Texture`, or long-lived scene object that must survive tile unloading must set `userData.keep = true` so `disposeGroup()` (`src/world/tileDispose.ts`) does not dispose shared GPU resources.
- **Keep ADRs & Docs Current:** If you change an architectural boundary, file format, or public control, update [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) or add a new ADR in `docs/decisions/` (following [ADR-001](docs/decisions/ADR-001-threejs-vite-tile-streaming.md)).

---

## 4. Security, Privacy & Licensing Rules

Review [SECURITY.md](SECURITY.md) and [LICENSES.md](LICENSES.md) before adding code, scripts, or assets:

1. **Zero Secrets or Personal Paths:**
   - Never commit API keys, tokens, passwords, `.env` files, personal emails, or local absolute filesystem paths (such as personal user home directories or drive letters). Use relative paths (`Path(__file__).resolve()`) in scripts and repo-relative links in docs.
2. **Client-Only Security Hygiene:**
   - Never introduce `eval()`, `new Function()`, or unsanitized HTML injection from OSM/POI strings or URL query parameters.
   - All external links with `target="_blank"` must include `rel="noopener noreferrer"`.
   - Keep `vite.config.ts` and `serve.py` strictly allowlisted—do not expose `.git/`, `src/`, or arbitrary root directory listings over HTTP.
3. **Strict Asset & Data License Compliance (Free & Commercial Safe):**
   - **3D Models & Textures:** Only contribute **CC0 1.0** assets (for example, procedural Blender scripts in `tools/blender_assets/` or verified Poly Haven CC0 maps) or **MIT/ISC/Apache-2.0** code.
   - **Prohibited Assets:** **Never** add Adobe Mixamo meshes/animations (such as legacy `Soldier.glb`), Sketchfab non-commercial/CC-BY-NC assets, or scraped proprietary textures/models.
   - **Geospatial Attribution:** Derivative map data from OpenStreetMap remains under **ODbL 1.0** (`© OpenStreetMap contributors`), and Overture Maps contributions must retain **CDLA-Permissive-2.0 / ODbL 1.0** credit.
4. **Package Lockfile Consistency:**
   - Use `npm` and `package-lock.json`. Do not commit competing lockfiles (`pnpm-lock.yaml`, `yarn.lock`).

---

## 5. Pull Request & Verification Checklist

Before submitting a PR, verify every applicable check passes cleanly:

```powershell
# PowerShell (use ; between commands)
npm run typecheck; npm run lint; npm run build
```

When modifying geospatial data, GLBs, or runtime rendering/gameplay:
- Validate Blender GLB outputs: see [tools/README.md](tools/README.md) (`tools/blender_assets/validate_glbs.py`).
- Run static and live browser verification suites: see [tests/README.md](tests/README.md) (`tests/verify_audit.py`, `tests/verify_world.mjs`, and targeted `tests/verify_*.mjs` scripts).
- Confirm zero `pageerror`, zero `console.error`, zero HTTP `>= 400` boot requests, and all modified relative Markdown links resolve on disk.
