import { getCoastlineZAtX } from "../geo/index.ts";
import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import type { PlacementContext } from "./propPlacementChecks.ts";
import type { TileRoad } from "./tileBinaryParser.ts";
import { hash01, type PropData } from "./worldTypes.ts";

export function pushStreetTree(
  tx: number, tz: number, w: number, cls: number, isSegZc: boolean,
  rand: () => number, out: PropData
): void {
  const coastDist = getCoastlineZAtX(tx) - tz;
  const rType = rand();
  const yaw = rand() * Math.PI * 2;
  const ty = getLandSurfaceY(tx, tz);
  if (coastDist < 380) {
    if (rType < 0.42) out.coconutPalms.push({ x: tx, y: ty, z: tz, scale: 0.88 + rand() * 0.34, yaw });
    else if (rType < 0.80) out.royalPalms.push({ x: tx, y: ty, z: tz, scale: 0.85 + rand() * 0.35, yaw });
    else if (rType < 0.92) out.tropicalTrees.push({ x: tx, y: ty, z: tz, scale: 0.86 + rand() * 0.34, yaw });
    else out.streetTrees.push({ x: tx, y: ty, z: tz, scale: 0.85 + rand() * 0.32, yaw });
  } else if (isSegZc) {
    if (w <= 3.6) {
      if (rType < 0.50) out.streetTrees.push({ x: tx, y: ty, z: tz, scale: 0.72 + rand() * 0.18, yaw });
      else out.royalPalms.push({ x: tx, y: ty, z: tz, scale: 0.80 + rand() * 0.25, yaw });
    } else {
      if (rType < 0.45) out.colonialOaks.push({ x: tx, y: ty, z: tz, scale: 0.82 + rand() * 0.24, yaw });
      else if (rType < 0.75) out.tropicalTrees.push({ x: tx, y: ty, z: tz, scale: 0.80 + rand() * 0.28, yaw });
      else out.royalPalms.push({ x: tx, y: ty, z: tz, scale: 0.84 + rand() * 0.30, yaw });
    }
  } else if (cls <= 2) {
    if (rType < 0.28) out.royalPalms.push({ x: tx, y: ty, z: tz, scale: 0.84 + rand() * 0.36, yaw });
    else if (rType < 0.38) out.coconutPalms.push({ x: tx, y: ty, z: tz, scale: 0.84 + rand() * 0.30, yaw });
    else if (rType < 0.70) out.tropicalTrees.push({ x: tx, y: ty, z: tz, scale: 0.84 + rand() * 0.38, yaw });
    else out.streetTrees.push({ x: tx, y: ty, z: tz, scale: 0.82 + rand() * 0.38, yaw });
  } else {
    if (rType < 0.20) out.royalPalms.push({ x: tx, y: ty, z: tz, scale: 0.82 + rand() * 0.36, yaw });
    else if (rType < 0.28) out.coconutPalms.push({ x: tx, y: ty, z: tz, scale: 0.84 + rand() * 0.30, yaw });
    else if (rType < 0.64) out.tropicalTrees.push({ x: tx, y: ty, z: tz, scale: 0.80 + rand() * 0.40, yaw });
    else out.streetTrees.push({ x: tx, y: ty, z: tz, scale: 0.78 + rand() * 0.42, yaw });
  }
}

export function collectSidewalkMicroProp(
  rd: TileRoad, i: number, ax: number, az: number, bx: number, bz: number,
  ux: number, uz: number, nx: number, nz: number, w: number,
  isSegZc: boolean, segNbId: string, ctx: PlacementContext, out: PropData
): void {
  const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
  const px = midX + nx * (w + 0.65), pz = midZ + nz * (w + 0.65);
  if (pz >= getCoastlineZAtX(px) - 3 || isWaterSurfaceAt(px, pz, 1.5) || isPointInOzamaOrBridgeWorld(px, pz, 5.0) || ctx.isNearIntersection(midX, midZ, 6.5)) return;
  const yaw = Math.atan2(-nx, -nz), alongYaw = Math.atan2(ux, uz);
  const hProp = hash01((rd.id || 7) + i * 53), pyProp = getLandSurfaceY(px, pz);

  if (out.hydrants.length < 8 && hProp < 0.14 && !ctx.isOnRoad(px, pz, 0.45) && !ctx.isInsideBuilding(px, pz, 0.6)) {
    out.hydrants.push({ x: px, y: pyProp, z: pz, yaw });
  } else if (out.trashBins.length < 10 && hProp >= 0.14 && hProp < 0.34 && !ctx.isOnRoad(px, pz, 0.45) && !ctx.isInsideBuilding(px, pz, 0.6)) {
    out.trashBins.push({ x: px, y: pyProp, z: pz, yaw });
  } else if (out.parkedMotos.length < 8 && hProp >= 0.34 && hProp < 0.50 && !ctx.isOnRoad(px, pz, 0.45) && !ctx.isInsideBuilding(px, pz, 0.75)) {
    out.parkedMotos.push({ x: px, y: pyProp, z: pz, yaw: alongYaw });
  } else if (out.utilityBoxes.length < 6 && !isSegZc && hProp >= 0.50 && hProp < 0.62) {
    const uxP = midX + nx * (w + 1.05), uzP = midZ + nz * (w + 1.05);
    if (!isWaterSurfaceAt(uxP, uzP, 1.5) && !isPointInOzamaOrBridgeWorld(uxP, uzP, 5.0) && !ctx.isOnRoad(uxP, uzP, 0.75) && !ctx.isInsideBuilding(uxP, uzP, 0.65)) {
      out.utilityBoxes.push({ x: uxP, y: getLandSurfaceY(uxP, uzP), z: uzP, yaw });
    }
  } else if (isSegZc && out.streetBarriers.length < 6 && hProp >= 0.62 && hProp < 0.74 && !ctx.isOnRoad(px, pz, 0.35) && !ctx.isInsideBuilding(px, pz, 0.6)) {
    out.streetBarriers.push({ x: px, y: pyProp, z: pz, yaw: alongYaw });
  } else if (out.marketStalls.length < 4 && /villa_consuelo|villa_juana|los_mina|zona_colonial/.test(segNbId) && hProp >= 0.74 && hProp < 0.82) {
    const mxP = midX + nx * (w + 1.55), mzP = midZ + nz * (w + 1.55);
    if (!isWaterSurfaceAt(mxP, mzP, 1.5) && !isPointInOzamaOrBridgeWorld(mxP, mzP, 5.0) && !ctx.isOnRoad(mxP, mzP, 1.35) && !ctx.isInsideBuilding(mxP, mzP, 1.15)) {
      out.marketStalls.push({ x: mxP, y: getLandSurfaceY(mxP, mzP), z: mzP, yaw });
    }
  }
}
