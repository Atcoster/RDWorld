# Security Policy

## Plain-Language Overview

RepDomWorld is a **100% client-side 3D browser application** (like an offline map viewer and 3D city explorer that runs inside your browser). There is **no login, no user database, no backend API server, and no personal data collection**. All map tiles, 3D models, and textures live as static files and are rendered locally on your device.

Because there is no central server holding user secrets, the main security risks are:
1. **Serving local files safely** during development or static hosting (so a visitor cannot trick the web server into reading `.git/`, source files, or files outside the allowed asset folders).
2. **Keeping the browser UI safe from script injection (XSS)** when displaying street names, landmarks, or URL parameters.
3. **Keeping third-party packages and asset licenses clean** so no known vulnerable library or non-redistributable file ships in the app.

---

## Supported Versions & Scope

| Target | Version / Branch | Security Support Status |
|---|---|---|
| RepDomWorld Web App (`src/`, `index.html`, `dist/`) | `2.0.0` (`main` branch) | Supported |
| Local Static Launchers (`serve.py`, `vite.config.ts`) | `main` branch | Supported (development/local loopback use only) |
| Offline Build & Audit Tooling (`scripts/`, `tools/`, `tests/`) | `main` branch | Best-effort (offline developer tools, not shipped in `dist/`) |

---

## Security Posture

- **Static, Client-Only Runtime:** RepDomWorld has no server-side authentication, sessions, cookies, payment processing, or database.
- **No Telemetry or PII Collection:** The runtime does not collect, store, or transmit personal data to external servers. Browser `localStorage` is used strictly for bounds-checked, non-PII local preferences (`rdw_saved_player_pos_v1` for last walking position, `rdw_map_layer` for map layer selection, and `rdw_lang` for `es`/`en` UI language).
- **Zero Runtime CDN Script Dependencies:** All runtime JavaScript libraries (`three`, `@dimforge/rapier3d-compat`, `n8ao`, `postprocessing`, `polygon-clipping`, `three-mesh-bvh`, `earcut`, `rbush`) are bundled locally via Vite (`npm run build`), with no third-party runtime `<script>` tags.
- **Optional Satellite Tile Imagery:** By default all world tiles and 3D assets load from the local origin; when satellite imagery mode is active (`src/ui/mapSatelliteLayer.ts`, `src/world/satelliteImagery.ts`), the browser fetches read-only `<img>` tiles over HTTPS from Esri World Imagery (`server.arcgisonline.com`) or EOX Sentinel-2 (`tiles.maps.eox.at`).
- **Intentional Debug Hook (`window.__rdw`):** `src/app/debugApi.ts` attaches a client-side `window.__rdw` API for automated Playwright QA verification and local inspection. It accesses only in-browser 3D scene state and carries no credentials or server privileges.
- **External Links:** Outbound navigation links (such as Street View links to Google Maps in `index.html`) open with `target="_blank" rel="noopener noreferrer"` so external tabs cannot access the application window.

---

## Local Server & Deployment Warnings

> [!WARNING]
> `serve.py`, `jugar.bat`, `npm run dev`, and `npm run preview` are **local development and demo launchers only**. They bind to `127.0.0.1` (loopback) and are **not** hardened for direct exposure on the public internet.

If you host RepDomWorld publicly:
1. Run `npm run build` and deploy **only** the compiled `dist/` directory along with the static `world/` and `assets/` data directories (never expose `.git/`, `src/`, `tools/`, `tests/`, `.py`, or `.bat` files).
2. Serve over **HTTPS** behind a production static host or reverse proxy (such as Nginx, Cloudflare Pages, GitHub Pages, or Caddy).
3. Enforce standard HTTP security headers:
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: SAMEORIGIN`
   - `Referrer-Policy: no-referrer`
   - A restrictive `Content-Security-Policy` (`default-src 'self'`, disallowing unexpected third-party script origins).

---

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue with exploit details, proof-of-concept payloads, or sensitive findings. Public issues expose risks before a fix is available.

### How to Report Privately

1. Open **GitHub Security Advisories** for this repository:  
   `https://github.com/Atcoster/RDWorld/security/advisories/new`
2. If Private Vulnerability Reporting is unavailable, open a minimal public issue asking for a private contact channel **without** posting exploit details, payloads, or sensitive paths.

### What to Include

- Affected file path, component, or npm dependency.
- Clear steps to reproduce (for local server, browser runtime, or build pipeline issues).
- Potential impact (for example: path traversal, XSS, supply-chain risk, or exposed secret/asset).

### What to Expect

- Maintainers will review the report, verify impact and reachability, and prepare a fix on a private branch or patch release before public disclosure.
