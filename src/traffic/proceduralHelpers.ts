import * as THREE from "three";
import { mergeGeometries } from "../../utils/BufferGeometryUtils.js";

export interface PartWriters {
  addBody: (w: number, h: number, d: number, x: number, y: number, z: number, rx?: number) => void;
  addTrim: (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, rx?: number) => void;
  addWheel: (x: number, y: number, z: number, r: number, w: number) => void;
}

export function paintGeometry(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function makeBox(
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export function makeWheelParts(
  x: number, y: number, z: number, r: number, w: number, trimParts: THREE.BufferGeometry[]
): void {
  const tire = new THREE.CylinderGeometry(r, r, w, 12);
  tire.rotateZ(Math.PI / 2);
  tire.translate(x, y, z);
  trimParts.push(paintGeometry(tire, 0x16181c));

  const rim = new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 10);
  rim.rotateZ(Math.PI / 2);
  rim.translate(x, y, z);
  trimParts.push(paintGeometry(rim, 0xc2c8cf));
}

export function finalizeMerged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!parts.length) return null;
  const nonIndexed = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.attributes.normal) g.computeVertexNormals();
    const clean = new THREE.BufferGeometry();
    clean.setAttribute("position", g.attributes.position);
    clean.setAttribute("normal", g.attributes.normal);
    if (g.attributes.color) clean.setAttribute("color", g.attributes.color);
    if (p !== g) g.dispose();
    p.dispose();
    return clean;
  });
  const merged = mergeGeometries(nonIndexed, false);
  for (const g of nonIndexed) g.dispose();
  return merged;
}

export function createPartWriters(
  bodyParts: THREE.BufferGeometry[],
  trimParts: THREE.BufferGeometry[]
): PartWriters {
  return {
    addBody: (w, h, d, x, y, z, rx = 0) => {
      bodyParts.push(paintGeometry(makeBox(w, h, d, x, y, z, rx), 0xffffff));
    },
    addTrim: (w, h, d, x, y, z, hex, rx = 0) => {
      trimParts.push(paintGeometry(makeBox(w, h, d, x, y, z, rx), hex));
    },
    addWheel: (x, y, z, r, w) => {
      makeWheelParts(x, y, z, r, w, trimParts);
    },
  };
}
