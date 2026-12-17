import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import { getPropGeo } from "./propFallbackGeo.ts";
import { finalizeInstancedMesh } from "./propInstancing.ts";
import type { StreetSignItem } from "./worldTypes.ts";

export function makeStreetSignAtlasTexture(
  signs: StreetSignItem[],
  cols: number,
  rows: number
): THREE.CanvasTexture {
  const cellW = 256;
  const cellH = 64;
  const c = document.createElement("canvas");
  c.width = cols * cellW;
  c.height = rows * cellH;
  const ctx = c.getContext("2d")!;

  for (let i = 0; i < signs.length; i++) {
    const s = signs[i];
    const ox = (i % cols) * cellW;
    const oy = Math.floor(i / cols) * cellH;

    ctx.fillStyle = s.isAvenue ? "#125c39" : "#154682";
    ctx.fillRect(ox, oy, cellW, cellH);
    ctx.strokeStyle = "#f2efe6";
    ctx.lineWidth = 4;
    ctx.strokeRect(ox + 5, oy + 5, cellW - 10, cellH - 10);

    const label = s.name.toUpperCase().slice(0, 28);
    const fontSize = label.length > 20 ? 15 : label.length > 14 ? 18 : 21;
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, ox + cellW * 0.5, oy + 33, cellW - 24);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export function buildStreetSigns(signs: StreetSignItem[]): THREE.Group {
  const grp = new THREE.Group();
  if (!signs.length || typeof document === "undefined") return grp;

  const G = getPropGeo();
  const pbr = getPBRMaterials();

  const poles = new THREE.InstancedMesh(G.signPole, pbr.pole, signs.length);
  poles.castShadow = false;
  const dummy = new THREE.Object3D();

  const cols = 2;
  const rows = Math.max(1, Math.ceil(signs.length / cols));
  const tex = makeStreetSignAtlasTexture(signs, cols, rows);
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.36,
    metalness: 0.18,
  });

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const hw = 0.42;
  const hh = 0.11;
  const hd = 0.015;

  for (let i = 0; i < signs.length; i++) {
    const s = signs[i];
    const sY = s.y || 0;
    dummy.position.set(s.x, sY, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    const col = i % cols;
    const row = Math.floor(i / cols);
    const u0 = col / cols + 0.004;
    const u1 = (col + 1) / cols - 0.004;
    const v1 = 1 - row / rows - 0.006;
    const v0 = 1 - (row + 1) / rows + 0.006;

    const cy = Math.cos(s.yaw);
    const sy = Math.sin(s.yaw);
    const rx = cy, rz = -sy;
    const fx = sy, fz = cy;
    const py = sY + 2.92;

    const pushFace = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy2: number, cz: number,
      dx: number, dy: number, dz: number,
      nx: number, ny: number, nz: number
    ) => {
      pos.push(
        ax, ay, az, bx, by, bz, cx, cy2, cz,
        ax, ay, az, cx, cy2, cz, dx, dy, dz
      );
      for (let k = 0; k < 6; k++) norm.push(nx, ny, nz);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    };

    pushFace(
      s.x - rx * hw + fx * hd, py - hh, s.z - rz * hw + fz * hd,
      s.x + rx * hw + fx * hd, py - hh, s.z + rz * hw + fz * hd,
      s.x + rx * hw + fx * hd, py + hh, s.z + rz * hw + fz * hd,
      s.x - rx * hw + fx * hd, py + hh, s.z - rz * hw + fz * hd,
      fx, 0, fz
    );
    pushFace(
      s.x + rx * hw - fx * hd, py - hh, s.z + rz * hw - fz * hd,
      s.x - rx * hw - fx * hd, py - hh, s.z - rz * hw - fz * hd,
      s.x - rx * hw - fx * hd, py + hh, s.z - rz * hw - fz * hd,
      s.x + rx * hw - fx * hd, py + hh, s.z + rz * hw - fz * hd,
      -fx, 0, -fz
    );
  }

  const plaqueGeo = new THREE.BufferGeometry();
  plaqueGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  plaqueGeo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  plaqueGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaqueMesh.castShadow = false;

  finalizeInstancedMesh(poles);
  grp.add(poles, plaqueMesh);
  grp.userData = { poleMesh: poles, plaqueMesh };
  return grp;
}
