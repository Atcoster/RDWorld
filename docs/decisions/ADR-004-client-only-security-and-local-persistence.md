# ADR-004: Client-Only Static Architecture, Local Server Hardening, and Browser Persistence

## Status
Accepted

## Date
2026-12-17

## Context
> **In plain words:** RepDomWorld has no user accounts, passwords, or backend database—everything runs right inside your web browser. To keep players safe, we only save your last walking spot locally on your own device, and we lock down our local test servers so they only share game files and never expose private project folders.

RepDomWorld is a client-side WebGL application served as static files (`dist/`, `world/`, `assets/`) without a custom backend API or user authentication. However, several client and local-tooling surfaces require explicit security boundaries:
1. **Local file serving (`vite.config.ts`, `serve.py`):** During local development and standalone offline play, the server exposes `world/` and `assets/` alongside the app bundle. Unrestricted static serving risks directory listing exposure, path traversal (`..`), or leaking `.git/`, `src/`, or `.py` tooling scripts.
2. **Client persistence & URL hooks (`src/app/playerPersistence.ts`, `src/app/domRefs.ts`):** The app saves the player's last coordinates (`rdw_saved_player_pos_v1` in `localStorage`) and reads query parameters (`?landmark=`, `?time=`, `?weather=`, `?drive=1`, `?view=top`/`?satellite=1`, `?autotest=1`).
3. **External imagery & map links:** Satellite terrain textures fetch public tiles from Esri World Imagery / EOX Sentinel-2, and landmark cards link out to Google Maps Street View (`target="_blank"`).
4. **Supply-chain & asset hygiene:** Competing lockfiles or restricted Mixamo binaries (`assets/Soldier.glb`) undermine reproducible, legally clean public releases.

## Decision
Enforce a strict **client-only static security posture** with hardened local servers and bounded local persistence:
1. **Zero backend, zero secrets, zero PII:** RepDomWorld never collects, transmits, or stores user credentials, tokens, or personal data. All telemetry (`FPS`, `drawCalls`, `triangles`) stays local in memory (`StudioDrawer` and `window.__rdw`).
2. **Allowlisted static serving (`vite.config.ts`, `serve.py`):**
   - Static asset middlewares strictly restrict access to approved public asset prefixes (`world/`, `assets/`, `docs/`, `vendor/` in Vite; `dist/index.html`, `assets/`, `world/` in `serve.py`), canonicalize paths to prevent traversal and sibling-prefix bypasses, handle malformed URI encodings safely, disable directory listings, and attach security headers (`X-Content-Type-Options: nosniff`, etc.).
3. **Validated local-only persistence (`src/app/playerPersistence.ts`):**
   - Only non-sensitive gameplay state (`{ x, z, facing, savedAt }` under `rdw_saved_player_pos_v1`) is stored in `window.localStorage`, strictly validated on load (`Number.isFinite`, world bounds `|x| <= 16000`, `|z| <= 16000`, and non-water surface check on boot).
4. **Safe DOM & external link hygiene (`index.html`, `src/`):**
   - External links use `rel="noopener noreferrer"`; user-controlled strings from query params or OSM tags are sanitized/validated (`clamp`, finite checks, known enum lookups) rather than evaluated as code (`eval` / `new Function` prohibited).
5. **Single lockfile & clean dependency tree:** Standardize on `package-lock.json` (`npm`) and remove unused competing lockfiles and deprecated Mixamo binaries.

## Alternatives Considered

### Add a Node/Python backend API for saving user state or streaming tiles
- **Pros:** Centralized user profiles and server-side spatial queries.
- **Cons:** Introduces hosting costs, auth/session attack surface, database maintenance, and breaks zero-setup offline play via `serve.py` / static hosting.
- **Rejected:** A pure static client-side bundle is simpler, safer, and deployable on any static CDN or local Python server.

### Leave Python `SimpleHTTPRequestHandler` serving the whole repository root
- **Pros:** Three fewer lines of Python in `serve.py`.
- **Cons:** Exposes `.git/`, `src/`, `tools/`, and directory listings on localhost if bound or accessed unexpectedly, and risks path-normalization inconsistencies.
- **Rejected:** Explicit allowlist routing and security headers eliminate unnecessary exposure at zero runtime cost.

## Consequences
- **Positive:** Negligible server-side attack surface—no auth tokens, cookies, databases, or server-side command execution exist in the runtime app.
- **Positive:** Players can resume where they left off offline without accounts, and invalid/water-trapped saved coordinates self-heal to Zona Colonial (`catedral_primada`).
- **Trade-off:** Saved positions are per-browser/per-origin only and do not sync across devices.
- **Trade-off:** Any new static asset directory added at the repository root must be explicitly added to the allowlists in `vite.config.ts` and `serve.py` before the browser can fetch from it.
