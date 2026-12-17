import * as THREE from "three";
import type {
  BuoyEntry,
  GeoWaterfrontLike,
  MaritimeEnvState,
  MooredVesselEntry,
  MovingVesselEntry,
} from "./types.ts";
import { VESSEL_SPECS, clamp, normalizeAngle } from "./vesselCatalog.ts";

const _dummy = new THREE.Object3D();

export function computeChopFactor(envState: MaritimeEnvState | null): number {
  const weather = (envState && envState.weather) || "clear";
  if (weather === "storm") return 1.95;
  if (weather === "rain") return 1.45;
  if (weather === "partly_cloudy") return 1.15;
  return 1.0;
}

export function computeNavAlpha(envState: MaritimeEnvState | null): number {
  if (!envState) return 0;
  if (envState.isNight) return 0.92;
  if (typeof envState.timeHours === "number") {
    const h = envState.timeHours;
    if (h >= 17.6 && h < 19.2) return ((h - 17.6) / 1.6) * 0.92;
    if (h >= 5.2 && h < 6.5) return (1 - (h - 5.2) / 1.3) * 0.92;
  }
  return 0;
}

export function stepMooredVessels(
  moored: MooredVesselEntry[],
  elapsed: number,
  px: number,
  pz: number,
  chop: number
): void {
  for (let i = 0; i < moored.length; i++) {
    const v = moored[i];
    const dx = v.x - px;
    const dz = v.z - pz;
    const distSq = dx * dx + dz * dz;
    const maxD = v.spec.cullDist;
    const vis = distSq <= maxD * maxD;
    v.root.visible = vis;
    if (!vis) continue;

    const t = elapsed * 1.25 + v.phase;
    v.hull.position.y = Math.sin(t) * v.spec.heaveAmp * chop;
    v.hull.rotation.z = Math.sin(t * 0.85) * v.spec.rollAmp * chop;
    v.hull.rotation.x = Math.cos(t * 0.68) * v.spec.pitchAmp * chop;
  }
}

export function stepMovingVessels(
  moving: MovingVesselEntry[],
  gw: GeoWaterfrontLike,
  safeDt: number,
  elapsed: number,
  px: number,
  pz: number,
  chop: number
): boolean {
  let allOk = true;
  for (let i = 0; i < moving.length; i++) {
    const v = moving[i];
    if (safeDt > 0) {
      const wps = v.waypoints;
      let target = wps[v.wpIndex];
      let toX = target[0] - v.x;
      let toZ = target[1] - v.z;
      let dist = Math.hypot(toX, toZ);
      if (dist < Math.max(8.0, v.speed * 1.6)) {
        v.wpIndex = (v.wpIndex + 1) % wps.length;
        target = wps[v.wpIndex];
        toX = target[0] - v.x;
        toZ = target[1] - v.z;
        dist = Math.hypot(toX, toZ);
      }

      const desiredYaw = Math.atan2(toX, toZ);
      const diff = normalizeAngle(desiredYaw - v.yaw);
      const turnRate =
        v.type === "speedboat"
          ? 1.85
          : v.type === "cargo_ship" || v.type === "ferry_don_diego"
            ? 0.55
            : 0.95;
      v.yaw = normalizeAngle(v.yaw + clamp(diff, -turnRate * safeDt, turnRate * safeDt));

      const step = v.speed * safeDt;
      let nx = v.x + Math.sin(v.yaw) * step;
      let nz = v.z + Math.cos(v.yaw) * step;

      if (!gw.isPointInNavigableWater(nx, nz, v.halfBeam)) {
        const ux = dist > 0.01 ? toX / dist : 0;
        const uz = dist > 0.01 ? toZ / dist : 0;
        const cx = v.x + ux * step;
        const cz = v.z + uz * step;
        if (gw.isPointInNavigableWater(cx, cz, v.halfBeam)) {
          nx = cx;
          nz = cz;
          v.yaw = desiredYaw;
        } else {
          nx = v.x;
          nz = v.z;
          v.yaw = desiredYaw;
        }
      }
      v.x = nx;
      v.z = nz;
    }

    if (!gw.isPointInNavigableWater(v.x, v.z, v.halfBeam)) {
      allOk = false;
    }

    const dx = v.x - px;
    const dz = v.z - pz;
    const distSq = dx * dx + dz * dz;
    const maxD = v.spec.cullDist;
    const vis = distSq <= maxD * maxD;
    v.root.visible = vis;
    if (!vis) continue;

    v.root.position.x = v.x;
    v.root.position.z = v.z;
    v.root.rotation.y = v.yaw;

    const t = elapsed * 1.45 + v.phase;
    v.hull.position.y = Math.sin(t) * v.spec.heaveAmp * chop;
    v.hull.rotation.z = Math.sin(t * 0.9) * v.spec.rollAmp * chop;
    v.hull.rotation.x =
      Math.cos(t * 0.72) * v.spec.pitchAmp * chop - (v.type === "speedboat" ? 0.03 : 0);
    if (v.wakeMesh) {
      v.wakeMesh.visible = distSq <= 1450 * 1450;
    }
  }
  return allOk;
}

export function stepChannelBuoys(
  buoys: BuoyEntry[],
  buoyInstanced: THREE.InstancedMesh[],
  elapsed: number,
  chop: number
): void {
  if (buoyInstanced.length === 0 || buoys.length === 0) return;
  for (let i = 0; i < buoys.length; i++) {
    const b = buoys[i];
    const t = elapsed * 1.65 + b.phase;
    _dummy.position.set(b.x, VESSEL_SPECS.buoy.draftY + Math.sin(t) * 0.14 * chop, b.z);
    _dummy.rotation.set(
      Math.cos(t * 0.8) * 0.055 * chop,
      (i * 0.9) % (Math.PI * 2),
      Math.sin(t * 0.9) * 0.065 * chop
    );
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    for (const im of buoyInstanced) {
      im.setMatrixAt(b.instanceIndex, _dummy.matrix);
    }
  }
  for (const im of buoyInstanced) {
    im.instanceMatrix.needsUpdate = true;
  }
}

export function checkAllInWater(
  gw: GeoWaterfrontLike,
  moored: MooredVesselEntry[],
  moving: MovingVesselEntry[],
  buoys: BuoyEntry[]
): boolean {
  for (const v of moored) {
    if (!gw.isPointInNavigableWater(v.x, v.z, v.halfBeam)) return false;
  }
  for (const v of moving) {
    if (!gw.isPointInNavigableWater(v.x, v.z, v.halfBeam)) return false;
  }
  for (const b of buoys) {
    if (!gw.isPointInNavigableWater(b.x, b.z, 2.5)) return false;
  }
  return true;
}
