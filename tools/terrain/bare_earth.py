"""tools/terrain/bare_earth.py — Bare-earth DTM + Coastal Cliff Breaklines."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
import numpy as np
import pyproj
import scipy.ndimage as ndi
import tifffile

TOOLS_DIR = Path(__file__).resolve().parent.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
import build_2026_world as b26

EGM_CACHE_DIR = Path(
    os.environ.get("EGM_CACHE_DIR", str(Path(tempfile.gettempdir()) / "repdomworld_egm2008_cache"))
)
COP30_URLS = {
    "W070": "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N18_00_W070_00_DEM/Copernicus_DSM_COG_10_N18_00_W070_00_DEM.tif",
    "W071": "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N18_00_W071_00_DEM/Copernicus_DSM_COG_10_N18_00_W071_00_DEM.tif",
}
# Verified Zona Colonial escarpment line (world Z -> cliff crest X) separating
# elevated Colonial plateau (12-17m W) from coastal Av. Caamano Deno & Don Diego (2.8-3.3m E).
CLIFF_Z = np.array([-1020.0, -900.0, -800.0, -740.0, -680.0, -650.0, -620.0, -590.0, -560.0, -490.0, -410.0, -320.0, -200.0, -80.0])
CLIFF_X = np.array([1775.0,  1832.0, 1838.0, 1794.0, 1794.0, 1799.0, 1814.5, 1832.5, 1842.0, 1872.0, 1906.0, 1938.0, 1948.0, 1845.0])


def cliff_x_at_z(wz: float) -> float:
    return float(np.interp(wz, CLIFF_Z, CLIFF_X))


def load_cached_cop30() -> list[tuple[np.ndarray, float, float, float, float]]:
    tifs = []
    for tag in COP30_URLS:
        p = EGM_CACHE_DIR / f"cop30_n18_{tag}.tif"
        if not p.exists():
            raise FileNotFoundError(f"Missing cached DEM GeoTIFF: {p}")
        with tifffile.TiffFile(p) as tif:
            arr = tif.asarray().astype(np.float32)
            tags = tif.pages[0].tags
            scale = tags["ModelPixelScaleTag"].value
            tie = tags["ModelTiepointTag"].value
            px, py, _, lon0, lat0, _ = tie[:6]
            sx, sy = scale[0], scale[1]
            h, w = arr.shape
            lon_min = float(lon0 - px * sx)
            lat_max = float(lat0 + py * sy)
            tifs.append((arr, lon_min, float(lon_min + w * sx), float(lat_max - h * sy), lat_max))
    return tifs


def sample_cop30_raw(tifs: list, xs: np.ndarray, zs: np.ndarray) -> np.ndarray:
    _ = pyproj.CRS.from_epsg(4326)
    rows, cols = len(zs), len(xs)
    lon_2d, lat_2d = np.meshgrid(b26.ORIGIN_LON + xs / b26.KX, b26.ORIGIN_LAT - zs / b26.KY)
    out = np.full((rows, cols), np.nan, dtype=np.float32)
    for arr, lon_min, lon_max, lat_min, lat_max in tifs:
        h, w = arr.shape
        mask = (lon_2d >= lon_min) & (lon_2d <= lon_max) & (lat_2d >= lat_min) & (lat_2d <= lat_max)
        if not np.any(mask):
            continue
        fx = (lon_2d[mask] - lon_min) / (lon_max - lon_min) * (w - 1)
        fy = (lat_max - lat_2d[mask]) / (lat_max - lat_min) * (h - 1)
        vals = ndi.map_coordinates(arr, [fy, fx], order=1, mode="nearest")
        valid = np.isfinite(vals) & (vals > -500.0) & (vals < 4000.0)
        cur = out[mask]
        take = np.isnan(cur) & valid
        cur[take] = vals[take]
        out[mask] = cur
    return np.maximum(np.where(np.isnan(out), 2.8, out), 0.0)


def compute_water_mask(xs: np.ndarray, zs: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    rows, cols = len(zs), len(xs)
    coast_zs = np.array([b26.get_coastline_z(float(x)) for x in xs], dtype=np.float64)
    in_water = np.zeros((rows, cols), dtype=bool)
    for r in range(rows):
        wz = float(zs[r])
        in_water[r, :] = wz > (coast_zs + 0.5)
        if b26.OZAMA_MIN_Z <= wz <= b26.OZAMA_MAX_Z:
            for c in range(cols):
                if not in_water[r, c] and b26.OZAMA_MIN_X <= float(xs[c]) <= b26.OZAMA_MAX_X:
                    if b26.is_in_ozama(float(xs[c]), wz):
                        in_water[r, c] = True
    return in_water, coast_zs


def build_bare_earth_grid(
    tifs: list, min_x: float, max_x: float, min_z: float, max_z: float, cols: int, rows: int, apply_dtm: bool = True
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    xs = np.linspace(min_x, max_x, cols, dtype=np.float64)
    zs = np.linspace(min_z, max_z, rows, dtype=np.float64)
    cell_m = max(1.0, (max_x - min_x) / max(1, cols - 1))
    grid = sample_cop30_raw(tifs, xs, zs)
    in_water, coast_zs = compute_water_mask(xs, zs)

    if apply_dtm:
        # Remove DSM building-roof domes (~56m footprint opening) without erasing macro limestone hills
        win = max(3, int(round(56.0 / cell_m)) | 1)
        win = min(win, 31)
        opened = ndi.grey_opening(grid, size=(win, win))
        p25 = ndi.percentile_filter(grid, percentile=25, size=(win, win))
        bare = 0.55 * opened + 0.45 * p25
        # Smooth slightly to remove 30m staircase facets while preserving cliff breakline
        bare = ndi.gaussian_filter(bare, sigma=max(0.8, 3.0 / cell_m))
        grid = np.where(~in_water, np.minimum(grid, bare + 0.35), grid)

    # Apply sharp Zona Colonial cliff breakline + Port/Malecon/Ozama riverbank floors before nearest-land fill
    for r in range(rows):
        wz = float(zs[r])
        cx = cliff_x_at_z(wz) if -1020.0 <= wz <= -80.0 else -9999.0
        in_oz_band = (b26.OZAMA_MIN_X - 45 <= max_x) and (b26.OZAMA_MIN_Z - 45 <= wz <= b26.OZAMA_MAX_Z + 45)
        for c in range(cols):
            if in_water[r, c]:
                continue
            wx = float(xs[c])
            val = float(grid[r, c])
            if in_oz_band and (b26.OZAMA_MIN_X - 45 <= wx <= b26.OZAMA_MAX_X + 45):
                d_w = b26.dist_point_to_polyline(wx, wz, b26.RAW_OZAMA_WEST_BANK)
                d_e = b26.dist_point_to_polyline(wx, wz, b26.RAW_OZAMA_EAST_BANK)
                if min(d_w, d_e) < 28.0:
                    val = max(val, 2.85)
            if -1020.0 <= wz <= -80.0:
                if (cx - 1.0) <= wx <= 2050.0:
                    # Coastal Av. Caamano Deno + Terminal Don Diego flat terrace (~2.85-3.15m);
                    # wall is placed 2.5m east of cx so terrain slope stays hidden inside wall thickness
                    t_ns = max(0.0, min(1.0, (-wz - 200.0) / 800.0))
                    terrace_y = 2.90 + 0.25 * (1.0 - t_ns)
                    val = terrace_y
                elif 1450.0 <= wx < (cx - 1.0):
                    # Upper Zona Colonial limestone bluff stays elevated (>= 12.8m) all the way to wall rim
                    dist_rim = (cx - 1.0) - wx
                    if dist_rim < 18.0:
                        val = max(val, 12.8 - dist_rim * 0.03)
            if 2350.0 <= wx <= 2530.0 and -210.0 <= wz <= -15.0:
                val = 2.65
            if wz <= coast_zs[c] + 0.5 and wz >= coast_zs[c] - 32.0:
                val = max(val, 3.85 if wx < 1815.0 else 3.55)
            grid[r, c] = max(val, 1.85)

    if np.any(in_water) and not np.all(in_water):
        _, nearest_idx = ndi.distance_transform_edt(in_water, return_indices=True)
        grid = grid[nearest_idx[0], nearest_idx[1]]

    return grid.astype(np.float32), xs, zs, in_water
