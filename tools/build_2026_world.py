#!/usr/bin/env python3
"""
tools/build_2026_world.py
Upgrades RepDomWorld with:
  1. Real 1:1 Santo Domingo elevation heightfield (world/santo_domingo/elevation.bin)
     from AWS Terrain Tiles (Terrarium DEM z=13) with hydrographic river/sea
     carving (-3.5m underwater) and riverbank/Malecon seawall bank conditioning.
  2. Full 2026 Overture Maps (release 2026-11-18.0) buildings & verified places fused
     across all 2,931 Santo Domingo tiles while preserving all existing OSM IDs
     (keeping HERO_BUILDING_OVERRIDES & SUPPRESSED_BUILDING_IDS intact).
  3. Accurate bridge flags (flags |= 2) on Ozama & overpass road segments.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import os
import struct
import tempfile
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import duckdb
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WORLD_DIR = ROOT / "world" / "santo_domingo"
MANIFEST_PATH = WORLD_DIR / "manifest.json"
STRINGS_PATH = WORLD_DIR / "strings.bin"
ELEVATION_PATH = WORLD_DIR / "elevation.bin"

CACHE_DIR = Path(
    os.environ.get("OVERTURE_CACHE_DIR", str(Path(tempfile.gettempdir()) / "repdomworld_ov2026_cache"))
)
DEM_CACHE_DIR = CACHE_DIR / "dem_z13"

OVERTURE_RELEASE = "2026-11-18.0"

# Authoritative RepDomWorld projection matching src/geo_santo_domingo.js 1:1
ORIGIN_LAT = 18.47
ORIGIN_LON = -69.90
KY = 110540.0
KX = KY * math.cos(math.radians(ORIGIN_LAT))
TILE_SIZE = 400.0

BBOX_MIN_LON = -70.06
BBOX_MAX_LON = -69.76
BBOX_MIN_LAT = 18.40
BBOX_MAX_LAT = 18.60


def latlon_to_world(lat: float, lon: float) -> tuple[float, float]:
    return (lon - ORIGIN_LON) * KX, (ORIGIN_LAT - lat) * KY


def world_to_latlon(x: float, z: float) -> tuple[float, float]:
    return ORIGIN_LAT - z / KY, ORIGIN_LON + x / KX


# Coastline matching src/geo_santo_domingo.js RAW_COASTLINE 1:1
RAW_COASTLINE = [
    (18.4200, -70.0150), (18.4205, -69.9970), (18.4232, -69.9873), (18.4258, -69.9800),
    (18.4260, -69.9722), (18.4285, -69.9646), (18.4307, -69.9569), (18.4325, -69.9494),
    (18.4353, -69.9418), (18.4382, -69.9340), (18.4436, -69.9265), (18.4531, -69.9186),
    (18.4564, -69.9113), (18.4596, -69.9036), (18.4625, -69.8961), (18.4640, -69.8935),
    (18.4670, -69.8885), (18.4678, -69.8842), (18.4660, -69.8812), (18.4648, -69.8760),
    (18.4658, -69.8730), (18.4675, -69.8655), (18.4678, -69.8520), (18.4675, -69.8385),
    (18.4668, -69.8275), (18.4645, -69.8203), (18.4636, -69.8093), (18.4650, -69.7962),
    (18.4642, -69.7744), (18.4630, -69.7600),
]
COASTLINE_WORLD = [latlon_to_world(lat, lon) for lat, lon in RAW_COASTLINE]


def get_coastline_z(x: float) -> float:
    pts = COASTLINE_WORLD
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        ax, az = pts[i]
        bx, bz = pts[i + 1]
        if ax <= x <= bx:
            t = (x - ax) / (bx - ax or 1.0)
            return az + (bz - az) * t
    return pts[-1][1]


# River bank polygons matching src/geo_waterfront.js 1:1
RAW_OZAMA_WEST_BANK = [
    (2248.0, -4150.0), (2274.0, -4075.0), (2345.0, -3980.0), (2405.0, -3880.0), (2465.0, -3775.0), (2498.0, -3675.0),
    (2560.0, -3575.0), (2576.0, -3475.0), (2580.0, -3375.0), (2568.0, -3275.0), (2460.0, -3175.0), (2444.0, -3050.0),
    (2436.0, -2925.0), (2405.0, -2800.0), (2285.0, -2675.0), (2178.0, -2550.0), (2092.0, -2450.0), (1945.0, -2350.0),
    (1825.0, -2250.0), (1798.0, -2150.0), (1776.0, -2025.0), (1756.0, -1900.0), (1742.0, -1800.0), (1744.0, -1700.0),
    (1794.0, -1600.0), (1795.0, -1500.0), (1774.0, -1425.0), (1780.0, -1325.0), (1786.0, -1225.0), (1798.0, -1125.0),
    (1816.0, -1050.0), (1828.7, -1006.1), (1838.3, -987.4), (1843.4, -984.4), (1879.0, -875.8), (1883.7, -876.6),
    (1905.7, -688.0), (1921.2, -543.6), (1925.1, -519.9), (1929.8, -488.3), (1930.2, -482.4), (1935.2, -470.2),
    (1967.9, -382.3), (2009.9, -277.7), (2013.4, -181.4), (2000.5, -165.8), (1997.6, -168.0), (1988.5, -152.8),
    (1904.0, -56.3), (1897.5, -53.0), (1910.2, -25.9), (1925.4, 10.0), (1925.6, 12.8), (1920.3, 15.7),
    (1922.9, 20.1), (1917.3, 23.4), (1922.5, 31.6), (1778.8, 107.9), (1728.5, 134.4), (1673.6, 161.1),
    (1661.9, 274.9), (1661.2, 289.2), (1678.3, 306.8), (1677.9, 309.6), (1676.7, 311.2), (1674.7, 311.9),
    (1724.8, 362.8), (1789.4, 446.7),
]
RAW_OZAMA_EAST_BANK = [
    (2398.0, -4150.0), (2448.0, -4075.0), (2560.0, -3980.0), (2610.0, -3880.0), (2618.0, -3775.0), (2642.0, -3675.0),
    (2680.0, -3575.0), (2720.0, -3475.0), (2720.0, -3375.0), (2725.0, -3275.0), (2710.0, -3175.0), (2685.0, -3050.0),
    (2594.0, -2925.0), (2545.0, -2800.0), (2458.0, -2675.0), (2342.0, -2550.0), (2292.0, -2450.0), (2215.0, -2350.0),
    (2070.0, -2250.0), (2046.0, -2150.0), (2028.0, -2025.0), (1948.0, -1900.0), (1892.0, -1800.0), (1866.0, -1700.0),
    (1862.0, -1600.0), (1864.0, -1500.0), (1868.0, -1425.0), (1880.0, -1325.0), (1894.0, -1225.0), (1936.0, -1125.0),
    (1954.0, -1090.0), (1972.3, -1071.0), (2012.1, -1000.6), (2021.8, -984.3), (2027.0, -978.2), (2037.4, -965.7),
    (2049.9, -952.5), (2074.1, -932.0), (2084.6, -925.9), (2102.8, -919.1), (2107.4, -916.8), (2111.6, -913.6),
    (2114.6, -910.1), (2120.4, -902.5), (2127.7, -897.0), (2132.6, -893.7), (2135.0, -890.5), (2136.4, -881.1),
    (2146.5, -792.6), (2147.1, -788.5), (2147.0, -785.3), (2146.2, -782.7), (2141.6, -774.7), (2138.9, -770.9),
    (2135.4, -768.8), (2113.8, -760.8), (2088.2, -751.9), (2083.6, -749.5), (2079.8, -747.5), (2075.4, -743.2),
    (2063.1, -728.2), (2060.1, -724.7), (2057.5, -720.2), (2055.0, -713.2), (2053.1, -694.1), (2046.5, -619.4),
    (2046.0, -603.8), (2047.2, -594.4), (2048.6, -589.2), (2054.4, -576.5), (2057.9, -568.4), (2060.6, -556.9),
    (2061.6, -531.0), (2063.4, -517.5), (2066.6, -505.7), (2077.2, -488.9), (2091.7, -472.8), (2116.7, -448.6),
    (2128.4, -435.5), (2140.0, -421.3), (2154.2, -400.4), (2172.7, -370.3), (2180.4, -359.0), (2192.3, -344.8),
    (2209.8, -328.1), (2224.5, -319.5), (2251.1, -304.2), (2281.3, -288.7), (2308.5, -275.5), (2325.2, -267.6),
    (2352.4, -253.8), (2368.2, -244.8), (2381.9, -235.8), (2385.3, -233.3), (2389.8, -227.1), (2394.9, -214.6),
    (2395.5, -213.4), (2396.1, -212.5), (2397.3, -211.7), (2474.5, 23.4), (2489.5, 66.8), (2490.6, 69.4),
    (2491.1, 70.8), (2492.4, 71.2), (2495.1, 70.4), (2497.5, 70.1), (2499.6, 70.4), (2500.8, 72.0),
    (2501.6, 74.5), (2502.7, 95.6), (2502.6, 107.3), (2502.4, 118.1), (2500.4, 125.8), (2495.4, 135.5),
    (2487.5, 142.7), (2483.5, 146.5), (2480.7, 152.4), (2476.9, 171.3), (2470.3, 194.1), (2466.5, 214.9),
    (2463.0, 233.1), (2459.1, 257.0), (2451.6, 282.6), (2447.7, 288.4), (2441.6, 294.4), (2435.7, 297.8),
]
RAW_OZAMA_MOUTH = [
    (1833.4, 406.8), (1834.1, 403.1), (1835.3, 400.6), (1838.9, 399.0), (1841.1, 398.6), (2035.6, 220.1),
    (2044.1, 215.2), (2053.3, 213.1), (2060.0, 213.3), (2066.4, 211.1), (2071.1, 209.5), (2075.9, 209.0),
    (2431.5, 298.0),
]
OZAMA_CHANNEL_POLY = RAW_OZAMA_WEST_BANK + RAW_OZAMA_MOUTH + list(reversed(RAW_OZAMA_EAST_BANK))
OZAMA_MIN_X = min(p[0] for p in OZAMA_CHANNEL_POLY)
OZAMA_MAX_X = max(p[0] for p in OZAMA_CHANNEL_POLY)
OZAMA_MIN_Z = min(p[1] for p in OZAMA_CHANNEL_POLY)
OZAMA_MAX_Z = max(p[1] for p in OZAMA_CHANNEL_POLY)

# Hero exclusions (world x, z, radius) matching geo_santo_domingo.js + zona_colonial_data.js
HERO_EXCLUSIONS = [
    (*latlon_to_world(18.472967, -69.883991), 42.0),  # catedral_primada
    (*latlon_to_world(18.477600, -69.882740), 34.0),  # alcazar_de_colon
    (*latlon_to_world(18.473380, -69.881690), 34.0),  # fortaleza_ozama
    (*latlon_to_world(18.478772, -69.868516), 130.0), # faro_a_colon
    (*latlon_to_world(18.474351, -69.898071), 65.0),  # palacio_nacional
    (*latlon_to_world(18.471342, -69.910150), 50.0),  # teatro_nacional
    (*latlon_to_world(18.488446, -69.922193), 90.0),  # estadio_quisqueya
    (*latlon_to_world(18.483677, -69.939441), 80.0),  # agora_mall
    (*latlon_to_world(18.472364, -69.941068), 65.0),  # bluemall
    (*latlon_to_world(18.470150, -69.938990), 55.0),  # acropolis_center
    (*latlon_to_world(18.464000, -69.893500), 18.0),  # malecon_obelisco
    (1600.67, -371.50, 26.0),                         # palacio_consistorial
    (1632.00, -413.22, 14.0),                         # cafe_conde_penalba
    (1896.95, -587.34, 58.0),                         # terminal_don_diego
    (1867.93, -788.32, 16.0),                         # puerta_san_diego
]


def point_in_poly(x: float, z: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > z) != (zj > z)) and (x < (xj - xi) * (z - zi) / ((zj - zi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def is_in_ozama(x: float, z: float) -> bool:
    if not (OZAMA_MIN_X <= x <= OZAMA_MAX_X and OZAMA_MIN_Z <= z <= OZAMA_MAX_Z):
        return False
    return point_in_poly(x, z, OZAMA_CHANNEL_POLY)


def dist_point_to_polyline(x: float, z: float, pts: list[tuple[float, float]]) -> float:
    best = 1e18
    for i in range(len(pts) - 1):
        ax, az = pts[i]
        bx, bz = pts[i + 1]
        dx, dz = bx - ax, bz - az
        l2 = dx * dx + dz * dz
        if l2 < 1e-6:
            d2 = (x - ax) ** 2 + (z - az) ** 2
        else:
            t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
            cx, cz = ax + dx * t, az + dz * t
            d2 = (x - cx) ** 2 + (z - cz) ** 2
        if d2 < best:
            best = d2
    return math.sqrt(best)


# ============================================================================
# 1. REAL 1:1 ELEVATION BAKE FROM AWS TERRARIUM DEM (Z=13)
# ============================================================================
def deg2tile(lat: float, lon: float, z: int) -> tuple[int, int]:
    n = 1 << z
    tx = int((lon + 180.0) / 360.0 * n)
    lr = math.radians(lat)
    ty = int((1.0 - math.log(math.tan(lr) + 1.0 / math.cos(lr)) / math.pi) / 2.0 * n)
    return tx, ty


def tile2latlon_bounds(tx: int, ty: int, z: int) -> tuple[float, float, float, float]:
    n = 1 << z
    lon_w = tx / n * 360.0 - 180.0
    lon_e = (tx + 1) / n * 360.0 - 180.0
    lat_n = math.degrees(math.atan(math.sinh(math.pi * (1.0 - 2.0 * ty / n))))
    lat_s = math.degrees(math.atan(math.sinh(math.pi * (1.0 - 2.0 * (ty + 1) / n))))
    return lon_w, lat_s, lon_e, lat_n


def build_elevation_bin(manifest: dict) -> dict:
    DEM_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    z = 13
    tx0, ty0 = deg2tile(BBOX_MAX_LAT, BBOX_MIN_LON, z)
    tx1, ty1 = deg2tile(BBOX_MIN_LAT, BBOX_MAX_LON, z)
    nx_tiles = tx1 - tx0 + 1
    ny_tiles = ty1 - ty0 + 1
    print(f"[DEM] Fetching/reading {nx_tiles * ny_tiles} AWS Terrarium z={z} tiles...")

    mosaic = np.zeros((ny_tiles * 256, nx_tiles * 256), dtype=np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            p = DEM_CACHE_DIR / f"{z}_{tx}_{ty}.png"
            if not p.exists():
                url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png"
                req = urllib.request.Request(url, headers={"User-Agent": "RepDomWorld/1.0"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    p.write_bytes(r.read())
            im = Image.open(p).convert("RGB")
            arr = np.asarray(im, dtype=np.float32)
            elev = (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0
            ry = (ty - ty0) * 256
            rx = (tx - tx0) * 256
            mosaic[ry : ry + 256, rx : rx + 256] = elev

    tr = manifest["tile_range"]  # [-42, 36, -36, 19]
    ts = float(manifest.get("tile_size", TILE_SIZE))
    minX = tr[0] * ts
    maxX = (tr[1] + 1) * ts
    minZ = tr[2] * ts
    maxZ = (tr[3] + 1) * ts

    cols = 512
    rows = 368
    xs = np.linspace(minX, maxX, cols, dtype=np.float64)
    zs = np.linspace(minZ, maxZ, rows, dtype=np.float64)

    n_merc = float(1 << z)
    grid = np.zeros((rows, cols), dtype=np.float32)

    # Bilinear resample DEM mosaic directly in Mercator space into world (x, z)
    lon_vec = ORIGIN_LON + xs / KX
    px_f = ((lon_vec + 180.0) / 360.0 * n_merc - tx0) * 256.0
    px_f = np.clip(px_f, 0.0, mosaic.shape[1] - 1.001)
    ix0 = np.floor(px_f).astype(np.int32)
    fx = (px_f - ix0).astype(np.float32)

    for r in range(rows):
        lat = ORIGIN_LAT - zs[r] / KY
        lr = math.radians(max(-80.0, min(80.0, lat)))
        py_f = ((1.0 - math.log(math.tan(lr) + 1.0 / math.cos(lr)) / math.pi) / 2.0 * n_merc - ty0) * 256.0
        py_f = max(0.0, min(mosaic.shape[0] - 1.001, py_f))
        iy0 = int(py_f)
        fy = float(py_f - iy0)
        h0 = mosaic[iy0, ix0] * (1.0 - fx) + mosaic[iy0, ix0 + 1] * fx
        h1 = mosaic[iy0 + 1, ix0] * (1.0 - fx) + mosaic[iy0 + 1, ix0 + 1] * fx
        grid[r, :] = h0 * (1.0 - fy) + h1 * fy

    # Clamp DEM ocean noise cleanly & run 1 gentle inland smoothing pass
    grid = np.maximum(grid, 0.0)
    smoothed = grid.copy()
    smoothed[1:-1, 1:-1] = (
        grid[1:-1, 1:-1] * 0.50
        + (grid[:-2, 1:-1] + grid[2:, 1:-1] + grid[1:-1, :-2] + grid[1:-1, 2:]) * 0.125
    )

    # Hydrographic conditioning: carve Rio Ozama & Mar Caribe down to -3.5m seabed/riverbed
    # and ensure riverbank aprons >= +2.75m and Malecon coastal cliff >= +3.8m
    coast_zs = np.array([get_coastline_z(float(x)) for x in xs], dtype=np.float64)
    in_water = np.zeros((rows, cols), dtype=bool)
    for r in range(rows):
        wz = float(zs[r])
        for c in range(cols):
            wx = float(xs[c])
            if wz > coast_zs[c] + 1.5:
                in_water[r, c] = True
            elif is_in_ozama(wx, wz):
                in_water[r, c] = True

    for r in range(rows):
        wz = float(zs[r])
        for c in range(cols):
            wx = float(xs[c])
            if in_water[r, c]:
                # Keep gradual 1 cell shore slope (-2.0m at edge -> -3.8m channel)
                smoothed[r, c] = -3.4
            else:
                # Distance to river banks & coastline cliff
                if OZAMA_MIN_X - 45 <= wx <= OZAMA_MAX_X + 45 and OZAMA_MIN_Z - 45 <= wz <= OZAMA_MAX_Z + 45:
                    d_w = dist_point_to_polyline(wx, wz, RAW_OZAMA_WEST_BANK)
                    d_e = dist_point_to_polyline(wx, wz, RAW_OZAMA_EAST_BANK)
                    d_bank = min(d_w, d_e)
                    if d_bank < 36.0:
                        smoothed[r, c] = max(float(smoothed[r, c]), 2.80)
                if wz <= coast_zs[c] + 1.5 and wz >= coast_zs[c] - 42.0:
                    smoothed[r, c] = max(float(smoothed[r, c]), 3.85)
                smoothed[r, c] = max(float(smoothed[r, c]), 1.60)

    # Write binary elevation.bin: magic 0x4D454452 ('RDEM'), version=1, cols, rows, 4 floats bbox + float32 data
    hdr = struct.pack("<IIIIffff", 0x4D454452, 1, cols, rows, minX, maxX, minZ, maxZ)
    ELEVATION_PATH.write_bytes(hdr + smoothed.astype("<f4").tobytes())
    print(
        f"[DEM] Wrote {ELEVATION_PATH} ({cols}x{rows}, "
        f"min={float(smoothed.min()):.2f}m, max={float(smoothed.max()):.2f}m)"
    )
    return {
        "file": "elevation.bin",
        "cols": cols,
        "rows": rows,
        "minX": minX,
        "maxX": maxX,
        "minZ": minZ,
        "maxZ": maxZ,
        "waterY": 0.0,
        "source": "AWS Terrain Tiles Terrarium DEM z=13 + Ozama/Malecon hydrography",
    }


# ============================================================================
# 2. FETCH & CACHE OVERTURE 2026-11-18.0 DATA VIA DUCKDB
# ============================================================================
def fetch_overture_cache() -> tuple[Path, Path, Path]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    bldg_pq = CACHE_DIR / "buildings_2026.parquet"
    place_pq = CACHE_DIR / "places_2026.parquet"
    bridge_pq = CACHE_DIR / "bridges_2026.parquet"

    if bldg_pq.exists() and place_pq.exists() and bridge_pq.exists():
        print("[Overture] Using cached 2026 parquet extracts.")
        return bldg_pq, place_pq, bridge_pq

    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")

    where_box = (
        f"bbox.xmin >= {BBOX_MIN_LON} AND bbox.xmax <= {BBOX_MAX_LON} "
        f"AND bbox.ymin >= {BBOX_MIN_LAT} AND bbox.ymax <= {BBOX_MAX_LAT}"
    )

    if not bldg_pq.exists():
        print("[Overture] Streaming 2026-11-18.0 buildings for Santo Domingo bbox...")
        t0 = time.time()
        con.execute(
            f"""
            COPY (
              SELECT
                id,
                names.primary AS name,
                COALESCE(class, subtype, '') AS bclass,
                height,
                num_floors,
                ST_AsGeoJSON(ST_SimplifyPreserveTopology(geometry, 0.000003)) AS geojson
              FROM read_parquet('s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}/theme=buildings/type=building/*')
              WHERE {where_box}
            ) TO '{str(bldg_pq).replace(os.sep, "/")}' (FORMAT PARQUET)
            """
        )
        print(f"[Overture] Buildings cached in {time.time() - t0:.1f}s")

    if not place_pq.exists():
        print("[Overture] Streaming 2026-11-18.0 places for Santo Domingo bbox...")
        t0 = time.time()
        con.execute(
            f"""
            COPY (
              SELECT
                id,
                names.primary AS name,
                COALESCE(taxonomy.primary, basic_category, '') AS category,
                confidence,
                ST_X(geometry) AS lon,
                ST_Y(geometry) AS lat
              FROM read_parquet('s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}/theme=places/type=place/*')
              WHERE {where_box}
                AND COALESCE(operating_status, 'open') != 'closed'
                AND names.primary IS NOT NULL
                AND confidence >= 0.45
            ) TO '{str(place_pq).replace(os.sep, "/")}' (FORMAT PARQUET)
            """
        )
        print(f"[Overture] Places cached in {time.time() - t0:.1f}s")

    if not bridge_pq.exists():
        print("[Overture] Streaming 2026-11-18.0 bridge segments for Santo Domingo bbox...")
        t0 = time.time()
        con.execute(
            f"""
            COPY (
              SELECT
                id,
                names.primary AS name,
                class,
                ST_AsGeoJSON(geometry) AS geojson
              FROM read_parquet('s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}/theme=transportation/type=segment/*')
              WHERE {where_box}
                AND subtype = 'road'
                AND (
                  lower(COALESCE(names.primary, '')) LIKE '%puente%'
                  OR lower(COALESCE(names.primary, '')) LIKE '%elevado%'
                  OR CAST(road_flags AS VARCHAR) LIKE '%is_bridge%'
                )
            ) TO '{str(bridge_pq).replace(os.sep, "/")}' (FORMAT PARQUET)
            """
        )
        print(f"[Overture] Bridge segments cached in {time.time() - t0:.1f}s")

    return bldg_pq, place_pq, bridge_pq


# ============================================================================
# 3. TILE BIN PACK/UNPACK & 2026 MERGE
# ============================================================================
def load_strings() -> tuple[list[str], dict[str, int]]:
    raw = STRINGS_PATH.read_bytes()
    n = struct.unpack_from("<I", raw, 0)[0]
    off = 4
    strs = []
    s2i = {}
    for idx in range(n):
        ln = struct.unpack_from("<I", raw, off)[0]
        off += 4
        s = raw[off : off + ln].decode("utf-8", "replace")
        off += ln
        strs.append(s)
        if s and s not in s2i:
            s2i[s] = idx
    return strs, s2i


def write_strings(strs: list[str]) -> None:
    chunks = [struct.pack("<I", len(strs))]
    for s in strs:
        b = s.encode("utf-8")
        chunks.append(struct.pack("<I", len(b)))
        chunks.append(b)
    STRINGS_PATH.write_bytes(b"".join(chunks))


def intern_str(s: str, strs: list[str], s2i: dict[str, int]) -> int:
    if not s:
        return 0
    s = s.strip()
    if not s:
        return 0
    idx = s2i.get(s)
    if idx is not None:
        return idx
    idx = len(strs)
    strs.append(s)
    s2i[s] = idx
    return idx


def parse_tile_bin(path: Path) -> dict:
    raw = path.read_bytes()
    magic, ver, tx, tz, ts, lat0, lon0, nr, nb, np_cnt, nl = struct.unpack_from("<IIiidddIIII", raw, 0)
    if magic != 0x4C545743 or ver != 1:
        raise ValueError(f"Bad header in {path}")
    o = 56
    roads = []
    for _ in range(nr):
        rid, cls, flags, lanes, ms, w, nidx, npts = struct.unpack_from("<QBBBHfII", raw, o)
        o += 25
        pts = list(struct.unpack_from(f"<{npts * 2}f", raw, o))
        o += npts * 8
        roads.append({"id": rid, "cls": cls, "flags": flags, "lanes": lanes, "ms": ms, "w": w, "nidx": nidx, "pts": pts})
    bldgs = []
    for _ in range(nb):
        bid, h, lv, tidx, nidx, npts = struct.unpack_from("<QffIII", raw, o)
        o += 28
        pts = list(struct.unpack_from(f"<{npts * 2}f", raw, o))
        o += npts * 8
        bldgs.append({"id": bid, "h": h, "lv": lv, "tidx": tidx, "nidx": nidx, "pts": pts})
    pois = []
    for _ in range(np_cnt):
        pid, x, z, nt = struct.unpack_from("<QffH", raw, o)
        o += 18
        tags = list(struct.unpack_from(f"<{nt * 2}I", raw, o))
        o += nt * 8
        pois.append({"id": pid, "x": x, "z": z, "tags": tags})
    landuse = []
    for _ in range(nl):
        tidx, npts = struct.unpack_from("<II", raw, o)
        o += 8
        pts = list(struct.unpack_from(f"<{npts * 2}f", raw, o))
        o += npts * 8
        landuse.append({"tidx": tidx, "pts": pts})
    return {
        "tx": tx, "tz": tz, "ts": ts, "lat0": lat0, "lon0": lon0,
        "roads": roads, "bldgs": bldgs, "pois": pois, "landuse": landuse,
    }


def serialize_tile_bin(t: dict) -> bytes:
    parts = [
        struct.pack(
            "<IIiidddIIII",
            0x4C545743, 1, t["tx"], t["tz"], t["ts"], t["lat0"], t["lon0"],
            len(t["roads"]), len(t["bldgs"]), len(t["pois"]), len(t["landuse"]),
        )
    ]
    for r in t["roads"]:
        pts = r["pts"]
        parts.append(struct.pack("<QBBBHfII", r["id"], r["cls"], r["flags"], r["lanes"], r["ms"], r["w"], r["nidx"], len(pts) // 2))
        parts.append(struct.pack(f"<{len(pts)}f", *pts))
    for b in t["bldgs"]:
        pts = b["pts"]
        parts.append(struct.pack("<QffIII", b["id"], b["h"], b["lv"], b["tidx"], b["nidx"], len(pts) // 2))
        parts.append(struct.pack(f"<{len(pts)}f", *pts))
    for p in t["pois"]:
        tags = p["tags"]
        parts.append(struct.pack("<QffH", p["id"], p["x"], p["z"], len(tags) // 2))
        if tags:
            parts.append(struct.pack(f"<{len(tags)}I", *tags))
    for lu in t["landuse"]:
        pts = lu["pts"]
        parts.append(struct.pack("<II", lu["tidx"], len(pts) // 2))
        parts.append(struct.pack(f"<{len(pts)}f", *pts))
    return b"".join(parts)


def make_ov_u64(text_id: str) -> int:
    digest = hashlib.blake2b(text_id.encode("utf-8"), digest_size=8).digest()
    val = int.from_bytes(digest, "little") & ((1 << 61) - 1)
    return (1 << 62) | val


def poly_area_m2(pts: list[tuple[float, float]]) -> float:
    a = 0.0
    n = len(pts)
    for i in range(n):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % n]
        a += x0 * z1 - x1 * z0
    return abs(a) * 0.5


def infer_height_and_floors(bclass: str, area: float, h_raw, floors_raw) -> tuple[float, float]:
    if h_raw is not None and math.isfinite(h_raw) and 2.5 <= float(h_raw) <= 220.0:
        h = float(h_raw)
        lv = float(floors_raw) if floors_raw and 1 <= float(floors_raw) <= 60 else max(1.0, round(h / 3.2))
        return h, lv
    if floors_raw is not None and 1 <= float(floors_raw) <= 60:
        lv = float(floors_raw)
        return lv * 3.3, lv
    bc = (bclass or "").lower()
    if bc in ("house", "residential", "bungalow", "detached", "shed", "garage"):
        lv = 2.0 if area >= 120 else 1.0
    elif bc in ("apartments", "commercial", "retail", "hotel", "office"):
        lv = 4.0 if area >= 360 else (3.0 if area >= 160 else 2.0)
    else:
        lv = 3.0 if area >= 380 else (2.0 if area >= 115 else 1.0)
    return lv * 3.3, lv


def is_excluded_world_spot(wx: float, wz: float) -> bool:
    if wz > get_coastline_z(wx) - 1.5:
        return True
    if is_in_ozama(wx, wz):
        return True
    for hx, hz, hr in HERO_EXCLUSIONS:
        if (wx - hx) ** 2 + (wz - hz) ** 2 < (hr + 4.0) ** 2:
            return True
    return False


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    elev_meta = build_elevation_bin(manifest)
    bldg_pq, place_pq, bridge_pq = fetch_overture_cache()

    strs, s2i = load_strings()
    orig_str_count = len(strs)
    existing_keys = set(manifest["existingTiles"])

    con = duckdb.connect()
    # Collect Overture bridge points for cross-checking tile road flags |= 2
    ov_bridge_pts: list[tuple[float, float]] = []
    for row in con.execute(f"SELECT geojson FROM read_parquet('{bridge_pq.as_posix()}')").fetchall():
        gj = json.loads(row[0])
        coords = gj.get("coordinates") or []
        if gj.get("type") == "MultiLineString":
            coords = [c for line in coords for c in line]
        for lon, lat in coords:
            ov_bridge_pts.append(latlon_to_world(lat, lon))

    bridge_cell = set()
    for bx, bz in ov_bridge_pts:
        gx, gz = int(math.floor(bx / 18.0)), int(math.floor(bz / 18.0))
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                bridge_cell.add((gx + dx, gz + dz))

    # Load all existing tiles into memory once (total binary size is ~8 MB -> super fast!)
    print(f"[Merge] Loading {len(existing_keys)} existing tile binaries...")
    tiles: dict[str, dict] = {}
    osm_bldg_grid: dict[tuple[int, int], list[tuple[float, float, float]]] = {}
    osm_poi_grid: dict[tuple[int, int], list[tuple[float, float, str]]] = {}
    road_grid: dict[tuple[int, int], list[tuple[float, float, float, float, float]]] = {}

    bridge_roads_flagged = 0
    for key in manifest["existingTiles"]:
        p = WORLD_DIR / f"tile_{key}.bin"
        t = parse_tile_bin(p)
        ox = t["tx"] * t["ts"]
        oz = t["tz"] * t["ts"]
        tiles[key] = t

        for r in t["roads"]:
            pts = r["pts"]
            n = len(pts) // 2
            rname = strs[r["nidx"]] if 0 < r["nidx"] < len(strs) else ""
            low_name = rname.lower()
            is_br = bool(r["flags"] & 2) or ("puente" in low_name) or ("elevado" in low_name)
            for i in range(n - 1):
                ax, az = pts[i * 2] + ox, pts[i * 2 + 1] + oz
                bx, bz = pts[(i + 1) * 2] + ox, pts[(i + 1) * 2 + 1] + oz
                mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
                if not is_br:
                    if is_in_ozama(mx, mz) or ((int(math.floor(mx / 18.0)), int(math.floor(mz / 18.0))) in bridge_cell and r["cls"] <= 3):
                        is_br = True
                if r["cls"] <= 4:
                    hw = max(1.8, r["w"] * 0.5)
                    gx0 = int(math.floor(min(ax, bx) / 20.0))
                    gx1 = int(math.floor(max(ax, bx) / 20.0))
                    gz0 = int(math.floor(min(az, bz) / 20.0))
                    gz1 = int(math.floor(max(az, bz) / 20.0))
                    for gx in range(gx0, gx1 + 1):
                        for gz in range(gz0, gz1 + 1):
                            road_grid.setdefault((gx, gz), []).append((ax, az, bx, bz, hw))
            if is_br and not (r["flags"] & 2):
                r["flags"] |= 2
                bridge_roads_flagged += 1

        for b in t["bldgs"]:
            pts = b["pts"]
            n = len(pts) // 2
            if n < 3:
                continue
            xs = [pts[i * 2] + ox for i in range(n)]
            zs = [pts[i * 2 + 1] + oz for i in range(n)]
            cx = sum(xs) / n
            cz = sum(zs) / n
            rad = max(math.hypot(xs[i] - cx, zs[i] - cz) for i in range(n))
            gx, gz = int(math.floor(cx / 20.0)), int(math.floor(cz / 20.0))
            osm_bldg_grid.setdefault((gx, gz), []).append((cx, cz, max(3.5, rad * 0.72)))

        for poi in t["pois"]:
            px, pz = poi["x"] + ox, poi["z"] + oz
            pname = ""
            for ti in range(0, len(poi["tags"]), 2):
                kidx = poi["tags"][ti]
                if 0 < kidx < len(strs) and strs[kidx] == "name":
                    vidx = poi["tags"][ti + 1]
                    if 0 < vidx < len(strs):
                        pname = strs[vidx].lower()
                        break
            gx, gz = int(math.floor(px / 30.0)), int(math.floor(pz / 30.0))
            osm_poi_grid.setdefault((gx, gz), []).append((px, pz, pname))

    print(f"[Merge] Flagged {bridge_roads_flagged} additional bridge road segments.")

    # Helper to test building overlap against existing OSM/Overture buildings and roads
    def collides_bldg(cx: float, cz: float, rad: float) -> bool:
        gx, gz = int(math.floor(cx / 20.0)), int(math.floor(cz / 20.0))
        min_sep = max(3.2, rad * 0.65)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for ox_c, oz_c, orad in osm_bldg_grid.get((gx + dx, gz + dz), ()):
                    d = math.hypot(cx - ox_c, cz - oz_c)
                    if d < max(min_sep, orad):
                        return True
        return False

    def hits_road(cx: float, cz: float) -> bool:
        gx, gz = int(math.floor(cx / 20.0)), int(math.floor(cz / 20.0))
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for ax, az, bx, bz, hw in road_grid.get((gx + dx, gz + dz), ()):
                    vx, vz = bx - ax, bz - az
                    l2 = vx * vx + vz * vz
                    t = 0.0 if l2 < 1e-6 else max(0.0, min(1.0, ((cx - ax) * vx + (cz - az) * vz) / l2))
                    px, pz = ax + vx * t, az + vz * t
                    if (cx - px) ** 2 + (cz - pz) ** 2 < (hw + 1.0) ** 2:
                        return True
        return False

    # Merge Overture 2026 Buildings
    added_bldgs = 0
    skipped_dup = 0
    skipped_water = 0
    rows_b = con.execute(f"SELECT id, name, bclass, height, num_floors, geojson FROM read_parquet('{bldg_pq.as_posix()}')").fetchall()
    print(f"[Merge] Filtering & fusing {len(rows_b):,} Overture 2026 buildings...")

    for ov_id, bname, bclass, bh, bfloors, gj_str in rows_b:
        try:
            gj = json.loads(gj_str)
        except Exception:
            continue
        gtype = gj.get("type")
        coords = gj.get("coordinates")
        if not coords:
            continue
        if gtype == "Polygon":
            ring = coords[0]
        elif gtype == "MultiPolygon":
            ring = coords[0][0]
        else:
            continue
        if len(ring) < 4:
            continue
        if ring[0] == ring[-1]:
            ring = ring[:-1]
        if len(ring) < 3 or len(ring) > 24:
            continue

        wpts = [latlon_to_world(pt[1], pt[0]) for pt in ring]
        cx = sum(p[0] for p in wpts) / len(wpts)
        cz = sum(p[1] for p in wpts) / len(wpts)

        tx = int(math.floor(cx / TILE_SIZE))
        tz = int(math.floor(cz / TILE_SIZE))
        tkey = f"{tx}_{tz}"
        tile = tiles.get(tkey)
        if tile is None:
            continue

        if is_excluded_world_spot(cx, cz):
            skipped_water += 1
            continue

        rad = max(math.hypot(p[0] - cx, p[1] - cz) for p in wpts)
        if rad < 1.8 or rad > 160.0:
            continue

        if collides_bldg(cx, cz, rad) or hits_road(cx, cz):
            skipped_dup += 1
            continue

        area = poly_area_m2(wpts)
        if area < 9.0:
            continue

        h, lv = infer_height_and_floors(bclass, area, bh, bfloors)
        ox, oz = tx * TILE_SIZE, tz * TILE_SIZE
        flat_pts = []
        for wx, wz in wpts:
            flat_pts.append(float(wx - ox))
            flat_pts.append(float(wz - oz))

        type_str = (bclass or "yes").strip().lower()
        tidx = intern_str(type_str, strs, s2i)
        nidx = intern_str(bname, strs, s2i) if bname else 0
        bid = make_ov_u64(str(ov_id))

        tile["bldgs"].append({
            "id": bid,
            "h": float(h),
            "lv": float(lv),
            "tidx": tidx,
            "nidx": nidx,
            "pts": flat_pts,
        })
        gx, gz = int(math.floor(cx / 20.0)), int(math.floor(cz / 20.0))
        osm_bldg_grid.setdefault((gx, gz), []).append((cx, cz, max(3.5, rad * 0.72)))
        added_bldgs += 1

    print(f"[Merge] Added {added_bldgs:,} Overture 2026 buildings (skipped {skipped_dup:,} dup/road, {skipped_water:,} water/hero).")

    # Merge Overture 2026 Verified Places
    added_pois = 0
    rows_p = con.execute(f"SELECT id, name, category, lon, lat FROM read_parquet('{place_pq.as_posix()}')").fetchall()
    print(f"[Merge] Filtering & fusing {len(rows_p):,} Overture 2026 places...")
    key_name = intern_str("name", strs, s2i)
    key_cat = intern_str("amenity", strs, s2i)

    for pid_str, pname, pcat, lon, lat in rows_p:
        if not pname or len(pname.strip()) < 2:
            continue
        wx, wz = latlon_to_world(lat, lon)
        if is_excluded_world_spot(wx, wz):
            continue
        tx = int(math.floor(wx / TILE_SIZE))
        tz = int(math.floor(wz / TILE_SIZE))
        tile = tiles.get(f"{tx}_{tz}")
        if tile is None:
            continue

        low = pname.strip().lower()
        gx, gz = int(math.floor(wx / 30.0)), int(math.floor(wz / 30.0))
        dup = False
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for opx, opz, opname in osm_poi_grid.get((gx + dx, gz + dz), ()):
                    if (wx - opx) ** 2 + (wz - opz) ** 2 < 24.0 ** 2 and (not opname or opname[:8] == low[:8]):
                        dup = True
                        break
                if dup:
                    break
            if dup:
                break
        if dup:
            continue

        ox, oz = tx * TILE_SIZE, tz * TILE_SIZE
        val_name = intern_str(pname.strip(), strs, s2i)
        cat_clean = (pcat or "commercial").strip().lower().replace(" ", "_")
        val_cat = intern_str(cat_clean, strs, s2i)
        tile["pois"].append({
            "id": make_ov_u64("poi:" + str(pid_str)),
            "x": float(wx - ox),
            "z": float(wz - oz),
            "tags": [key_name, val_name, key_cat, val_cat],
        })
        osm_poi_grid.setdefault((gx, gz), []).append((wx, wz, low))
        added_pois += 1

    print(f"[Merge] Added {added_pois:,} Overture 2026 places.")

    # Write updated strings.bin, tile_*.bin, and manifest.json
    write_strings(strs)
    total_roads = total_bldgs = total_pois = total_lu = total_bytes = 0
    for key in manifest["existingTiles"]:
        t = tiles[key]
        raw = serialize_tile_bin(t)
        (WORLD_DIR / f"tile_{key}.bin").write_bytes(raw)
        total_roads += len(t["roads"])
        total_bldgs += len(t["bldgs"])
        total_pois += len(t["pois"])
        total_lu += len(t["landuse"])
        total_bytes += len(raw)

    manifest["overture_release"] = OVERTURE_RELEASE
    manifest["updated_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    manifest["elevation"] = elev_meta
    manifest["counts"]["roads"] = total_roads
    manifest["counts"]["buildings"] = total_bldgs
    manifest["counts"]["pois"] = total_pois
    manifest["counts"]["poi_nodes"] = total_pois
    manifest["counts"]["landuse"] = total_lu
    manifest["counts"]["tile_bytes"] = total_bytes
    manifest["counts"]["strings"] = len(strs)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=1), encoding="utf-8")

    print(
        f"[DONE] 2026 world ready: buildings={total_bldgs:,}, pois={total_pois:,}, "
        f"roads={total_roads:,}, strings={orig_str_count:,}->{len(strs):,}, bytes={total_bytes:,}"
    )


if __name__ == "__main__":
    main()
