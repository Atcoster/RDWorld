import { latLonToWorld } from "./projection.ts";
import { RAW_NEIGHBORHOODS_A } from "./neighborhoodPolysA.ts";
import { RAW_NEIGHBORHOODS_B } from "./neighborhoodPolysB.ts";
import type { Neighborhood, Point2D, RawNeighborhood } from "./types.ts";

const RAW_NEIGHBORHOODS: readonly RawNeighborhood[] = [
  ...RAW_NEIGHBORHOODS_A,
  ...RAW_NEIGHBORHOODS_B,
];

export const NEIGHBORHOODS: readonly Neighborhood[] = Object.freeze(
  RAW_NEIGHBORHOODS.map((n) => {
    const worldCenter = latLonToWorld(n.center.lat, n.center.lon);
    const worldPolygon: Point2D[] = n.polygon.map(([lat, lon]) => {
      const p = latLonToWorld(lat, lon);
      return [p.x, p.z] as const;
    });
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [px, pz] of worldPolygon) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    return Object.freeze({
      ...n,
      worldCenter: Object.freeze(worldCenter),
      worldPolygon,
      _bbox: { minX, maxX, minZ, maxZ },
    });
  })
);

const NEIGHBORHOOD_BY_ID = new Map<string, Neighborhood>(NEIGHBORHOODS.map((n) => [n.id, n]));

function pointInWorldPolygon(x: number, z: number, poly: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Resolve the Santo Domingo neighborhood at metric world position (x, z).
 * Uses fast bbox-accelerated point-in-polygon with nearest-center fallback.
 */
export function getNeighborhoodAt(x: number, z: number): Neighborhood {
  for (let i = 0; i < NEIGHBORHOODS.length; i++) {
    const n = NEIGHBORHOODS[i];
    const b = n._bbox;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      if (pointInWorldPolygon(x, z, n.worldPolygon)) return n;
    }
  }
  let best = NEIGHBORHOODS[0];
  let bestD2 = Infinity;
  for (let i = 0; i < NEIGHBORHOODS.length; i++) {
    const n = NEIGHBORHOODS[i];
    const dx = x - n.worldCenter.x;
    const dz = z - n.worldCenter.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = n;
    }
  }
  return best;
}

/**
 * Look up a neighborhood by its string id.
 */
export function getNeighborhoodById(id: string): Neighborhood | null {
  return NEIGHBORHOOD_BY_ID.get(id) || null;
}
