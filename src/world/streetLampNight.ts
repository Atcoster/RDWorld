import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import type { PropItem } from "./worldTypes.ts";

let sharedPoolMat: THREE.MeshBasicMaterial | null = null;
let sharedHaloMat: THREE.MeshBasicMaterial | null = null;
let sharedPoolGeo: THREE.PlaneGeometry | null = null;
let sharedHaloGeo: THREE.BufferGeometry | null = null;
let currentNightFactor = 0;

function makeRadialGlowTex(innerA: number, midA: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, `rgba(255, 224, 155, ${innerA})`);
  g.addColorStop(0.32, `rgba(255, 192, 108, ${midA})`);
  g.addColorStop(0.70, `rgba(255, 165, 72, ${midA * 0.28})`);
  g.addColorStop(1.0, "rgba(255, 150, 60, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { keep: true };
  return tex;
}

function getPoolAssets(): { poolGeo: THREE.PlaneGeometry; poolMat: THREE.MeshBasicMaterial; haloGeo: THREE.BufferGeometry; haloMat: THREE.MeshBasicMaterial } {
  if (!sharedPoolMat) {
    sharedPoolMat = new THREE.MeshBasicMaterial({
      map: makeRadialGlowTex(0.75, 0.34),
      color: 0xffd28e,
      transparent: true,
      opacity: currentNightFactor * 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    sharedPoolMat.visible = currentNightFactor > 0.02;
    sharedPoolMat.userData = { keep: true };
  }
  if (!sharedHaloMat) {
    sharedHaloMat = new THREE.MeshBasicMaterial({
      map: makeRadialGlowTex(0.95, 0.42),
      color: 0xffe4ad,
      transparent: true,
      opacity: currentNightFactor * 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    sharedHaloMat.visible = currentNightFactor > 0.02;
    sharedHaloMat.userData = { keep: true };
  }
  if (!sharedPoolGeo) {
    sharedPoolGeo = new THREE.PlaneGeometry(1, 1);
    sharedPoolGeo.rotateX(-Math.PI / 2);
    sharedPoolGeo.userData = { keep: true };
  }
  if (!sharedHaloGeo) {
    const a = new THREE.PlaneGeometry(1.75, 1.75);
    const b = new THREE.PlaneGeometry(1.75, 1.75);
    b.rotateY(Math.PI * 0.5);
    const posA = a.attributes.position.array as Float32Array;
    const posB = b.attributes.position.array as Float32Array;
    const uvA = a.attributes.uv.array as Float32Array;
    const uvB = b.attributes.uv.array as Float32Array;
    const idxA = a.index!.array;
    const idxB = b.index!.array;
    const pos = new Float32Array(posA.length + posB.length);
    pos.set(posA, 0); pos.set(posB, posA.length);
    const uv = new Float32Array(uvA.length + uvB.length);
    uv.set(uvA, 0); uv.set(uvB, uvA.length);
    const idx = new Uint16Array(idxA.length + idxB.length);
    idx.set(idxA, 0);
    const off = posA.length / 3;
    for (let i = 0; i < idxB.length; i++) idx[idxA.length + i] = idxB[i] + off;
    a.dispose(); b.dispose();
    sharedHaloGeo = new THREE.BufferGeometry();
    sharedHaloGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sharedHaloGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    sharedHaloGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    sharedHaloGeo.userData = { keep: true };
  }
  return { poolGeo: sharedPoolGeo, poolMat: sharedPoolMat, haloGeo: sharedHaloGeo, haloMat: sharedHaloMat };
}

export function setStreetLightNightFactor(factor01: number): void {
  const f = Math.max(0, Math.min(1, Number(factor01) || 0));
  currentNightFactor = f;
  if (sharedPoolMat) {
    sharedPoolMat.opacity = f * 0.58;
    sharedPoolMat.visible = f > 0.02;
  }
  if (sharedHaloMat) {
    sharedHaloMat.opacity = f * 0.85;
    sharedHaloMat.visible = f > 0.02;
  }
}

export function buildNightLightPoolsMesh(
  poles: readonly PropItem[],
  colonialLamps: readonly PropItem[],
  dummy: THREE.Object3D
): THREE.Group | null {
  const total = poles.length + colonialLamps.length;
  if (!total) return null;
  const { poolGeo, poolMat, haloGeo, haloMat } = getPoolAssets();
  const group = new THREE.Group();
  group.name = "night_street_light_pools";

  const pools = new THREE.InstancedMesh(poolGeo, poolMat, total);
  const halos = new THREE.InstancedMesh(haloGeo, haloMat, total);
  pools.frustumCulled = false;
  halos.frustumCulled = false;

  let idx = 0;
  for (let i = 0; i < poles.length; i++, idx++) {
    const p = poles[i];
    const yaw = p.yaw || 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const px = p.x + fx * 1.4, pz = p.z + fz * 1.4;
    const groundY = Math.max(p.y || 0, getLandSurfaceY(px, pz));
    dummy.position.set(px, groundY + 0.25, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(12.5, 1, 12.5);
    dummy.updateMatrix();
    pools.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x + fx * 0.65, (p.y || 0) + 6.95, p.z + fz * 0.65);
    dummy.scale.setScalar(1.0);
    dummy.updateMatrix();
    halos.setMatrixAt(idx, dummy.matrix);
  }
  for (let i = 0; i < colonialLamps.length; i++, idx++) {
    const c = colonialLamps[i];
    const groundY = Math.max(c.y || 0, getLandSurfaceY(c.x, c.z));
    dummy.position.set(c.x, groundY + 0.25, c.z);
    dummy.rotation.set(0, c.yaw || 0, 0);
    dummy.scale.set(9.5, 1, 9.5);
    dummy.updateMatrix();
    pools.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(c.x, (c.y || 0) + 3.65, c.z);
    dummy.scale.setScalar(0.8);
    dummy.updateMatrix();
    halos.setMatrixAt(idx, dummy.matrix);
  }
  pools.instanceMatrix.needsUpdate = true;
  halos.instanceMatrix.needsUpdate = true;
  group.add(pools, halos);
  return group;
}
