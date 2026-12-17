import * as THREE from "three";
import { RIO_OZAMA_POINTS } from "../geo/index.ts";
import { OZAMA_CHANNEL_POLYGON } from "../geo/index.ts";
import { clamp01 } from "./presets.ts";

export function buildRiverGeometry(uvScale: number): THREE.BufferGeometry | null {
  if (Array.isArray(OZAMA_CHANNEL_POLYGON) && OZAMA_CHANNEL_POLYGON.length >= 3) {
    const contour = OZAMA_CHANNEL_POLYGON.map(([x, z]) => new THREE.Vector2(x, z));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    if (tris && tris.length > 0) {
      const rPos: number[] = [];
      const rCol: number[] = [];
      const rUv: number[] = [];
      const rShore: number[] = [];
      const colUp = new THREE.Color(0x11495b);
      const colHarbor = new THREE.Color(0x17697f);
      const colMouth = new THREE.Color(0x32b4c6);
      const tmpCol = new THREE.Color();

      const getRiverColor = (z: number, target: THREE.Color) => {
        if (z < -1200) {
          return target.copy(colUp).lerp(colHarbor, clamp01((z + 4150) / 2950) * 0.65);
        }
        if (z < 80) {
          return target.copy(colUp).lerp(colHarbor, 0.65 + 0.35 * clamp01((z + 1200) / 1280));
        }
        return target.copy(colHarbor).lerp(colMouth, clamp01((z - 80) / 360));
      };

      for (let t = 0; t < tris.length; t++) {
        const i0 = tris[t][0];
        let i1 = tris[t][1];
        let i2 = tris[t][2];
        const p0 = OZAMA_CHANNEL_POLYGON[i0];
        const p1 = OZAMA_CHANNEL_POLYGON[i1];
        const p2 = OZAMA_CHANNEL_POLYGON[i2];
        const crossY = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
        if (crossY < 0) {
          const tmp = i1;
          i1 = i2;
          i2 = tmp;
        }
        const verts = [OZAMA_CHANNEL_POLYGON[i0], OZAMA_CHANNEL_POLYGON[i1], OZAMA_CHANNEL_POLYGON[i2]];
        for (let k = 0; k < 3; k++) {
          const [vx, vz] = verts[k];
          rPos.push(vx, 0, vz);
          getRiverColor(vz, tmpCol);
          rCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
          rUv.push(vx * uvScale, vz * uvScale);
          rShore.push(vz > 120 ? 0.28 : 0.14);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(rCol, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(rUv, 2));
      geo.setAttribute("aShoreMask", new THREE.Float32BufferAttribute(rShore, 1));
      geo.computeVertexNormals();
      return geo;
    }
  }

  if (Array.isArray(RIO_OZAMA_POINTS) && RIO_OZAMA_POINTS.length >= 2) {
    const rPos: number[] = [];
    const rCol: number[] = [];
    const rUv: number[] = [];
    const rShore: number[] = [];
    const riverCol = new THREE.Color(0x165e73);
    for (let i = 0; i < RIO_OZAMA_POINTS.length - 1; i++) {
      const a = RIO_OZAMA_POINTS[i];
      const b = RIO_OZAMA_POINTS[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const hwA = (a.width || 160) * 0.36;
      const hwB = (b.width || 160) * 0.36;
      const aLx = a.x + nx * hwA, aLz = a.z + nz * hwA;
      const aRx = a.x - nx * hwA, aRz = a.z - nz * hwA;
      const bLx = b.x + nx * hwB, bLz = b.z + nz * hwB;
      const bRx = b.x - nx * hwB, bRz = b.z - nz * hwB;
      rPos.push(aLx, 0, aLz, bLx, 0, bLz, bRx, 0, bRz);
      rPos.push(aLx, 0, aLz, bRx, 0, bRz, aRx, 0, aRz);
      for (let v = 0; v < 6; v++) {
        rCol.push(riverCol.r, riverCol.g, riverCol.b);
        rShore.push(0.12);
      }
      rUv.push(
        aLx * uvScale, aLz * uvScale, bLx * uvScale, bLz * uvScale, bRx * uvScale, bRz * uvScale,
        aLx * uvScale, aLz * uvScale, bRx * uvScale, bRz * uvScale, aRx * uvScale, aRz * uvScale
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(rCol, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(rUv, 2));
    geo.setAttribute("aShoreMask", new THREE.Float32BufferAttribute(rShore, 1));
    geo.computeVertexNormals();
    return geo;
  }
  return null;
}
