import * as THREE from "three";
import { mergeGeometries } from "../../utils/BufferGeometryUtils.js";
import type { PedSharedAssets } from "./pedCatalog.ts";
import { hash01 } from "./pedConstants.ts";

const _m4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scl = new THREE.Vector3();
const _col = new THREE.Color();

export interface PedAppearanceOverride {
  app?: {
    skinHex: number;
    topHex: number;
    bottomHex: number;
    hairHex: number;
    helmetHex: number;
    hasVest: boolean;
    vestHex: number;
    hasHelmet: boolean;
  } | null;
  isMoto?: boolean;
  specialRole?: string | null;
  outfitStyle?: string | null;
  seated?: boolean;
}

export interface OutfitPalette {
  app: PedAppearanceOverride["app"];
  isMoto: boolean;
  specialRole: string | null;
  isSeated: boolean;
  outfitStyle: string;
  isPoliceOrAmet: boolean;
  isFemale: boolean;
  wearsDress: boolean;
  skinHex: number;
  topHex: number;
  bottomHex: number;
  hairHex: number;
  shoeHex: number;
  r1: number;
  r4: number;
  r5: number;
}

export function makeColoredPart(
  baseGeo: THREE.BufferGeometry,
  hex: number,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.BufferGeometry {
  const g = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
  if (g.attributes.uv) g.deleteAttribute("uv");
  if (!g.attributes.normal) g.computeVertexNormals();
  if (px !== 0 || py !== 0 || pz !== 0 || rx !== 0 || ry !== 0 || rz !== 0 || sx !== 1 || sy !== 1 || sz !== 1) {
    _pos.set(px, py, pz);
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _scl.set(sx, sy, sz);
    _m4.compose(_pos, _quat, _scl);
    g.applyMatrix4(_m4);
  }
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  _col.setHex(hex);
  const { r, g: gr, b } = _col;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    colors[i3] = r;
    colors[i3 + 1] = gr;
    colors[i3 + 2] = b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

export function mergeLimbParts(
  parts: THREE.BufferGeometry[],
  mat: THREE.Material,
  name: string,
  castShadow = true
): THREE.Mesh {
  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = name;
  mesh.castShadow = castShadow;
  return mesh;
}

export function pickCivilianStyle(
  seed: number,
  isVendor: boolean,
  appearanceOverride: PedAppearanceOverride | null
): string {
  if (isVendor) return "vendor";
  if (appearanceOverride && appearanceOverride.specialRole) return appearanceOverride.specialRole;
  if (appearanceOverride && appearanceOverride.outfitStyle) return appearanceOverride.outfitStyle;
  const r = hash01(seed + 409);
  if (r < 0.16) return "student";
  if (r < 0.30) return "business";
  if (r < 0.42) return "worker";
  if (r < 0.54) return "tourist";
  return "casual";
}

export function resolveOutfitPalette(
  A: PedSharedAssets,
  seed: number,
  isVendor: boolean,
  appearanceOverride: PedAppearanceOverride | null
): OutfitPalette {
  const r0 = hash01(seed + 11);
  const r1 = hash01(seed + 23);
  const r2 = hash01(seed + 37);
  const r3 = hash01(seed + 53);
  const r4 = hash01(seed + 71);
  const r5 = hash01(seed + 89);

  const app = appearanceOverride ? appearanceOverride.app || null : null;
  const isMoto = Boolean(appearanceOverride && appearanceOverride.isMoto);
  const specialRole = appearanceOverride ? appearanceOverride.specialRole || null : null;
  const isSeated = Boolean(appearanceOverride && appearanceOverride.seated);
  const outfitStyle = pickCivilianStyle(seed, isVendor, appearanceOverride);
  const isPoliceOrAmet =
    specialRole === "amet" || specialRole === "politur" || specialRole === "policia_nacional";

  const isFemale = app || isPoliceOrAmet || outfitStyle === "worker" ? false : r0 < 0.48;
  const wearsDress =
    app || isPoliceOrAmet || isSeated || outfitStyle === "worker" || outfitStyle === "student"
      ? false
      : isFemale && !isVendor && r1 < 0.44;

  const skinHex = app
    ? app.skinHex
    : A.skinColors[Math.floor(r2 * A.skinColors.length) % A.skinColors.length];

  let topHex: number;
  let bottomHex: number;
  if (specialRole === "amet") {
    topHex = 0x1b4728;
    bottomHex = 0x15361f;
  } else if (specialRole === "politur") {
    topHex = 0xf2f5f8;
    bottomHex = 0x16243d;
  } else if (specialRole === "policia_nacional") {
    topHex = 0x6b7785;
    bottomHex = 0x252c36;
  } else if (app) {
    topHex = app.topHex;
    bottomHex = app.bottomHex;
  } else if (outfitStyle === "business") {
    topHex = A.businessTopColors[Math.floor(r3 * A.businessTopColors.length) % A.businessTopColors.length];
    bottomHex =
      A.businessBottomColors[Math.floor(r4 * A.businessBottomColors.length) % A.businessBottomColors.length];
  } else if (outfitStyle === "student") {
    topHex = A.studentTopColors[Math.floor(r3 * A.studentTopColors.length) % A.studentTopColors.length];
    bottomHex =
      A.studentBottomColors[Math.floor(r4 * A.studentBottomColors.length) % A.studentBottomColors.length];
  } else if (outfitStyle === "worker") {
    topHex = A.workerTopColors[Math.floor(r3 * A.workerTopColors.length) % A.workerTopColors.length];
    bottomHex = A.bottomColors[Math.floor(r4 * A.bottomColors.length) % A.bottomColors.length];
  } else {
    topHex = isVendor
      ? A.topColors[Math.floor(r3 * 6) % A.topColors.length]
      : A.topColors[Math.floor(r3 * A.topColors.length) % A.topColors.length];
    bottomHex = wearsDress
      ? topHex
      : A.bottomColors[Math.floor(r4 * A.bottomColors.length) % A.bottomColors.length];
  }

  const hairHex = app
    ? app.hairHex
    : A.hairColors[Math.floor(r5 * A.hairColors.length) % A.hairColors.length];
  const shoeHex = isPoliceOrAmet
    ? 0x16181c
    : A.shoeColors[Math.floor(hash01(seed + 101) * A.shoeColors.length) % A.shoeColors.length];

  return {
    app, isMoto, specialRole, isSeated, outfitStyle, isPoliceOrAmet,
    isFemale, wearsDress, skinHex, topHex, bottomHex, hairHex, shoeHex, r1, r4, r5,
  };
}
