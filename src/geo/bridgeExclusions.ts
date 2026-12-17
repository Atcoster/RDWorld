import type { BridgeExclusion, BridgeExclusionSpec } from "./types.ts";

function makeBridgeExclusion(spec: BridgeExclusionSpec): Readonly<BridgeExclusion> {
  const fx = Math.sin(spec.yaw);
  const fz = Math.cos(spec.yaw);
  const rx = Math.cos(spec.yaw);
  const rz = -Math.sin(spec.yaw);
  const pad = spec.seawallPad || 20;
  const corners: readonly [number, number][] = [
    [-spec.halfLen, -spec.halfWid],
    [spec.halfLen, -spec.halfWid],
    [spec.halfLen, spec.halfWid],
    [-spec.halfLen, spec.halfWid],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [al, ac] of corners) {
    const x = spec.cx + fx * al + rx * ac;
    const z = spec.cz + fz * al + rz * ac;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return Object.freeze({
    ...spec,
    seawallPad: pad,
    minX,
    maxX,
    minZ,
    maxZ,
  });
}

export const BRIDGE_EXCLUSIONS: readonly Readonly<BridgeExclusion>[] = Object.freeze([
  makeBridgeExclusion({
    id: "puente_flotante",
    name: "Puente Flotante",
    cx: 1903.0,
    cz: -1054.5,
    yaw: Math.atan2(171.2, -74.7),
    halfLen: 102.0,
    halfWid: 15.0,
    clearanceY: 2.5,
    seawallPad: 14.0,
  }),
  makeBridgeExclusion({
    id: "puente_mella",
    name: "Puente Ramón Matías Mella",
    cx: 1814.45,
    cz: -1263.55,
    yaw: Math.atan2(372.2, -58.8),
    halfLen: 202.0,
    halfWid: 25.0,
    clearanceY: 16.0,
    seawallPad: 18.0,
  }),
  makeBridgeExclusion({
    id: "puente_juan_bosch",
    name: "Puente Juan Bosch",
    cx: 1928.3,
    cz: -1820.6,
    yaw: Math.atan2(680.95, 65.2),
    halfLen: 348.0,
    halfWid: 22.0,
    clearanceY: 22.0,
    seawallPad: 20.0,
  }),
  makeBridgeExclusion({
    id: "puente_duarte",
    name: "Puente Duarte",
    cx: 1878.0,
    cz: -1792.0,
    yaw: Math.atan2(768.1, 63.3),
    halfLen: 388.0,
    halfWid: 20.0,
    clearanceY: 22.0,
    seawallPad: 20.0,
  }),
  makeBridgeExclusion({
    id: "puente_sanchez",
    name: "Puente Francisco del Rosario Sánchez",
    cx: 2159.1,
    cz: -4102.85,
    yaw: Math.atan2(697.35, -506.9),
    halfLen: 432.0,
    halfWid: 28.0,
    clearanceY: 24.0,
    seawallPad: 22.0,
  }),
]);
