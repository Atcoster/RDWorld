import * as THREE from "three";
import {
  ALL_LANDMARKS,
  CUSTOM_LANDMARK_COLLIDERS,
  EXTRA_LANDMARK_BY_ID,
  defaultHalfExtents,
  type CircleCollider,
  type ColliderPart,
  type CustomColliderSpec,
  type LandmarkCollider,
  type MultiPartObbCollider,
  type ObbCollider,
} from "./catalog.ts";

function isCircleSpec(c: CustomColliderSpec | undefined): c is { kind: "circle"; radius: number } {
  return Boolean(c && (c as { kind?: string }).kind === "circle");
}

function isCircleCollider(c: LandmarkCollider): c is CircleCollider {
  return (c as CircleCollider).kind === "circle";
}

function isMultiPartCollider(c: LandmarkCollider): c is MultiPartObbCollider {
  return Array.isArray((c as MultiPartObbCollider).parts);
}

export function buildLandmarkColliders(): {
  colliders: LandmarkCollider[];
  collById: Map<string, LandmarkCollider>;
} {
  const colliders: LandmarkCollider[] = [];
  const collById = new Map<string, LandmarkCollider>();

  for (const lm of ALL_LANDMARKS) {
    const custom = CUSTOM_LANDMARK_COLLIDERS[lm.id];
    if (!lm.modelPath && !custom) continue;
    let col: LandmarkCollider;

    if (isCircleSpec(custom)) {
      col = {
        id: lm.id,
        kind: "circle",
        x: lm.x,
        z: lm.z,
        radius: custom.radius,
        boundR: custom.radius + 2,
      };
    } else if (custom && custom.parts) {
      const rot = lm.rotationY || 0;
      let maxR = 0;
      for (let p = 0; p < custom.parts.length; p++) {
        const part = custom.parts[p];
        const mx = Math.max(Math.abs(part.minX), Math.abs(part.maxX));
        const mz = Math.max(Math.abs(part.minZ), Math.abs(part.maxZ));
        const pr = Math.hypot(mx, mz);
        if (pr > maxR) maxR = pr;
      }
      col = {
        id: lm.id,
        x: lm.x,
        z: lm.z,
        cos: Math.cos(rot),
        sin: Math.sin(rot),
        cosInv: Math.cos(rot),
        sinInv: Math.sin(rot),
        parts: custom.parts,
        boundR: maxR + 2,
      };
    } else {
      const rot = lm.rotationY || 0;
      const ext = defaultHalfExtents(lm);
      col = {
        id: lm.id,
        x: lm.x,
        z: lm.z,
        cos: Math.cos(rot),
        sin: Math.sin(rot),
        cosInv: Math.cos(rot),
        sinInv: Math.sin(rot),
        minX: ext.minX,
        maxX: ext.maxX,
        minZ: ext.minZ,
        maxZ: ext.maxZ,
        boundR: Math.hypot(Math.max(Math.abs(ext.minX), Math.abs(ext.maxX)), Math.max(Math.abs(ext.minZ), Math.abs(ext.maxZ))) + 2,
      };
    }
    colliders.push(col);
    collById.set(lm.id, col);
  }

  return { colliders, collById };
}

export function refineColliderFromBox(
  collById: Map<string, LandmarkCollider>,
  id: string,
  box: THREE.Box3
): void {
  const col = collById.get(id);
  if (!col || !box || box.isEmpty()) return;
  if (isCircleCollider(col) || isMultiPartCollider(col)) return;
  const obb = col as ObbCollider;
  const lm = EXTRA_LANDMARK_BY_ID.get(id);
  const sx = lm && lm.scale ? (lm.scale[0] || 1) : 1;
  const sz = lm && lm.scale ? (lm.scale[2] || 1) : 1;
  const inset = 0.5;
  const minX = Math.min(-2, box.min.x * sx + inset);
  const maxX = Math.max(2, box.max.x * sx - inset);
  const minZ = Math.min(-2, box.min.z * sz + inset);
  const maxZ = Math.max(2, box.max.z * sz - inset);
  obb.minX = minX;
  obb.maxX = maxX;
  obb.minZ = minZ;
  obb.maxZ = maxZ;
  obb.boundR = Math.hypot(Math.max(Math.abs(minX), Math.abs(maxX)), Math.max(Math.abs(minZ), Math.abs(maxZ))) + 2;
}

function pushOutLocalBox(
  lx: number,
  lz: number,
  box: ColliderPart,
  r: number
): [number, number, boolean] {
  const ex0 = box.minX - r;
  const ex1 = box.maxX + r;
  const ez0 = box.minZ - r;
  const ez1 = box.maxZ + r;
  if (lx < ex0 || lx > ex1 || lz < ez0 || lz > ez1) {
    return [lx, lz, false];
  }
  const dl = lx - ex0;
  const dr = ex1 - lx;
  const dn = lz - ez0;
  const df = ez1 - lz;
  const m = Math.min(dl, dr, dn, df);
  if (m === dl) lx = ex0;
  else if (m === dr) lx = ex1;
  else if (m === dn) lz = ez0;
  else lz = ez1;
  return [lx, lz, true];
}

export function collideLandmarks(
  colliders: readonly LandmarkCollider[],
  x: number,
  z: number,
  r: number
): [number, number] {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dx = x - c.x;
    const dz = z - c.z;
    const maxD = c.boundR + r;
    if (dx * dx + dz * dz > maxD * maxD) continue;

    if (isCircleCollider(c)) {
      const minDist = c.radius + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        if (d > 1e-4) {
          const s = minDist / d;
          x = c.x + dx * s;
          z = c.z + dz * s;
        } else {
          x = c.x + minDist;
        }
      }
      continue;
    }

    let lx = dx * c.cos - dz * c.sin;
    let lz = dx * c.sin + dz * c.cos;
    let moved = false;

    if (isMultiPartCollider(c)) {
      for (let pass = 0; pass < 2; pass++) {
        let passMoved = false;
        for (let p = 0; p < c.parts.length; p++) {
          const [nx, nz, hit] = pushOutLocalBox(lx, lz, c.parts[p], r);
          if (hit) {
            lx = nx;
            lz = nz;
            moved = true;
            passMoved = true;
          }
        }
        if (!passMoved) break;
      }
    } else {
      const [nx, nz, hit] = pushOutLocalBox(lx, lz, c, r);
      lx = nx;
      lz = nz;
      moved = hit;
    }

    if (moved) {
      x = c.x + (lx * c.cosInv + lz * c.sinInv);
      z = c.z + (-lx * c.sinInv + lz * c.cosInv);
    }
  }
  return [x, z];
}
