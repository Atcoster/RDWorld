import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import type { RoadUnionData } from "./roadUnionLoader.ts";

function buildUnionSurfaceGeo(
  vertsXZ: Float32Array, tris: Uint32Array, roadOff: number, uvScale: number,
  shade: [number, number, number], edgeSegs?: Float32Array,
  ox = 0, oz = 0, ts = 400
): THREE.BufferGeometry | null {
  const vCount = vertsXZ.length >> 1;
  const eCount = edgeSegs ? edgeSegs.length >> 2 : 0;
  if (!vCount || tris.length < 3) return null;

  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const emitTri = (
    ax: number, az: number, bx: number, bz: number, cx: number, cz: number, depth = 0
  ): void => {
    const ab = Math.hypot(bx - ax, bz - az);
    const bc = Math.hypot(cx - bx, cz - bz);
    const ca = Math.hypot(ax - cx, az - cz);
    if (depth < 2 && (ab > 16.0 || bc > 16.0 || ca > 16.0)) {
      if (ab >= bc && ab >= ca) {
        const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
        emitTri(ax, az, mx, mz, cx, cz, depth + 1);
        emitTri(mx, mz, bx, bz, cx, cz, depth + 1);
      } else if (bc >= ab && bc >= ca) {
        const mx = (bx + cx) * 0.5, mz = (bz + cz) * 0.5;
        emitTri(ax, az, bx, bz, mx, mz, depth + 1);
        emitTri(ax, az, mx, mz, cx, cz, depth + 1);
      } else {
        const mx = (cx + ax) * 0.5, mz = (cz + az) * 0.5;
        emitTri(ax, az, bx, bz, mx, mz, depth + 1);
        emitTri(mx, mz, bx, bz, cx, cz, depth + 1);
      }
      return;
    }
    const ay = getLandSurfaceY(ax, az) + roadOff;
    const by = getLandSurfaceY(bx, bz) + roadOff;
    const cy = getLandSurfaceY(cx, cz) + roadOff;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const pts: ReadonlyArray<[number, number]> = [[ax, az], [bx, bz], [cx, cz]];
    for (let k = 0; k < 3; k++) {
      const [px, pz] = pts[k];
      const tone = 0.96 + 0.06 * Math.sin(px * 0.07 + pz * 0.05);
      col.push(Math.min(1, shade[0] * tone), Math.min(1, shade[1] * tone), Math.min(1, shade[2] * tone));
      uv.push(px / uvScale, pz / uvScale);
    }
  };

  for (let t = 0; t + 2 < tris.length; t += 3) {
    const ia = tris[t] * 2, ib = tris[t + 1] * 2, ic = tris[t + 2] * 2;
    emitTri(vertsXZ[ia], vertsXZ[ia + 1], vertsXZ[ib], vertsXZ[ib + 1], vertsXZ[ic], vertsXZ[ic + 1]);
  }

  if (edgeSegs && eCount > 0) {
    const drop = 1.35;
    for (let s = 0; s < eCount; s++) {
      const ax = edgeSegs[s * 4], az = edgeSegs[s * 4 + 1];
      const bx = edgeSegs[s * 4 + 2], bz = edgeSegs[s * 4 + 3];
      const onBorder =
        (Math.abs(ax - ox) < 0.75 && Math.abs(bx - ox) < 0.75) ||
        (Math.abs(ax - (ox + ts)) < 0.75 && Math.abs(bx - (ox + ts)) < 0.75) ||
        (Math.abs(az - oz) < 0.75 && Math.abs(bz - oz) < 0.75) ||
        (Math.abs(az - (oz + ts)) < 0.75 && Math.abs(bz - (oz + ts)) < 0.75);
      if (onBorder) continue;
      const yA = getLandSurfaceY(ax, az) + roadOff;
      const yB = getLandSurfaceY(bx, bz) + roadOff;
      const len = Math.hypot(bx - ax, bz - az);
      const u0 = (ax + az) / uvScale, u1 = u0 + len / uvScale;
      pos.push(
        ax, yA, az, bx, yB, bz, bx, yB - drop, bz,
        ax, yA, az, bx, yB - drop, bz, ax, yA - drop, az
      );
      for (let k = 0; k < 6; k++) col.push(shade[0] * 0.78, shade[1] * 0.78, shade[2] * 0.78);
      uv.push(u0, 0, u1, 0, u1, 0.12, u0, 0, u1, 0.12, u0, 0.12);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function addRoadUnionMeshes(
  parent: THREE.Group, data: RoadUnionData, aspMat: THREE.Material, cobMat: THREE.Material,
  ox = 0, oz = 0, ts = 400
): void {
  const aspGeo = buildUnionSurfaceGeo(data.aspVerts, data.aspTris, 0.165, 8, [0.92, 0.93, 0.95], data.edgeSegs, ox, oz, ts);
  if (aspGeo) {
    const m = new THREE.Mesh(aspGeo, aspMat);
    m.receiveShadow = true;
    m.name = "road_union_asphalt";
    parent.add(m);
  }
  const cobGeo = buildUnionSurfaceGeo(data.cobVerts, data.cobTris, 0.172, 4, [0.96, 0.93, 0.88], undefined, ox, oz, ts);
  if (cobGeo) {
    const m = new THREE.Mesh(cobGeo, cobMat);
    m.receiveShadow = true;
    m.name = "road_union_cobble";
    parent.add(m);
  }
}
