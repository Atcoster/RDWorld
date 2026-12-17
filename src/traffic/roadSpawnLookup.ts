import type { RoadGraph } from "./roadGraph.ts";
import type { WorldLike } from "./types.ts";

export function getNearestRoadSpawnPoint(
  world: WorldLike | null | undefined,
  graph: RoadGraph,
  x: number,
  z: number,
  maxDist = 140
): { x: number; z: number; yaw: number } {
  if (world && typeof world.getNearestRoadPoint === "function") {
    const rp = world.getNearestRoadPoint(x, z, maxDist);
    if (rp && Number.isFinite(rp.x) && Number.isFinite(rp.z)) {
      const fx = rp.dirX || 0;
      const fz = rp.dirZ || -1;
      const fl = Math.hypot(fx, fz) || 1;
      const ufx = fx / fl;
      const ufz = fz / fl;
      const off = Math.min(2.2, Math.max(0.8, (rp.width || 7) * 0.22));
      return { x: rp.x - ufz * off, z: rp.z + ufx * off, yaw: Math.atan2(ufx, ufz) };
    }
  }
  const gPose = graph.findNearestEdgePose(x, z, maxDist);
  if (gPose) return { x: gPose.x, z: gPose.z, yaw: gPose.yaw };

  if (world && world.tiles) {
    let best: { x: number; z: number; yaw: number } | null = null;
    let bestD2 = maxDist * maxDist;
    for (const [, rec] of world.tiles) {
      if (!rec.tile || !rec.tile.roads) continue;
      const ox = rec.ox || 0;
      const oz = rec.oz || 0;
      for (const rd of rec.tile.roads) {
        if (rd.cls > 4 || rd.pts.length < 4) continue;
        const n = rd.pts.length >> 1;
        for (let i = 0; i < n - 1; i++) {
          const ax = rd.pts[i * 2] + ox;
          const az = rd.pts[i * 2 + 1] + oz;
          const bx = rd.pts[(i + 1) * 2] + ox;
          const bz = rd.pts[(i + 1) * 2 + 1] + oz;
          const d2 = (ax - x) * (ax - x) + (az - z) * (az - z);
          if (d2 < bestD2) {
            bestD2 = d2;
            const fx = bx - ax;
            const fz = bz - az;
            const fl = Math.hypot(fx, fz) || 1;
            best = { x: ax - (fz / fl) * 1.4, z: az + (fx / fl) * 1.4, yaw: Math.atan2(fx / fl, fz / fl) };
          }
        }
      }
    }
    if (best) return best;
  }
  return { x, z, yaw: Math.PI };
}
