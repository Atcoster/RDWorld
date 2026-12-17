import { getEnrichedOverpasses } from "./bridgeSpecs.ts";
import { getLandSurfaceY } from "./elevationGrid.ts";
import type { OverpassSpec } from "./types.ts";

export interface OverpassSample {
  overpass: OverpassSpec;
  along: number;
  across: number;
  ux: number;
  uz: number;
  groundY: number;
  deckY: number;
}

export function sampleOverpassesAt(x: number, z: number, pad = 3.0): OverpassSample | null {
  const overpasses = getEnrichedOverpasses();
  let best: OverpassSample | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < overpasses.length; i++) {
    const o = overpasses[i];
    if (x < o.minX - pad || x > o.maxX + pad || z < o.minZ - pad || z > o.maxZ + pad) continue;

    let minAcross = Infinity;
    let bestAlong = 0;
    let bestUx = o.ux;
    let bestUz = o.uz;

    for (let si = 0; si < o.segs.length; si++) {
      const s = o.segs[si];
      const dx = x - s.ax;
      const dz = z - s.az;
      const alongSeg = dx * s.ux + dz * s.uz;
      if (alongSeg < -pad || alongSeg > s.len + pad) continue;
      const across = Math.abs(dx * s.rx + dz * s.rz);
      if (across <= o.halfWid + pad && across < minAcross) {
        minAcross = across;
        bestAlong = s.cumStart + Math.max(0, Math.min(s.len, alongSeg));
        bestUx = s.ux;
        bestUz = s.uz;
      }
    }

    if (!Number.isFinite(minAcross) || minAcross >= bestDist) continue;
    bestDist = minAcross;
    const groundY = getLandSurfaceY(x, z);
    const dEdge = Math.min(Math.max(0, bestAlong), Math.max(0, o.len - bestAlong));
    const ramp = Math.min(o.rampMeters, o.len * 0.42);
    const u = dEdge >= ramp ? 1 : Math.max(0, Math.min(1, dEdge / Math.max(1, ramp)));
    const smooth = u * u * (3 - 2 * u);
    const deckY = groundY + 0.135 + o.deckHeightAboveGround * smooth;
    best = { overpass: o, along: bestAlong, across: minAcross, ux: bestUx, uz: bestUz, groundY, deckY };
  }

  return best;
}
