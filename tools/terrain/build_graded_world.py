"""tools/terrain/build_graded_world.py — Generates bare-earth & road-carved elevation.bin."""
from __future__ import annotations

import json
import struct
import sys
from datetime import datetime, timezone
from pathlib import Path
import numpy as np

TOOLS_DIR = Path(__file__).resolve().parent.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from terrain.bare_earth import build_bare_earth_grid, load_cached_cop30
from terrain.road_grading import carve_roads_into_grid, collect_roads_in_bounds, _sample_grid
from terrain.terraces import (
    build_aprons_by_tile,
    merge_retaining_walls,
    patch_curated_steps,
    stamp_port_aprons,
)

ROOT = Path(__file__).resolve().parents[2]
WORLD_DIR = ROOT / "world" / "santo_domingo"
MANIFEST_PATH = WORLD_DIR / "manifest.json"
ELEVATION_PATH = WORLD_DIR / "elevation.bin"
FEATURES_PATH = WORLD_DIR / "egm_features.json"


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    tifs = load_cached_cop30()
    tr = manifest["tile_range"]
    ts = float(manifest.get("tile_size", 400.0))
    min_x, max_x = tr[0] * ts, (tr[1] + 1) * ts
    min_z, max_z = tr[2] * ts, (tr[3] + 1) * ts

    base_cols, base_rows = 1024, 736
    hi_cols, hi_rows = 1300, 1100
    hi_min_x, hi_max_x = 200.0, 2800.0
    hi_min_z, hi_max_z = -1600.0, 600.0

    print("[Terrain] Building bare-earth global grid (1024x736)...")
    base_grid, _, _, base_water = build_bare_earth_grid(tifs, min_x, max_x, min_z, max_z, base_cols, base_rows)
    base_roads = collect_roads_in_bounds(WORLD_DIR, min_x, max_x, min_z, max_z, max_cls=2)
    base_grid, _, _ = carve_roads_into_grid(base_grid, base_water, min_x, max_x, min_z, max_z, base_roads)

    print("[Terrain] Building 2.0m/cell urban hi-res grid (1300x1100)...")
    hi_grid, _, _, hi_water = build_bare_earth_grid(tifs, hi_min_x, hi_max_x, hi_min_z, hi_max_z, hi_cols, hi_rows)
    hi_roads = collect_roads_in_bounds(WORLD_DIR, hi_min_x, hi_max_x, hi_min_z, hi_max_z, max_cls=5)
    print(f"[Terrain] Carving {len(hi_roads)} urban road polylines flat cross-section...")
    hi_grid, _, cliff_edges = carve_roads_into_grid(hi_grid, hi_water, hi_min_x, hi_max_x, hi_min_z, hi_max_z, hi_roads)
    hi_grid = stamp_port_aprons(hi_grid, hi_water, hi_min_x, hi_max_x, hi_min_z, hi_max_z)
    print(f"[Terrain] Cliff break cells detected: {int(np.sum(cliff_edges))}")

    hdr = struct.pack(
        "<IIIIffffIIffffII",
        0x4D454452, 2,
        base_cols, base_rows, min_x, max_x, min_z, max_z,
        hi_cols, hi_rows, hi_min_x, hi_max_x, hi_min_z, hi_max_z, 0, 0,
    )
    ELEVATION_PATH.write_bytes(hdr + base_grid.astype(np.float32).tobytes() + hi_grid.astype(np.float32).tobytes())
    size_mb = ELEVATION_PATH.stat().st_size / (1024 * 1024)
    print(f"[Terrain] Wrote {ELEVATION_PATH} ({size_mb:.2f} MB)")

    features = json.loads(FEATURES_PATH.read_text(encoding="utf-8"))
    features["schemaVersion"] = 2
    features["generatedUtc"] = datetime.now(timezone.utc).isoformat()
    features["retainingWallsByTile"] = merge_retaining_walls(features.get("retainingWallsByTile", {}))
    features["stepsByTile"] = patch_curated_steps(features.get("stepsByTile", {}))
    features["portApronsByTile"] = build_aprons_by_tile()
    FEATURES_PATH.write_text(json.dumps(features, indent=2), encoding="utf-8")

    manifest["elevation"] = {
        "file": "elevation.bin", "version": 2, "verticalDatum": "EGM2008",
        "cols": base_cols, "rows": base_rows, "minX": min_x, "maxX": max_x, "minZ": min_z, "maxZ": max_z,
        "hiCols": hi_cols, "hiRows": hi_rows, "hiMinX": hi_min_x, "hiMaxX": hi_max_x, "hiMinZ": hi_min_z, "hiMaxZ": hi_max_z,
        "waterY": 0.0,
        "source": "Bare-Earth Copernicus DEM GLO-30 (EGM2008) + 2.0m/cell Civil Road Carving & Port Terraces",
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Verify exact Shot 1, Shot 2 & Upper Zona Colonial heights
    y_shot1 = _sample_grid(hi_grid, hi_min_x, hi_max_x, hi_min_z, hi_max_z, 1874.6, -652.2)
    y_shot2_l = _sample_grid(hi_grid, hi_min_x, hi_max_x, hi_min_z, hi_max_z, 1831.0, -637.8)
    y_shot2_c = _sample_grid(hi_grid, hi_min_x, hi_max_x, hi_min_z, hi_max_z, 1840.0, -637.8)
    y_shot2_r = _sample_grid(hi_grid, hi_min_x, hi_max_x, hi_min_z, hi_max_z, 1849.0, -637.8)
    y_upper = _sample_grid(hi_grid, hi_min_x, hi_max_x, hi_min_z, hi_max_z, 1790.0, -637.8)
    print(f"[Diag] Shot1 DonDiego (1874.6,-652.2): {y_shot1:.2f}m")
    print(f"[Diag] Shot2 Caamano cross-section: L={y_shot2_l:.2f}m C={y_shot2_c:.2f}m R={y_shot2_r:.2f}m (diff={abs(y_shot2_l - y_shot2_r):.3f}m)")
    print(f"[Diag] Upper Zona Colonial plateau (1790,-637.8): {y_upper:.2f}m")


if __name__ == "__main__":
    main()
