import { getNeighborhoodAt } from "../geo/index.ts";
import type { RoadEdge, VehicleType } from "./types.ts";

export const SNAP_DIST = 6.0;
export const SNAP_CELL = 6.0;
export const SPLIT_CELL = 4.5;
export const SIGNAL_CYCLE_SEC = 28.0; // 11s G0, 2.5s Y0, 0.5s Red, 11s G1, 2.5s Y1, 0.5s Red

export const COLONIAL_NARROW_STREETS_RE =
  /arzobispo meri[ñn]o|el conde|las damas|isabel la cat[óo]lica|hostos|padre billini|arzobispo nouel|emiliano tejera|salom[ée] ure[ñn]a|jos[ée] reyes|19 de marzo|luper[óo]n|atarazana|santom[ée]|espaillat|s[áa]nchez|mercedes|restauraci[óo]n/i;

export function hashCoord(x: number, z: number): number {
  let h = (Math.round(x * 0.5) * 374761393 + Math.round(z * 0.5) * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function isPointInZonaColonial(x: number, z: number): boolean {
  try {
    const nb = getNeighborhoodAt(x, z);
    return Boolean(nb && nb.id === "zona_colonial");
  } catch {
    return false;
  }
}

export function computeLaneOffset(edge: RoadEdge, laneIdx: number, type: VehicleType | string): number {
  const halfW = edge.width * 0.5;
  if (edge.oneway) {
    if (edge.width >= 7.2) {
      return laneIdx === 0 ? halfW * 0.35 : -halfW * 0.35;
    }
    return 0;
  }
  // Two-way right-hand traffic (RHT, Dominican Republic)
  if (edge.width >= 11.5 && edge.lanes >= 4) {
    return laneIdx === 0 ? Math.min(3.8, halfW * 0.32) : Math.min(4.8, halfW * 0.68);
  }
  const base = Math.min(3.1, Math.max(1.15, halfW * 0.48));
  if (type === "motoconcho") return Math.max(1.05, base - 0.12);
  return base;
}

export function vehiclesObbClose(
  ax: number, az: number, ayaw: number, aHW: number, aHL: number,
  bx: number, bz: number, byaw: number, bHW: number, bHL: number,
  pad = 0.2
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const fax = Math.sin(ayaw);
  const faz = Math.cos(ayaw);
  const rax = faz;
  const raz = -fax;
  const fbx = Math.sin(byaw);
  const fbz = Math.cos(byaw);
  const rbx = fbz;
  const rbz = -fbx;
  const sep = (ux: number, uz: number): boolean => {
    const dist = Math.abs(dx * ux + dz * uz);
    const projA = aHL * Math.abs(fax * ux + faz * uz) + aHW * Math.abs(rax * ux + raz * uz);
    const projB = bHL * Math.abs(fbx * ux + fbz * uz) + bHW * Math.abs(rbx * ux + rbz * uz);
    return dist >= projA + projB + pad;
  };
  return !(sep(fax, faz) || sep(rax, raz) || sep(fbx, fbz) || sep(rbx, rbz));
}

export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function getTimeOfDayTrafficFactor(timeHours?: number): number {
  if (typeof timeHours !== "number" || Number.isNaN(timeHours)) return 1.0;
  const h = ((timeHours % 24) + 24) % 24;
  if (h >= 7.0 && h < 9.5) return 1.28;   // morning rush
  if (h >= 9.5 && h < 16.5) return 1.00;  // tropical daytime
  if (h >= 16.5 && h < 20.0) return 1.32; // evening rush (tapón!)
  if (h >= 20.0 && h < 23.0) return 0.65; // evening nightlife
  if (h >= 23.0 || h < 5.5) return 0.30;  // quiet late night
  return 0.60;                            // dawn
}
