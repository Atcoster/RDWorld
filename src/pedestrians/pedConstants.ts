import type { CuratedSeatingSpot } from "./pedTypes.ts";

export * from "./pedTypes.ts";

export const PED_GLB_URLS: readonly string[] = [
  "./assets/characters/ped_casual_1.glb",
  "./assets/characters/ped_casual_2.glb",
  "./assets/characters/ped_casual_3.glb",
  "./assets/characters/ped_casual_4.glb",
  "./assets/characters/ped_vendor.glb",
  "./assets/characters/ped_student.glb",
  "./assets/characters/ped_worker.glb",
];

export const SPAWN_MAX_DIST = 180;
export const DESPAWN_DIST = 230;
export const KIOSK_MAX_DIST = 195;
export const KIOSK_DESPAWN_DIST = 240;
export const MAX_PEDS = 96;
export const MAX_GLB_PEDS = 14;
export const PED_MESH_CULL_DIST = 95;
export const MAX_KIOSKS = 8;
export const MAX_AMET = 6;
export const MAX_POLITUR = 6;
export const MAX_SEATED_TOURISTS = 14;
export const SHADOW_POOL_CAP = 160;

export const CURATED_SEATING_SPOTS: readonly CuratedSeatingSpot[] = [
  { x: 1631.9, z: -408.2, y: 0.14, yaw: 0.65, kind: "cafe_conde" },
  { x: 1633.3, z: -407.4, y: 0.14, yaw: -2.45, kind: "cafe_conde" },
  { x: 1635.1, z: -408.5, y: 0.14, yaw: 0.35, kind: "cafe_conde" },
  { x: 1636.4, z: -407.8, y: 0.14, yaw: -2.75, kind: "cafe_conde" },
  { x: 1634.4, z: -411.4, y: 0.14, yaw: 1.45, kind: "cafe_conde" },
  { x: 1636.1, z: -411.1, y: 0.14, yaw: -1.65, kind: "cafe_conde" },
  { x: 1666.0, z: -389.5, y: 0.14, yaw: 0.15, kind: "parque_colon" },
  { x: 1667.2, z: -389.3, y: 0.14, yaw: 0.15, kind: "parque_colon" },
  { x: 1684.5, z: -388.8, y: 0.14, yaw: -0.20, kind: "parque_colon" },
  { x: 1685.7, z: -389.0, y: 0.14, yaw: -0.20, kind: "parque_colon" },
  { x: 1673.2, z: -372.5, y: 0.14, yaw: Math.PI, kind: "parque_colon" },
  { x: 1678.8, z: -372.6, y: 0.14, yaw: Math.PI, kind: "parque_colon" },
];

export const LIVELY_VENDOR_AREAS = new Set<string>([
  "zona_colonial",
  "ciudad_nueva",
  "villa_consuelo",
  "villa_juana",
  "san_carlos",
  "piantini",
  "gazcue",
  "los_mina",
  "malecon",
]);

export function hash01(n: number): number {
  let x = Math.imul((Math.floor(n) % 4294967296) | 0, 2654435761) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 1274126177) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function lerpAngle(a: number, b: number, t: number): number {
  return a + angleDiff(a, b) * t;
}
