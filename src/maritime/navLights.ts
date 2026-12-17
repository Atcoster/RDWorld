import * as THREE from "three";
import type {
  BuoyEntry,
  MaritimeBuildContext,
  MooredVesselEntry,
  MovingVesselEntry,
  NavLightEntry,
} from "./types.ts";
import { VESSEL_SPECS } from "./vesselCatalog.ts";

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();

export function buildNavLights(
  ctx: MaritimeBuildContext,
  moored: MooredVesselEntry[],
  moving: MovingVesselEntry[],
  buoys: BuoyEntry[]
): {
  instanced: THREE.InstancedMesh | null;
  entries: NavLightEntry[];
  mat: THREE.MeshBasicMaterial | null;
} {
  const entries: NavLightEntry[] = [];
  const addVesselLights = (v: MooredVesselEntry | MovingVesselEntry, isMoving: boolean) => {
    const spec = v.spec;
    const hb = spec.beam * 0.44;
    const hl = spec.length * 0.25;
    const mastH = spec.length > 50 ? 15.5 : spec.length > 15 ? 6.2 : 3.2;
    entries.push({ target: v, local: [0, mastH, hl * 0.4], color: 0xfff3c4, isBuoy: false, scale: spec.length > 50 ? 1.4 : 0.9 });
    if (isMoving || spec.length > 14) {
      entries.push({ target: v, local: [-hb, 2.2, hl * 0.5], color: 0x22f06a, isBuoy: false, scale: 0.75 });
      entries.push({ target: v, local: [hb, 2.2, hl * 0.5], color: 0xff3322, isBuoy: false, scale: 0.75 });
    }
  };
  for (const v of moored) addVesselLights(v, false);
  for (const v of moving) addVesselLights(v, true);
  for (const b of buoys) {
    entries.push({
      target: b,
      local: [0, 4.15, 0],
      color: b.color === "green" ? 0x22ee66 : 0xff3322,
      isBuoy: true,
      scale: 1.05,
    });
  }

  if (!entries.length) return { instanced: null, entries: [], mat: null };
  const geo = new THREE.SphereGeometry(0.32, 6, 4);
  ctx.geometries.push(geo);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  ctx.materials.push(mat);

  const im = new THREE.InstancedMesh(geo, mat, entries.length);
  im.name = "MaritimeNavLights";
  im.frustumCulled = false;
  im.visible = false;
  for (let i = 0; i < entries.length; i++) {
    _tmpCol.setHex(entries[i].color);
    im.setColorAt(i, _tmpCol);
    _dummy.position.set(0, -100, 0);
    _dummy.scale.setScalar(entries[i].scale);
    _dummy.updateMatrix();
    im.setMatrixAt(i, _dummy.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  ctx.group.add(im);
  return { instanced: im, entries, mat };
}

export function stepNavLights(
  instanced: THREE.InstancedMesh | null,
  mat: THREE.MeshBasicMaterial | null,
  entries: NavLightEntry[],
  elapsed: number,
  navAlpha: number
): void {
  if (!instanced || !mat) return;
  const showLights = navAlpha > 0.02;
  instanced.visible = showLights;
  if (!showLights) return;

  mat.opacity = navAlpha;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    let wx: number, wy: number, wz: number;
    let sc = e.scale;
    if (e.isBuoy) {
      const tgt = e.target as BuoyEntry;
      const blink = Math.sin((elapsed / (tgt.beaconPeriod || 2.5)) * Math.PI * 2 + tgt.phase) > 0.15 ? 1 : 0;
      sc = blink ? e.scale : 0.001;
      wx = tgt.x;
      wy = VESSEL_SPECS.buoy.draftY + e.local[1];
      wz = tgt.z;
    } else {
      const tgt = e.target as MooredVesselEntry | MovingVesselEntry;
      const sy = Math.sin(tgt.yaw);
      const cy = Math.cos(tgt.yaw);
      const [lx, ly, lz] = e.local;
      wx = tgt.x + lx * cy + lz * sy;
      wy = tgt.spec.draftY + ly + (tgt.hull ? tgt.hull.position.y : 0);
      wz = tgt.z - lx * sy + lz * cy;
      if (!tgt.root.visible) sc = 0.001;
    }
    _dummy.position.set(wx, wy, wz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(sc);
    _dummy.updateMatrix();
    instanced.setMatrixAt(i, _dummy.matrix);
  }
  instanced.instanceMatrix.needsUpdate = true;
}
