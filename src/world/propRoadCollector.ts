import { getCoastlineZAtX, getNeighborhoodAt } from "../geo/index.ts";
import { getLandSurfaceY, getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInZonaColonial, resolveRoadOverride } from "../geo/index.ts";
import { isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import type { PlacementContext } from "./propPlacementChecks.ts";
import { collectSidewalkMicroProp, pushStreetTree } from "./propRoadFurniture.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import { hash01, type PropData, type StrLookupFn } from "./worldTypes.ts";

export function collectRoadSideProps(
  tile: ParsedTile, ox: number, oz: number, strFn: StrLookupFn,
  overlays: any, rand: () => number, ctx: PlacementContext, out: PropData
): void {
  const usedSignNames = new Set<string>();
  const ts = tile.ts || 400;
  const inTilePad = (px: number, pz: number): boolean =>
    px >= ox - 16 && px <= ox + ts + 16 && pz >= oz - 16 && pz <= oz + ts + 16;
  for (let ri = 0; ri < tile.roads.length; ri++) {
    const rd = tile.roads[ri];
    const n = rd.pts.length >> 1;
    if (n < 2) continue;
    const roadName = rd.nameIdx ? strFn(rd.nameIdx) : "";
    const midPtIdx = (n >> 1) * 2;
    const isBridgeRoad = Boolean(rd.flags & 2) || Boolean((rd as any).isBridge) || /puente|elevado/i.test(roadName);
    const isZcRd = !isBridgeRoad && isPointInZonaColonial(rd.pts[midPtIdx] + ox, rd.pts[midPtIdx + 1] + oz);
    const rOv = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZcRd, overlays?.roadOverrides);
    const w = Math.max(1.6, rOv.width) * 0.5;
    const isMain = rd.cls <= 3;
    const spacing = rd.cls <= 2 ? 19 : isMain ? 23 : 34;
    let dist = 0;
    const poleSide = hash01((rd.id || 1) + 19) < 0.5 ? 1 : -1;
    let side = poleSide;
    let roadTotalLen = 0;
    for (let i = 0; i + 1 < n; i++) roadTotalLen += Math.hypot(rd.pts[(i + 1) * 2] - rd.pts[i * 2], rd.pts[(i + 1) * 2 + 1] - rd.pts[i * 2 + 1]);

    if (rd.nameIdx && rd.cls >= 1 && rd.cls <= 4 && out.signs.length < 10 && roadName.length >= 3 && !usedSignNames.has(roadName)) {
      const ax = rd.pts[0] + ox, az = rd.pts[1] + oz, bx = rd.pts[2] + ox, bz = rd.pts[3] + oz;
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 4) {
        const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz * side, nz = ux * side;
        const sx = ax + ux * 2.5 + nx * (w + 0.95), sz = az + uz * 2.5 + nz * (w + 0.95);
        if (inTilePad(sx, sz) && !ctx.isInsideBuilding(sx, sz, 0.8) && !ctx.isOnRoad(sx, sz, 0.3) && sz < getCoastlineZAtX(sx) - 2 && !isWaterSurfaceAt(sx, sz, 1.5) && !isPointInOzamaOrBridgeWorld(sx, sz, 5.0)) {
          usedSignNames.add(roadName);
          out.signs.push({ x: sx, y: getLandSurfaceY(sx, sz), z: sz, yaw: Math.atan2(ux, uz), name: roadName, isAvenue: /^(av|avenida|autopista|expreso|blvd|boulevard|malec|paseo)/i.test(roadName) || rd.cls <= 2 });
        }
      }
    }

    for (let i = 0; i + 1 < n; i++) {
      const ax = rd.pts[i * 2] + ox, az = rd.pts[i * 2 + 1] + oz, bx = rd.pts[(i + 1) * 2] + ox, bz = rd.pts[(i + 1) * 2 + 1] + oz;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 0.1) continue;
      const ux = dx / len, uz = dz / len, nx = -uz * side, nz = ux * side;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      const segNbId = getNeighborhoodAt(mx, mz)?.id || "";
      const isSegZc = !isBridgeRoad && isPointInZonaColonial(mx, mz);
      const segOnBridge = isBridgeRoad || isPointInOzamaOrBridgeWorld(mx, mz, 5.0) || isWaterSurfaceAt(mx, mz, 1.0);

      let s0 = spacing - (dist % spacing);
      while (!segOnBridge && s0 < len && out.royalPalms.length + out.coconutPalms.length + out.streetTrees.length + out.tropicalTrees.length + out.colonialOaks.length < 220) {
        const t = s0 / len, off = w + 2.35 + rand() * 1.6;
        const tx = ax + dx * t + nx * off, tz = az + dz * t + nz * off;
        if (inTilePad(tx, tz) && rand() > 0.18 && ctx.isValidTreeSpot(tx, tz)) pushStreetTree(tx, tz, w, rd.cls, isSegZc, rand, out);
        if (rd.cls <= 2 && out.shrubs.length < 140 && s0 + spacing * 0.5 < len && rand() < 0.65) {
          const ts2 = (s0 + spacing * 0.5) / len, sx = ax + dx * ts2 + nx * (w + 1.45), sz = az + dz * ts2 + nz * (w + 1.45);
          if (inTilePad(sx, sz) && ctx.isValidShrubSpot(sx, sz)) out.shrubs.push({ x: sx, y: getLandSurfaceY(sx, sz), z: sz, scale: 0.75 + rand() * 0.50, yaw: rand() * Math.PI * 2, variant: rand() });
        }
        s0 += spacing;
      }

      if (!segOnBridge && isSegZc && rd.cls >= 2 && rd.cls <= 5 && w >= 2.0) {
        let l0 = 24 - (dist % 24);
        while (l0 < len && out.colonialLamps.length < 160) {
          const t = l0 / len, lx = ax + dx * t + nx * (w + 0.24), lz = az + dz * t + nz * (w + 0.24);
          if (inTilePad(lx, lz) && isPointInZonaColonial(lx, lz) && lz < getCoastlineZAtX(lx) - 2 && !isWaterSurfaceAt(lx, lz, 1.5) && !isPointInOzamaOrBridgeWorld(lx, lz, 5.0) && !ctx.isInOverpassCorridor(lx, lz, 4.5) && !ctx.isInsideBuilding(lx, lz, 0.5) && !ctx.isOnRoad(lx, lz, 0.45, true)) {
            out.colonialLamps.push({ x: lx, y: getLandSurfaceY(lx, lz), z: lz, yaw: Math.atan2(-nx, -nz) });
          }
          l0 += 24;
        }
      } else if (!segOnBridge && !isSegZc && rd.cls <= 5 && roadTotalLen >= 22) {
        const pnx = -uz * poleSide, pnz = ux * poleSide;
        const poleStep = rd.cls <= 3 ? 32 : 42;
        let p0 = poleStep - (dist % poleStep);
        while (p0 < len && out.poles.length < 240) {
          const t = p0 / len, px = ax + dx * t + pnx * (w + 0.78), pz = az + dz * t + pnz * (w + 0.78);
          if (inTilePad(px, pz) && !isPointInZonaColonial(px, pz) && !isWaterSurfaceAt(px, pz, 1.5) && !isPointInOzamaOrBridgeWorld(px, pz, 5.0) && !ctx.isInOverpassCorridor(px, pz, 4.5) && !ctx.isInsideBuilding(px, pz, 0.55) && !ctx.isOnRoad(px, pz, 0.45, true)) {
            out.poles.push({ x: px, y: getLandSurfaceY(px, pz), z: pz, yaw: Math.atan2(-pnx, -pnz), chainId: rd.id });
          }
          p0 += poleStep;
        }
      }

      if (!segOnBridge && isSegZc && rd.cls >= 2 && rd.cls <= 4 && w >= 2.0 && roadTotalLen > 14) {
        let b0 = 7.5 - (dist % 7.5);
        while (b0 < len && out.bollards.length < 200) {
          const totalS = dist + b0;
          if (totalS >= 6.0 && totalS <= roadTotalLen - 6.0 && !(i === 0 && b0 < 6.0) && !(i === n - 2 && len - b0 < 6.0)) {
            const t = b0 / len, cxBase = ax + dx * t, czBase = az + dz * t;
            if (inTilePad(cxBase, czBase) && !ctx.isNearIntersection(cxBase, czBase, 6.0)) {
              for (const bSide of [side, -side]) {
                if (out.bollards.length >= 200) break;
                const bx2 = cxBase + (-uz * bSide) * (w + 0.22), bz2 = czBase + (ux * bSide) * (w + 0.22);
                if (isPointInZonaColonial(bx2, bz2) && bz2 < getCoastlineZAtX(bx2) - 2 && !isWaterSurfaceAt(bx2, bz2, 1.5) && !isPointInOzamaOrBridgeWorld(bx2, bz2, 5.0) && !ctx.isInsideBuilding(bx2, bz2, 0.4) && !ctx.isOnRoad(bx2, bz2, 0.14)) {
                  out.bollards.push({ x: bx2, y: getLandSurfaceY(bx2, bz2), z: bz2, yaw: Math.atan2(ux, uz) });
                }
              }
            }
          }
          b0 += 7.5;
        }
      }

      if (!segOnBridge && inTilePad(mx, mz) && rd.cls >= 1 && rd.cls <= 4 && len >= 14 && w >= 2.0) collectSidewalkMicroProp(rd, i, ax, az, bx, bz, ux, uz, nx, nz, w, isSegZc, segNbId, ctx, out);

      if (!segOnBridge && isSegZc && rd.cls === 6 && len >= 6) {
        let c0 = 7 - (dist % 14);
        if (c0 < 3) c0 += 14;
        while (c0 < len - 3 && out.cafeTerraces.length + out.cafeUmbrellas.length < 48) {
          const t = c0 / len, cx = ax + dx * t + nx * (w + 1.85), cz = az + dz * t + nz * (w + 1.85);
          if (inTilePad(cx, cz) && ctx.canPlaceCafe(cx, cz, out.cafeTerraces, out.cafeUmbrellas)) {
            const cy = getLandSurfaceY(cx, cz);
            if (out.cafeUmbrellas.length < 24 && rand() < 0.65) out.cafeUmbrellas.push({ x: cx, y: cy, z: cz, yaw: Math.atan2(ux, uz) });
            else out.cafeTerraces.push({ x: cx, y: cy, z: cz, yaw: Math.atan2(ux, uz) });
          }
          c0 += 14;
        }
      }

      if (!segOnBridge && inTilePad(mx, mz) && rd.cls >= 1 && rd.cls <= 4) {
        let m0 = 80 - (dist % 80);
        while (m0 < len && out.manholes.length < 36) {
          const t = m0 / len, lat = (rand() - 0.5) * w * 0.75, mhx = ax + dx * t - uz * lat, mhz = az + dz * t + ux * lat;
          if (!isWaterSurfaceAt(mhx, mhz, 1.5) && !isPointInOzamaOrBridgeWorld(mhx, mhz, 5.0)) {
            out.manholes.push({ x: mhx, y: getSurfaceY(mhx, mhz), z: mhz });
            if (out.drains.length < 36) {
              const dxG = ax + dx * t + nx * (w - 0.32), dzG = az + dz * t + nz * (w - 0.32);
              out.drains.push({ x: dxG, y: getSurfaceY(dxG, dzG), z: dzG, yaw: Math.atan2(ux, uz) });
            }
          }
          m0 += 80;
        }
      }
      dist += len;
      if ((dist | 0) % (spacing * 2) < spacing) side = -side;
    }
  }
}
