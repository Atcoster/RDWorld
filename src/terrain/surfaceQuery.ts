import { ENRICHED_BRIDGES } from "./bridgeSpecs.ts";
import { WATER_Y, getLandSurfaceY, getTerrainY, isOpenWaterChannel } from "./elevationGrid.ts";
import { sampleOverpassesAt } from "./overpassQuery.ts";
import type { EnrichedBridgeSpec, GroundPose } from "./types.ts";

export interface BridgeHit {
  bridge: EnrichedBridgeSpec;
  along: number;
  t: number;
  across: number;
}

export interface RoadSurfaceSample {
  y: number;
  elevated: boolean;
}

export function getBridgeSpecAt(x: number, z: number, pad = 2.0): BridgeHit | null {
  for (let i = 0; i < ENRICHED_BRIDGES.length; i++) {
    const b = ENRICHED_BRIDGES[i];
    if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
    const dx = x - b.ax;
    const dz = z - b.az;
    const along = dx * b.ux + dz * b.uz;
    if (along < -pad || along > b.len + pad) continue;
    const across = Math.abs(dx * b.rx + dz * b.rz);
    if (across <= b.halfWid + pad) {
      return { bridge: b, along, t: Math.max(0, Math.min(1, along / b.len)), across };
    }
  }
  return null;
}

function evalBridgeHitY(hit: BridgeHit, x: number, z: number): { deckY: number; landY: number; onWater: boolean } {
  const b = hit.bridge;
  const distFromStart = Math.max(0, hit.along);
  const distFromEnd = Math.max(0, b.len - hit.along);
  const dEdge = Math.min(distFromStart, distFromEnd);
  const yStart = Math.max(WATER_Y + 2.4, getLandSurfaceY(b.ax, b.az) + 0.12);
  const yEnd = Math.max(WATER_Y + 2.4, getLandSurfaceY(b.bx, b.bz) + 0.12);
  const onWater = isOpenWaterChannel(x, z, 0.0);
  const landY = onWater ? WATER_Y : getLandSurfaceY(x, z);

  if (b.style === "floating_pontoon") {
    const shoreY = distFromStart <= distFromEnd ? yStart : yEnd;
    const ramp = Math.min(b.rampMeters, b.len * 0.42);
    const u = dEdge >= ramp ? 1 : Math.max(0, Math.min(1, dEdge / Math.max(1, ramp)));
    const smooth = u * u * (3 - 2 * u);
    let deckY = shoreY + (b.deckY - shoreY) * smooth;
    if (!onWater) {
      const endFade = Math.min(1, dEdge / 12.0);
      deckY = Math.max(deckY, landY + 0.16 * endFade);
    }
    return { deckY, landY, onWater };
  }

  const chordY = yStart + (yEnd - yStart) * hit.t;
  const peakY = Math.max(b.deckY, Math.max(yStart, yEnd) + 2.6);
  const archLift = Math.max(2.2, peakY - (yStart + yEnd) * 0.5);
  let deckY = chordY + archLift * Math.sin(Math.PI * hit.t);
  if (!onWater) {
    const endFade = Math.min(1, dEdge / 18.0);
    deckY = Math.max(deckY, landY + 0.12 + 0.33 * endFade);
  }
  return { deckY, landY, onWater };
}

export function getBridgeDeckY(x: number, z: number, pad = 3.0, hintY?: number): number | null {
  const hit = getBridgeSpecAt(x, z, pad);
  if (hit) {
    const { deckY, landY, onWater } = evalBridgeHitY(hit, x, z);
    if (!onWater && hintY !== undefined && hintY < landY + 2.4 && deckY - landY > 3.6) return null;
    return deckY;
  }

  const op = sampleOverpassesAt(x, z, pad);
  if (op) {
    if (hintY !== undefined && hintY < op.groundY + 2.4 && op.deckY - op.groundY > 2.8) return null;
    return op.deckY;
  }
  return null;
}

export function getRoadSurfaceY(
  x: number, z: number, ux: number, uz: number, isBridgeFlag: boolean, cls: number
): RoadSurfaceSample {
  const hit = getBridgeSpecAt(x, z, 2.5);
  if (hit) {
    const align = Math.abs(ux * hit.bridge.ux + uz * hit.bridge.uz);
    const { deckY, landY, onWater } = evalBridgeHitY(hit, x, z);
    const deckOuterHW = (hit.bridge.roadHalfWid || 7.2) + (hit.bridge.walkWidth || 1.6);
    if (hit.bridge.style === "floating_pontoon") {
      if (hit.across <= deckOuterHW + 0.5) {
        return { y: deckY, elevated: onWater || deckY - landY > 1.2 };
      }
      return { y: Math.max(WATER_Y + 0.65, landY), elevated: false };
    }
    const onDeckCarriageway = isBridgeFlag && cls <= 2 && hit.across <= hit.bridge.halfWid + 1.5;
    const onDeckRamp = isBridgeFlag && hit.across <= deckOuterHW + 0.5;
    const gentleApproach = deckY - landY <= 2.4 && hit.across <= deckOuterHW + 1.0;
    if (align >= 0.65 && (onDeckCarriageway || onDeckRamp || gentleApproach)) {
      return { y: deckY, elevated: onWater || deckY - landY > 1.2 };
    }
    return { y: Math.max(WATER_Y + 0.65, landY), elevated: false };
  }

  const op = sampleOverpassesAt(x, z, 2.0);
  if (op) {
    const align = Math.abs(ux * op.ux + uz * op.uz);
    if (align >= 0.72 && (isBridgeFlag || cls <= 1)) {
      return { y: op.deckY, elevated: op.deckY - op.groundY > 0.8 };
    }
    return { y: op.groundY, elevated: false };
  }
  return { y: getTerrainY(x, z), elevated: false };
}

export function getSurfaceY(x: number, z: number, hintY?: number): number {
  const bridgeY = getBridgeDeckY(x, z, 3.0, hintY);
  if (bridgeY !== null) return bridgeY;
  return getTerrainY(x, z);
}

export function getRoadSlopePitch(x: number, z: number, yaw: number, wheelbase = 2.6, hintY?: number): number {
  const half = wheelbase * 0.5;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const yFront = getSurfaceY(x + fx * half, z + fz * half, hintY);
  const yBack = getSurfaceY(x - fx * half, z - fz * half, hintY);
  return -Math.atan2(yFront - yBack, wheelbase);
}

export function getVehicleGroundPose(
  x: number, z: number, yaw: number, wheelbase = 2.6, trackWidth = 1.55, hintY?: number
): GroundPose {
  const hw = wheelbase * 0.5, ht = trackWidth * 0.5;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const yC = getSurfaceY(x, z, hintY);
  const sampleWheel = (wx: number, wz: number): number => {
    const sy = getSurfaceY(wx, wz, yC);
    return sy < WATER_Y + 0.2 && yC > WATER_Y + 0.5 ? yC : sy;
  };
  const yFL = sampleWheel(x + fx * hw + rx * ht, z + fz * hw + rz * ht);
  const yFR = sampleWheel(x + fx * hw - rx * ht, z + fz * hw - rz * ht);
  const yRL = sampleWheel(x - fx * hw + rx * ht, z - fz * hw + rz * ht);
  const yRR = sampleWheel(x - fx * hw - rx * ht, z - fz * hw - rz * ht);
  const yFront = (yFL + yFR) * 0.5, yRear = (yRL + yRR) * 0.5;
  const yLeft = (yFL + yRL) * 0.5, yRight = (yFR + yRR) * 0.5;
  const yAvg = (yFL + yFR + yRL + yRR) * 0.25;
  return {
    y: yAvg + Math.max(0, Math.min(0.22, yC - yAvg)) + 0.014,
    pitch: Math.max(-0.42, Math.min(0.42, -Math.atan2(yFront - yRear, Math.max(0.5, wheelbase)))),
    roll: Math.max(-0.26, Math.min(0.26, Math.atan2(yLeft - yRight, Math.max(0.4, trackWidth)))),
  };
}

export function isWaterSurfaceAt(x: number, z: number, bankMargin = 0.0): boolean {
  if (getBridgeSpecAt(x, z, 2.5)) return false;
  return isOpenWaterChannel(x, z, bankMargin);
}
