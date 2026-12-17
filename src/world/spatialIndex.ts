import RBush from "rbush";
import { extractCleanRing, pointInRing } from "./polygonUtils.ts";
import type { CollisionBox, Ring2D } from "./worldTypes.ts";

export interface SpatialBBoxItem {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  ring: Ring2D;
  tileKey: string;
}

export function addCollRingToGrid(
  coll: Map<string, CollisionBox[]>,
  poly: Ring2D,
  tileKey: string,
  cell = 64
): void {
  const box: CollisionBox = {
    x0: poly.x0,
    z0: poly.z0,
    x1: poly.x1,
    z1: poly.z1,
    pts: poly.pts,
    n: poly.n,
    tileKey,
    _stamp: 0,
  };
  const c0x = Math.floor(poly.x0 / cell);
  const c1x = Math.floor(poly.x1 / cell);
  const c0z = Math.floor(poly.z0 / cell);
  const c1z = Math.floor(poly.z1 / cell);
  for (let cz = c0z; cz <= c1z; cz++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      const kk = cx + "," + cz;
      let arr = coll.get(kk);
      if (!arr) {
        arr = [];
        coll.set(kk, arr);
      }
      arr.push(box);
    }
  }
}

export function makeRectCollPoly(cx: number, cz: number, hw: number, hd: number): Ring2D | null {
  return extractCleanRing(
    [cx - hw, cz - hd, cx + hw, cz - hd, cx + hw, cz + hd, cx - hw, cz + hd],
    0,
    0
  );
}

export class SpatialCollisionIndex {
  readonly tree = new RBush<SpatialBBoxItem>();
  private readonly byTile = new Map<string, SpatialBBoxItem[]>();

  addTileFootprints(tileKey: string, footprints: Ring2D[]): void {
    const items: SpatialBBoxItem[] = [];
    for (let i = 0; i < footprints.length; i++) {
      const fp = footprints[i];
      if (fp.nonSolid && !fp.isHero) continue;
      items.push({
        minX: fp.x0,
        minY: fp.z0,
        maxX: fp.x1,
        maxY: fp.z1,
        ring: fp,
        tileKey,
      });
    }
    if (!items.length) return;
    this.byTile.set(tileKey, items);
    this.tree.load(items);
  }

  removeTile(tileKey: string): void {
    const items = this.byTile.get(tileKey);
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      this.tree.remove(items[i]);
    }
    this.byTile.delete(tileKey);
  }

  isInsideBuilding(wx: number, wz: number, pad = 1.4): boolean {
    const hits = this.tree.search({
      minX: wx - pad,
      minY: wz - pad,
      maxX: wx + pad,
      maxY: wz + pad,
    });
    for (let i = 0; i < hits.length; i++) {
      const fp = hits[i].ring;
      if (pointInRing(wx, wz, fp.pts, fp.n)) return true;
      if (
        pad > 0 &&
        wx >= fp.x0 - pad * 0.5 &&
        wx <= fp.x1 + pad * 0.5 &&
        wz >= fp.z0 - pad * 0.5 &&
        wz <= fp.z1 + pad * 0.5
      ) {
        return true;
      }
    }
    return false;
  }
}

export function resolveGridCircleCollision(
  globalColl: Map<string, CollisionBox[]>,
  stampRef: { value: number },
  x: number,
  z: number,
  r: number
): [number, number] {
  const cell = 64;
  const r2 = r * r;

  for (let pass = 0; pass < 2; pass++) {
    const stamp = ++stampRef.value;
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    let moved = false;

    for (let iz = cz - 1; iz <= cz + 1; iz++) {
      for (let ix = cx - 1; ix <= cx + 1; ix++) {
        const arr = globalColl.get(ix + "," + iz);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b._stamp === stamp) continue;
          b._stamp = stamp;
          if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue;
          const pts = b.pts;
          const n = b.n;
          if (!pts || n < 3) continue;

          let bestD2 = 1e30, bestCx = x, bestCz = z;
          let bestAx = 0, bestAz = 0, bestBx = 0, bestBz = 0;
          for (let ei = 0, ej = n - 1; ei < n; ej = ei++) {
            const ax = pts[ej * 2], az = pts[ej * 2 + 1];
            const bx = pts[ei * 2], bz = pts[ei * 2 + 1];
            const vx = bx - ax, vz = bz - az;
            const l2 = vx * vx + vz * vz;
            let cxp: number, czp: number;
            if (l2 < 1e-8) {
              cxp = ax; czp = az;
            } else {
              let t = ((x - ax) * vx + (z - az) * vz) / l2;
              if (t < 0) t = 0;
              else if (t > 1) t = 1;
              cxp = ax + vx * t;
              czp = az + vz * t;
            }
            const dx = x - cxp, dz = z - czp;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2) {
              bestD2 = d2; bestCx = cxp; bestCz = czp;
              bestAx = ax; bestAz = az; bestBx = bx; bestBz = bz;
            }
          }

          if (pointInRing(x, z, pts, n)) {
            const dist = Math.sqrt(bestD2);
            if (dist >= 1e-4) {
              const inv = 1 / dist;
              x = bestCx + (bestCx - x) * inv * r;
              z = bestCz + (bestCz - z) * inv * r;
            } else {
              const ex = bestBx - bestAx, ez = bestBz - bestAz;
              const el = Math.hypot(ex, ez) || 1;
              x = bestCx + (-ez / el) * r;
              z = bestCz + (ex / el) * r;
            }
            moved = true;
          } else if (bestD2 < r2) {
            const dist = Math.sqrt(bestD2);
            if (dist > 1e-5) {
              const s = r / dist;
              x = bestCx + (x - bestCx) * s;
              z = bestCz + (z - bestCz) * s;
            } else {
              const ex = bestBx - bestAx, ez = bestBz - bestAz;
              const el = Math.hypot(ex, ez) || 1;
              x = bestCx + (-ez / el) * r;
              z = bestCz + (ex / el) * r;
            }
            moved = true;
          }
        }
      }
    }
    if (!moved) break;
  }
  return [x, z];
}
