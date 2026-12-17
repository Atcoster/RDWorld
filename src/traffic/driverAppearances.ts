import type { DriverAppearance, VehicleType } from "./types.ts";
import { VEHICLE_SPECS, VEHICLE_TYPES } from "./vehicleSpecs.ts";

const DRIVER_SKIN_PALETTE = [0xd8a984, 0xc7926b, 0xb57c54, 0x9b6540, 0x7e4e2d, 0x5d3720];
const DRIVER_TOP_PALETTE = [
  0xf0ebe0, 0xe6ddc8, 0x3b7ea1, 0x2f7a73, 0x1f3d5c, 0xc85a44,
  0xd68c3a, 0xb03a48, 0x4d6b47, 0x323842, 0x7a6a8a, 0xd9c5a0,
];
const DRIVER_BOTTOM_PALETTE = [0x283a58, 0x4b6485, 0xa99776, 0x2b2d33, 0x202b3d, 0x485241, 0x47382e];
const DRIVER_HAIR_PALETTE = [0x161210, 0x241a14, 0x35251b, 0x1d1a18];
const MOTO_VEST_PALETTE = [0xe86d1f, 0xa7d629, 0xe09f1f, 0x2266aa, 0xd94b28];
const MOTO_HELMET_PALETTE = [0x1e2228, 0x252b34, 0xc92a2a, 0x1d4b8c, 0xe6e8eb, 0xd6881f, 0x2f6b3e];

export const CAR_PAINT_PALETTE = [
  0xf2f3f5, // pearl white
  0xcfd5dc, // silver metallic
  0x262a30, // obsidian black
  0x545c66, // gunmetal grey
  0x9e1f24, // crimson red
  0x1d4885, // deep navy blue
  0x2c6642, // tropical dark green
  0xc9bc9e, // champagne sand
  0x8b4a2b, // terracotta bronze
  0x365b7d, // steel blue
  0xe4dfd1, // warm cream
  0x6b2232, // burgundy wine
];

function hashSeed01(n: number): number {
  let x = Math.imul((n | 0) + 1, 2654435761) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 1274126177) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function getDriverAppearance(seed: number): DriverAppearance {
  const s = (Number(seed) || 0) | 0;
  const pick = (arr: number[], salt: number): number =>
    arr[Math.floor(hashSeed01(s + salt) * arr.length) % arr.length];
  return {
    skinHex: pick(DRIVER_SKIN_PALETTE, 11),
    topHex: pick(DRIVER_TOP_PALETTE, 29),
    bottomHex: pick(DRIVER_BOTTOM_PALETTE, 47),
    hairHex: pick(DRIVER_HAIR_PALETTE, 67),
    helmetHex: pick(MOTO_HELMET_PALETTE, 83),
    hasVest: hashSeed01(s + 101) < 0.78,
    vestHex: pick(MOTO_VEST_PALETTE, 113),
    hasHelmet: hashSeed01(s + 131) < 0.84,
  };
}

export function pickPaintColor(type: VehicleType, rng: () => number = Math.random): number {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  if (spec.livery && spec.liveryPalette) {
    return spec.liveryPalette[(rng() * spec.liveryPalette.length) | 0];
  }
  return CAR_PAINT_PALETTE[(rng() * CAR_PAINT_PALETTE.length) | 0];
}

const TOTAL_VEHICLE_WEIGHT =
  VEHICLE_TYPES.reduce((sum, t) => sum + (VEHICLE_SPECS[t]?.weight || 0), 0) || 1.0;

export function pickWeightedVehicleType(): VehicleType {
  let r = Math.random() * TOTAL_VEHICLE_WEIGHT;
  for (let i = 0; i < VEHICLE_TYPES.length; i++) {
    const t = VEHICLE_TYPES[i];
    r -= VEHICLE_SPECS[t].weight;
    if (r <= 0) return t;
  }
  return "sedan";
}
