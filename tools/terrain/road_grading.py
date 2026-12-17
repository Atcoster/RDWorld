"""tools/terrain/road_grading.py — Civil-engineered flat road corridor carving."""
from __future__ import annotations

import math
import sys
from pathlib import Path
import numpy as np
import scipy.ndimage as ndi

TOOLS_DIR = Path(__file__).resolve().parent.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
import build_2026_world as b26
from terrain.bare_earth import cliff_x_at_z

DEFAULT_HALF_W = [11.0, 9.0, 7.0, 5.2, 4.0, 3.0, 1.5, 3.5, 3.0]
MAX_GRADE = [0.075, 0.085, 0.095, 0.115, 0.135, 0.14, 0.20, 0.12, 0.12]
SIDEWALK_W = [0.0, 1.8, 1.8, 1.5, 1.3, 0.9, 0.0, 1.0, 0.8]


def _sample_grid(grid: np.ndarray, min_x: float, max_x: float, min_z: float, max_z: float, x: float, z: float) -> float:
    rows, cols = grid.shape
    u = max(0.0, min(1.0, (x - min_x) / (max_x - min_x))) * (cols - 1)
    v = max(0.0, min(1.0, (z - min_z) / (max_z - min_z))) * (rows - 1)
    c0, r0 = int(u), int(v)
    c1, r1 = min(cols - 1, c0 + 1), min(rows - 1, r0 + 1)
    fx, fy = u - c0, v - r0
    return float(
        (grid[r0, c0] * (1.0 - fx) + grid[r0, c1] * fx) * (1.0 - fy)
        + (grid[r1, c0] * (1.0 - fx) + grid[r1, c1] * fx) * fy
    )


def _subdivide_polyline(pts: list[tuple[float, float]], step: float = 2.0) -> np.ndarray:
    out: list[tuple[float, float]] = [pts[0]]
    for i in range(len(pts) - 1):
        ax, az = pts[i]
        bx, bz = pts[i + 1]
        dist = math.hypot(bx - ax, bz - az)
        segs = max(1, int(math.ceil(dist / step)))
        for s in range(1, segs + 1):
            t = s / segs
            out.append((ax + (bx - ax) * t, az + (bz - az) * t))
    return np.array(out, dtype=np.float64)


def _smooth_and_clamp_profile(poly: np.ndarray, base_y: np.ndarray, cls: int, is_ramp: bool) -> np.ndarray:
    if len(poly) <= 2:
        return base_y.copy()
    if is_ramp:
        # Linear smoothstep transition from endpoint to endpoint for cliff-connector ramps
        y0, y1 = float(base_y[0]), float(base_y[-1])
        t = np.linspace(0.0, 1.0, len(poly))
        s = t * t * (3.0 - 2.0 * t)
        return y0 + (y1 - y0) * s
    sigma = 4.5 if cls <= 2 else 2.5
    ys = ndi.gaussian_filter1d(base_y.astype(np.float64), sigma=sigma, mode="nearest")
    max_g = MAX_GRADE[min(cls, 8)]
    ds = np.hypot(np.diff(poly[:, 0]), np.diff(poly[:, 1]))
    for _ in range(3):
        for i in range(len(ys) - 1):
            lim = max(0.05, float(ds[i]) * max_g)
            dy = ys[i + 1] - ys[i]
            if dy > lim:
                ys[i + 1] -= (dy - lim) * 0.5
                ys[i] += (dy - lim) * 0.5
            elif dy < -lim:
                ys[i + 1] += (-lim - dy) * 0.5
                ys[i] -= (-lim - dy) * 0.5
    return ys


def collect_roads_in_bounds(
    world_dir: Path, min_x: float, max_x: float, min_z: float, max_z: float, max_cls: int = 5
) -> list[dict]:
    roads = []
    seen = set()
    t0x, t1x = int(math.floor(min_x / b26.TILE_SIZE)) - 1, int(math.floor(max_x / b26.TILE_SIZE)) + 1
    t0z, t1z = int(math.floor(min_z / b26.TILE_SIZE)) - 1, int(math.floor(max_z / b26.TILE_SIZE)) + 1
    for tx in range(t0x, t1x + 1):
        for tz in range(t0z, t1z + 1):
            p = world_dir / f"tile_{tx}_{tz}.bin"
            if not p.exists():
                continue
            t = b26.parse_tile_bin(p)
            ox, oz = t["tx"] * t["ts"], t["tz"] * t["ts"]
            for r in t["roads"]:
                cls = int(r["cls"])
                flags = int(r["flags"])
                if cls > max_cls or (flags & 4):
                    continue
                key = (r["id"], len(r["pts"]))
                if key in seen:
                    continue
                n = len(r["pts"]) // 2
                if n < 2:
                    continue
                pts = [(ox + r["pts"][k * 2], oz + r["pts"][k * 2 + 1]) for k in range(n)]
                xs = [pt[0] for pt in pts]
                zs = [pt[1] for pt in pts]
                if max(xs) < min_x or min(xs) > max_x or max(zs) < min_z or min(zs) > max_z:
                    continue
                seen.add(key)
                hw = max(2.2, float(r["w"]) * 0.5) if r["w"] > 0.5 else DEFAULT_HALF_W[min(cls, 8)]
                sw = SIDEWALK_W[min(cls, 8)]
                roads.append({"cls": cls, "hw": hw, "sw": sw, "pts": pts})
    roads.sort(key=lambda it: (it["cls"], -it["hw"]))
    return roads


def carve_roads_into_grid(
    grid: np.ndarray,
    in_water: np.ndarray,
    min_x: float,
    max_x: float,
    min_z: float,
    max_z: float,
    roads: list[dict],
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rows, cols = grid.shape
    dx_cell = (max_x - min_x) / (cols - 1)
    dz_cell = (max_z - min_z) / (rows - 1)
    base_dem = grid.copy()
    road_sum = np.zeros_like(grid, dtype=np.float64)
    road_wt = np.zeros_like(grid, dtype=np.float64)
    road_prio = np.full_like(grid, 99, dtype=np.int16)

    for r in roads:
        poly = _subdivide_polyline(r["pts"], step=2.0)
        ys_raw = np.array([_sample_grid(base_dem, min_x, max_x, min_z, max_z, float(x), float(z)) for x, z in poly])
        # Keep lower coastal port roads from picking up cliff smears
        has_cliff_end = abs(ys_raw[0] - ys_raw[-1]) > 5.0 and len(poly) <= 75
        ys = _smooth_and_clamp_profile(poly, ys_raw, r["cls"], has_cliff_end)
        flat_r = r["hw"] + r["sw"] + 1.0
        prio_w = 10.0 / (1.0 + r["cls"] * 2.5)
        for i in range(len(poly) - 1):
            ax, az = poly[i]
            bx, bz = poly[i + 1]
            mx, mz = 0.5 * (ax + bx), 0.5 * (az + bz)
            if mx < min_x or mx > max_x or mz < min_z or mz > max_z:
                continue
            if b26.is_in_ozama(mx, mz) or mz > b26.get_coastline_z(mx) - 0.5:
                continue
            c0 = max(0, int(math.floor((min(ax, bx) - flat_r - min_x) / dx_cell)))
            c1 = min(cols - 1, int(math.ceil((max(ax, bx) + flat_r - min_x) / dx_cell)))
            r0 = max(0, int(math.floor((min(az, bz) - flat_r - min_z) / dz_cell)))
            r1 = min(rows - 1, int(math.ceil((max(az, bz) + flat_r - min_z) / dz_cell)))
            seg_dx, seg_dz = bx - ax, bz - az
            seg_l2 = seg_dx * seg_dx + seg_dz * seg_dz
            if seg_l2 < 1e-4:
                continue
            for rr in range(r0, r1 + 1):
                wz = min_z + rr * dz_cell
                for cc in range(c0, c1 + 1):
                    if in_water[rr, cc]:
                        continue
                    wx = min_x + cc * dx_cell
                    t = max(0.0, min(1.0, ((wx - ax) * seg_dx + (wz - az) * seg_dz) / seg_l2))
                    d = math.hypot(wx - (ax + t * seg_dx), wz - (az + t * seg_dz))
                    if d <= flat_r:
                        y_seg = float(ys[i] + (ys[i + 1] - ys[i]) * t)
                        if r["cls"] < road_prio[rr, cc]:
                            road_prio[rr, cc] = r["cls"]
                            road_sum[rr, cc] = y_seg * prio_w
                            road_wt[rr, cc] = prio_w
                        elif r["cls"] == road_prio[rr, cc]:
                            road_sum[rr, cc] += y_seg * prio_w
                            road_wt[rr, cc] += prio_w

    carved_mask = road_wt > 0
    carved = grid.copy()
    carved[carved_mask] = (road_sum[carved_mask] / road_wt[carved_mask]).astype(np.float32)

    # Smooth gentle shoulders (< 1.8m delta) outside carved roads without smearing steep cliffs
    dist_cells, nearest_idx = ndi.distance_transform_edt(~carved_mask, return_indices=True)
    dist_m = dist_cells * dx_cell
    nearest_y = carved[nearest_idx[0], nearest_idx[1]]
    shoulder = (~carved_mask) & (~in_water) & (dist_m <= 6.5)
    delta_y = np.abs(carved - nearest_y)
    gentle = shoulder & (delta_y <= 1.8)
    blend = np.clip(1.0 - dist_m[gentle] / 6.5, 0.0, 1.0)
    blend = blend * blend * (3.0 - 2.0 * blend)
    carved[gentle] = (carved[gentle] * (1.0 - blend) + nearest_y[gentle] * blend).astype(np.float32)

    cliff_edges = (~carved_mask) & (~in_water) & (dist_m <= dx_cell * 1.6) & (delta_y > 1.8)
    return carved.astype(np.float32), carved_mask, cliff_edges
