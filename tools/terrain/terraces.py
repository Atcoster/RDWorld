"""tools/terrain/terraces.py — Port aprons & masonry retaining walls."""
from __future__ import annotations

import math
import sys
from pathlib import Path
import numpy as np
import shapely.geometry as sg

TOOLS_DIR = Path(__file__).resolve().parent.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
import build_2026_world as b26

# Paved concrete port aprons & waterfront plazas matching aerial Santo Domingo
PORT_APRONS = [
    {
        "id": "apron_don_diego",
        "name": "Puerto Don Diego Concrete Apron",
        "kind": "port_concrete",
        "y": 2.92,
        "pts": [
            [1856.0, -736.0], [1895.0, -738.0], [1906.0, -688.0],
            [1921.0, -544.0], [1935.0, -470.0], [1956.0, -412.0],
            [1918.0, -412.0], [1904.0, -476.0], [1886.0, -536.0],
            [1858.0, -616.0], [1849.0, -648.0], [1852.0, -692.0],
        ],
    },
    {
        "id": "apron_plaza_espana_puerto",
        "name": "Avenida del Puerto Waterfront Apron",
        "kind": "port_concrete",
        "y": 2.95,
        "pts": [
            [1920.0, -412.0], [1956.0, -412.0], [2009.0, -278.0],
            [2012.0, -182.0], [1972.0, -182.0], [1962.0, -275.0],
            [1932.0, -356.0],
        ],
    },
    {
        "id": "apron_sans_souci",
        "name": "Terminal Turística Sans Soucí Apron",
        "kind": "port_concrete",
        "y": 2.65,
        "pts": [
            [2372.0, -192.0], [2518.0, -192.0], [2518.0, -28.0], [2372.0, -28.0],
        ],
    },
]

CURATED_RETAINING_WALLS = [
    {
        "id": 991001,
        "kind": "retaining_wall",
        "pts": [
            [1834.5, -900.0], [1840.5, -800.0], [1796.5, -740.0],
            [1796.5, -680.0], [1801.5, -650.0], [1817.0, -620.0],
            [1835.0, -590.0], [1844.5, -560.0],
            [1874.5, -490.0], [1908.5, -410.0], [1940.5, -320.0], [1950.5, -200.0],
        ],
    },
    {
        "id": 991002,
        "kind": "city_wall",
        "pts": [[1842.0, -355.0], [1848.0, -295.0], [1846.0, -235.0]],
    },
    {
        "id": 991003,
        "kind": "retaining_wall",
        "pts": [[1515.0, 46.0], [1565.0, 46.0], [1625.0, 38.0]],
    },
]


def stamp_port_aprons(
    grid: np.ndarray, in_water: np.ndarray, min_x: float, max_x: float, min_z: float, max_z: float
) -> np.ndarray:
    rows, cols = grid.shape
    dx = (max_x - min_x) / (cols - 1)
    dz = (max_z - min_z) / (rows - 1)
    out = grid.copy()
    for ap in PORT_APRONS:
        poly = sg.Polygon(ap["pts"])
        minx, minz, maxx, maxz = poly.bounds
        c0 = max(0, int(math.floor((minx - min_x) / dx)))
        c1 = min(cols - 1, int(math.ceil((maxx - min_x) / dx)))
        r0 = max(0, int(math.floor((minz - min_z) / dz)))
        r1 = min(rows - 1, int(math.ceil((maxz - min_z) / dz)))
        from shapely import prepared
        prep = prepared.prep(poly)
        for rr in range(r0, r1 + 1):
            wz = min_z + rr * dz
            for cc in range(c0, c1 + 1):
                if in_water[rr, cc]:
                    continue
                wx = min_x + cc * dx
                if prep.contains(sg.Point(wx, wz)):
                    out[rr, cc] = float(ap["y"])
    return out


def build_aprons_by_tile() -> dict[str, list]:
    by_tile: dict[str, list] = {}
    for ap in PORT_APRONS:
        poly = sg.Polygon(ap["pts"])
        minx, minz, maxx, maxz = poly.bounds
        tx0, tx1 = int(math.floor(minx / b26.TILE_SIZE)), int(math.floor(maxx / b26.TILE_SIZE))
        tz0, tz1 = int(math.floor(minz / b26.TILE_SIZE)), int(math.floor(maxz / b26.TILE_SIZE))
        for tx in range(tx0, tx1 + 1):
            for tz in range(tz0, tz1 + 1):
                tile_box = sg.box(tx * b26.TILE_SIZE, tz * b26.TILE_SIZE, (tx + 1) * b26.TILE_SIZE, (tz + 1) * b26.TILE_SIZE)
                clipped = poly.intersection(tile_box)
                if clipped.is_empty:
                    continue
                geoms = [clipped] if isinstance(clipped, sg.Polygon) else list(clipped.geoms)
                for g in geoms:
                    if not isinstance(g, sg.Polygon) or g.area < 4.0:
                        continue
                    coords = [[round(float(x), 2), round(float(z), 2)] for x, z in list(g.exterior.coords)[:-1]]
                    by_tile.setdefault(f"{tx}_{tz}", []).append({
                        "id": ap["id"],
                        "name": ap["name"],
                        "kind": ap["kind"],
                        "y": ap["y"],
                        "pts": coords,
                    })
    return by_tile


def merge_retaining_walls(existing_walls_by_tile: dict[str, list]) -> dict[str, list]:
    out: dict[str, list] = {}
    for k, arr in existing_walls_by_tile.items():
        kept = [w for w in arr if w.get("id") not in (991001, 991002, 991003)]
        if kept:
            out[k] = kept
    for w in CURATED_RETAINING_WALLS:
        pts = w["pts"]
        # Register across every tile the wall touches so straddling tiles always build it cleanly
        seen_tiles = set()
        for i in range(len(pts) - 1):
            ax, az = pts[i]
            bx, bz = pts[i + 1]
            for s in range(0, 11):
                t = s / 10.0
                wx = ax + (bx - ax) * t
                wz = az + (bz - az) * t
                k = f"{int(math.floor(wx / b26.TILE_SIZE))}_{int(math.floor(wz / b26.TILE_SIZE))}"
                if k not in seen_tiles:
                    seen_tiles.add(k)
                    out.setdefault(k, []).append(w)
    return out


def patch_curated_steps(steps_by_tile: dict[str, list]) -> dict[str, list]:
    """Align Escalinata 990002 into the open 16m passage between B[11] and B[51]."""
    out = {k: list(v) for k, v in steps_by_tile.items()}
    for k, arr in out.items():
        for i, st in enumerate(arr):
            if st.get("id") == 990002:
                updated = dict(st)
                updated["pts"] = [[1836.0, -552.0], [1853.0, -553.0]]
                arr[i] = updated
    return out
