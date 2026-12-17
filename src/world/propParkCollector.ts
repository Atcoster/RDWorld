import { getCoastlineZAtX } from "../geo/index.ts";
import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInZonaColonial } from "../geo/index.ts";
import { distSqPointToSeg, extractCleanRing, isPointInOzamaOrBridgeWorld, pointInRing } from "./polygonUtils.ts";
import type { PlacementContext } from "./propPlacementChecks.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import {
  PARQUE_COLON_LM,
  type ParsedPoiItem,
  type PropData,
  type RoadSeg,
  type StrLookupFn,
} from "./worldTypes.ts";

export function collectBusStops(
  pois: ParsedPoiItem[],
  roadSegs: RoadSeg[],
  ctx: PlacementContext,
  out: PropData
): void {
  for (let i = 0; i < pois.length && out.busStops.length < 6; i++) {
    const p = pois[i];
    if (p.category !== "bus_station" && p.type !== "bus_stop") continue;
    let bestSeg: { seg: RoadSeg; cx: number; cz: number } | null = null;
    let bestD2 = 16 * 16;
    for (let s = 0; s < roadSegs.length; s++) {
      const seg = roadSegs[s];
      if (seg.cls > 3) continue;
      const res = distSqPointToSeg(p.x, p.z, seg.ax, seg.az, seg.bx, seg.bz);
      if (res.d2 < bestD2) {
        bestD2 = res.d2;
        bestSeg = { seg, cx: res.cx, cz: res.cz };
      }
    }
    if (bestSeg) {
      const { seg, cx, cz } = bestSeg;
      const nx = -seg.uz, nz = seg.ux;
      const sideSign = ((p.x - cx) * nx + (p.z - cz) * nz) >= 0 ? 1 : -1;
      const sx = cx + nx * sideSign * (seg.hw + 1.45);
      const sz = cz + nz * sideSign * (seg.hw + 1.45);
      if (
        !ctx.isOnRoad(sx, sz, 1.15) &&
        !ctx.isInsideBuilding(sx, sz, 1.1) &&
        sz < getCoastlineZAtX(sx) - 3 &&
        !isWaterSurfaceAt(sx, sz, 1.5) &&
        !isPointInOzamaOrBridgeWorld(sx, sz, 5.0)
      ) {
        out.busStops.push({
          x: sx,
          y: getLandSurfaceY(sx, sz),
          z: sz,
          yaw: Math.atan2(-nx * sideSign, -nz * sideSign),
        });
      }
    }
  }
}

export function collectParkAndPlazaProps(
  tile: ParsedTile,
  ox: number,
  oz: number,
  strFn: StrLookupFn,
  rand: () => number,
  ctx: PlacementContext,
  out: PropData
): void {
  let parkTreesPlaced = 0;
  for (let li = 0; li < tile.landuse.length; li++) {
    const lu = tile.landuse[li];
    const t = strFn(lu.typeIdx);
    if (!/park|garden|plaza|grass|meadow|forest|wood|recreation|cemetery|village_green/.test(t)) continue;
    const ring = extractCleanRing(lu.pts, ox, oz);
    if (!ring) continue;
    const isZcLu = isPointInZonaColonial(ring.cx, ring.cz);
    const isPlazaLu = /^(park|garden|plaza|recreation_ground)$/.test(t);

    const tries = Math.min(150, Math.max(8, Math.floor(ring.area / 180)));
    for (let k = 0; k < tries && parkTreesPlaced < 160; k++) {
      const px = ring.x0 + rand() * (ring.x1 - ring.x0);
      const pz = ring.z0 + rand() * (ring.z1 - ring.z0);
      if (pointInRing(px, pz, ring.pts, ring.n) && ctx.isValidTreeSpot(px, pz, true)) {
        const yaw = rand() * Math.PI * 2;
        const rType = rand();
        const py = getLandSurfaceY(px, pz);
        if (isZcLu) {
          if (rType < 0.62) out.colonialOaks.push({ x: px, y: py, z: pz, scale: 0.88 + rand() * 0.28, yaw });
          else if (rType < 0.82) out.royalPalms.push({ x: px, y: py, z: pz, scale: 0.85 + rand() * 0.30, yaw });
          else out.tropicalTrees.push({ x: px, y: py, z: pz, scale: 0.85 + rand() * 0.32, yaw });
        } else if (rType < 0.22) out.royalPalms.push({ x: px, y: py, z: pz, scale: 0.85 + rand() * 0.4, yaw });
        else if (rType < 0.34) out.coconutPalms.push({ x: px, y: py, z: pz, scale: 0.85 + rand() * 0.35, yaw });
        else if (rType < 0.68) out.tropicalTrees.push({ x: px, y: py, z: pz, scale: 0.85 + rand() * 0.45, yaw });
        else out.streetTrees.push({ x: px, y: py, z: pz, scale: 0.82 + rand() * 0.48, yaw });
        parkTreesPlaced++;
      }
    }

    const shrubTries = Math.min(48, Math.max(4, Math.floor(ring.area / 120)));
    for (let sk = 0; sk < shrubTries && out.shrubs.length < 140; sk++) {
      const sx = ring.x0 + rand() * (ring.x1 - ring.x0);
      const sz = ring.z0 + rand() * (ring.z1 - ring.z0);
      if (pointInRing(sx, sz, ring.pts, ring.n) && ctx.isValidShrubSpot(sx, sz)) {
        out.shrubs.push({ x: sx, y: getLandSurfaceY(sx, sz), z: sz, scale: 0.72 + rand() * 0.58, yaw: rand() * Math.PI * 2, variant: rand() });
      }
    }

    if (isZcLu && isPlazaLu && ring.area >= 120) {
      for (let i = 0; i < ring.n; i++) {
        const j = (i + 1) % ring.n;
        const ax = ring.pts[i * 2], az = ring.pts[i * 2 + 1];
        const bx = ring.pts[j * 2], bz = ring.pts[j * 2 + 1];
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 8) continue;
        const ux = (bx - ax) / segLen, uz = (bz - az) / segLen;
        const inX = uz, inZ = -ux;
        for (let s = 5; s < segLen - 4; s += 12) {
          const px = ax + ux * s + inX * 3.8, pz = az + uz * s + inZ * 3.8;
          if (!pointInRing(px, pz, ring.pts, ring.n)) continue;
          if (isWaterSurfaceAt(px, pz, 1.5) || isPointInOzamaOrBridgeWorld(px, pz, 5.0)) continue;
          const py = getLandSurfaceY(px, pz);
          if (i % 2 === 0 && out.cafeTerraces.length + out.cafeUmbrellas.length < 48 && ctx.canPlaceCafe(px, pz, out.cafeTerraces, out.cafeUmbrellas)) {
            if (out.cafeUmbrellas.length < 24) out.cafeUmbrellas.push({ x: px, y: py, z: pz, yaw: Math.atan2(ux, uz) });
            else out.cafeTerraces.push({ x: px, y: py, z: pz, yaw: Math.atan2(ux, uz) });
          } else if (out.plazaBenches.length < 48 && Math.hypot(px - PARQUE_COLON_LM.x, pz - PARQUE_COLON_LM.z) >= 6.5 && !ctx.isOnRoad(px, pz, 0.8) && !ctx.isInsideBuilding(px, pz, 1.2)) {
            let clear = true;
            for (const c of out.cafeTerraces) if ((c.x - px) ** 2 + (c.z - pz) ** 2 < 9.0) { clear = false; break; }
            for (const c of out.cafeUmbrellas) if (clear && (c.x - px) ** 2 + (c.z - pz) ** 2 < 9.0) { clear = false; break; }
            for (const b of out.plazaBenches) if (clear && (b.x - px) ** 2 + (b.z - pz) ** 2 < 10.24) { clear = false; break; }
            if (clear) out.plazaBenches.push({ x: px, y: py, z: pz, yaw: Math.atan2(inX, inZ) });
          }
        }
      }
    } else if (isPlazaLu && ring.area >= 450 && out.plazaBenches.length < 40) {
      for (let i = 0; i < ring.n && out.plazaBenches.length < 40; i++) {
        const j = (i + 1) % ring.n;
        const ax = ring.pts[i * 2], az = ring.pts[i * 2 + 1];
        const bx = ring.pts[j * 2], bz = ring.pts[j * 2 + 1];
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 16) continue;
        const ux = (bx - ax) / segLen, uz = (bz - az) / segLen;
        const inX = uz, inZ = -ux;
        const px = (ax + bx) * 0.5 + inX * 4.0, pz = (az + bz) * 0.5 + inZ * 4.0;
        if (pointInRing(px, pz, ring.pts, ring.n) && !isWaterSurfaceAt(px, pz, 1.5) && !isPointInOzamaOrBridgeWorld(px, pz, 5.0) && !ctx.isOnRoad(px, pz, 0.9) && !ctx.isInsideBuilding(px, pz, 1.4)) {
          out.plazaBenches.push({ x: px, y: getLandSurfaceY(px, pz), z: pz, yaw: Math.atan2(inX, inZ) });
        }
      }
    }
  }
}

export function buildSeatingSpots(out: PropData): void {
  for (const list of [out.cafeTerraces, out.cafeUmbrellas]) {
    for (let i = 0; i < list.length; i++) {
      const ct = list[i];
      const yaw = ct.yaw || 0;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const baseY = ct.y !== undefined ? ct.y : getLandSurfaceY(ct.x, ct.z);
      out.seatingSpots.push({ x: ct.x + 0.68 * cy, z: ct.z - 0.68 * sy, y: baseY + 0.46, yaw: yaw - Math.PI * 0.5, kind: "cafe" });
      out.seatingSpots.push({ x: ct.x - 0.68 * cy, z: ct.z + 0.68 * sy, y: baseY + 0.46, yaw: yaw + Math.PI * 0.5, kind: "cafe" });
    }
  }
  for (let i = 0; i < out.plazaBenches.length; i++) {
    const bn = out.plazaBenches[i];
    const yaw = bn.yaw || 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const baseY = bn.y !== undefined ? bn.y : getLandSurfaceY(bn.x, bn.z);
    for (const lx of [-0.42, 0.42]) {
      out.seatingSpots.push({ x: bn.x + lx * cy + 0.06 * sy, z: bn.z - lx * sy + 0.06 * cy, y: baseY + 0.45, yaw, kind: "plaza" });
    }
  }
}
