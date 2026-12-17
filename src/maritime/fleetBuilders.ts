import * as THREE from "three";
import { buildInstancedFromTemplate } from "./dockBuilders.ts";
import { buildProceduralFallback } from "./meshUtils.ts";
import type {
  BuoyEntry,
  MaritimeBuildContext,
  MooredVesselEntry,
  MovingVesselEntry,
  VesselInstance,
  VesselType,
} from "./types.ts";
import { VESSEL_SPECS } from "./vesselCatalog.ts";

const _dummy = new THREE.Object3D();

export function createVesselInstance(
  ctx: MaritimeBuildContext,
  type: VesselType,
  x: number,
  z: number,
  yaw: number,
  withWake = false
): VesselInstance {
  const tpl = ctx.templates.get(type) || buildProceduralFallback(type);
  const spec = VESSEL_SPECS[type] || VESSEL_SPECS.fishing_boat;
  const root = new THREE.Group();
  root.position.set(x, spec.draftY, z);
  root.rotation.y = yaw;

  const hull = new THREE.Group();
  if (tpl.matte) {
    const m = new THREE.Mesh(tpl.matte, ctx.matteMat);
    m.castShadow = true;
    m.receiveShadow = true;
    hull.add(m);
  }
  if (tpl.gloss) {
    const g = new THREE.Mesh(tpl.gloss, ctx.glossMat);
    g.castShadow = false;
    g.receiveShadow = true;
    hull.add(g);
  }
  root.add(hull);

  let wakeMesh: THREE.Mesh | null = null;
  if (withWake) {
    const wakeLen = Math.max(12, spec.length * 0.92);
    const wakeWid = Math.max(4.5, spec.beam * 1.45);
    const wGeo = new THREE.PlaneGeometry(wakeWid, wakeLen);
    wGeo.rotateX(-Math.PI / 2);
    ctx.geometries.push(wGeo);
    wakeMesh = new THREE.Mesh(wGeo, ctx.wakeMat);
    wakeMesh.position.set(0, -spec.draftY + 0.02, -(spec.length * 0.45 + wakeLen * 0.45));
    root.add(wakeMesh);
  }

  ctx.group.add(root);
  return { root, hull, wakeMesh, spec };
}

export function buildChannelBuoys(
  ctx: MaritimeBuildContext
): { buoys: BuoyEntry[]; buoyInstanced: THREE.InstancedMesh[] } {
  const source = ctx.gw.CHANNEL_BUOYS || [];
  const matrices: THREE.Matrix4[] = [];
  const buoys: BuoyEntry[] = [];
  for (let i = 0; i < source.length; i++) {
    const b = source[i];
    if (!ctx.gw.isPointInNavigableWater(b.x, b.z, 2.5)) continue;
    _dummy.position.set(b.x, VESSEL_SPECS.buoy.draftY, b.z);
    _dummy.rotation.set(0, (i * 0.9) % (Math.PI * 2), 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    matrices.push(_dummy.matrix.clone());
    buoys.push({
      ...b,
      instanceIndex: matrices.length - 1,
      phase: i * 1.17,
    });
  }
  const buoyInstanced = buildInstancedFromTemplate(ctx, "buoy", matrices, "ChannelBuoys");
  return { buoys, buoyInstanced };
}

export function buildMooredVessels(ctx: MaritimeBuildContext): MooredVesselEntry[] {
  const list = ctx.gw.MOORED_VESSELS || [];
  const moored: MooredVesselEntry[] = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!ctx.gw.isPointInNavigableWater(m.x, m.z, m.halfBeam)) continue;
    const inst = createVesselInstance(ctx, m.type, m.x, m.z, m.yaw, false);
    moored.push({
      id: m.id,
      type: m.type,
      x: m.x,
      z: m.z,
      yaw: m.yaw,
      halfBeam: m.halfBeam,
      phase: i * 1.37,
      ...inst,
    });
  }
  return moored;
}

export function buildMovingVessels(ctx: MaritimeBuildContext): MovingVesselEntry[] {
  const routes = ctx.gw.MARITIME_ROUTES || [];
  const moving: MovingVesselEntry[] = [];
  for (let rIdx = 0; rIdx < routes.length; rIdx++) {
    const r = routes[rIdx];
    const wps = r.waypoints;
    if (!wps || wps.length < 2) continue;

    const segLens: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < wps.length; i++) {
      const a = wps[i];
      const b = wps[(i + 1) % wps.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segLens.push(len);
      totalLen += len;
    }

    let startDist = ((rIdx * 0.31 + 0.15) % 1) * totalLen;
    let segIdx = 0;
    while (segIdx < segLens.length - 1 && startDist > segLens[segIdx]) {
      startDist -= segLens[segIdx];
      segIdx++;
    }
    const pA = wps[segIdx];
    const pB = wps[(segIdx + 1) % wps.length];
    const segT = segLens[segIdx] > 0 ? startDist / segLens[segIdx] : 0;
    let sx = pA[0] + (pB[0] - pA[0]) * segT;
    let sz = pA[1] + (pB[1] - pA[1]) * segT;
    if (!ctx.gw.isPointInNavigableWater(sx, sz, r.halfBeam)) {
      sx = pA[0];
      sz = pA[1];
      segIdx = 0;
    }
    const syaw = Math.atan2(pB[0] - pA[0], pB[1] - pA[1]);

    const inst = createVesselInstance(ctx, r.vesselType, sx, sz, syaw, true);
    moving.push({
      id: r.id,
      type: r.vesselType,
      speed: r.speed,
      halfBeam: r.halfBeam,
      waypoints: wps,
      wpIndex: (segIdx + 1) % wps.length,
      x: sx,
      z: sz,
      yaw: syaw,
      phase: rIdx * 1.91,
      ...inst,
    });
  }
  return moving;
}
