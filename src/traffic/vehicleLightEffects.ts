import * as THREE from "three";
import { pushPoliceLightbarForCar } from "./policeAndAmet.ts";
import type { TrafficCar } from "./types.ts";

export interface LightCounts {
  head: number;
  tail: number;
  beam: number;
  blinker: number;
  lightbar: number;
}

export function createTrafficHeadlightPoolTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 54, 4, 32, 32, 32);
  g.addColorStop(0, "rgba(255, 246, 210, 0.72)");
  g.addColorStop(0.45, "rgba(255, 238, 185, 0.26)");
  g.addColorStop(1, "rgba(255, 232, 165, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function pushCarLightEffects(
  c: TrafficCar,
  distSq: number,
  isNight: boolean,
  lightsOn: boolean,
  simTime: number,
  maxGlows: number,
  carMat: THREE.Matrix4,
  localObj: THREE.Object3D,
  tmpMat: THREE.Matrix4,
  col: THREE.Color,
  headGlowMesh: THREE.InstancedMesh,
  tailGlowMesh: THREE.InstancedMesh,
  beamMesh: THREE.InstancedMesh,
  blinkerMesh: THREE.InstancedMesh,
  policeLightbarMesh: THREE.InstancedMesh,
  counts: LightCounts
): void {
  if (distSq >= 180 * 180) return;
  const spec = c.spec;

  if (lightsOn) {
    for (let h = 0; h < spec.headlightPos.length && counts.head < maxGlows; h++) {
      const [lx, ly, lz] = spec.headlightPos[h];
      localObj.position.set(lx, ly - 0.045, lz);
      localObj.rotation.set(0, 0, 0);
      localObj.scale.setScalar(isNight ? 1.15 : 0.85);
      localObj.updateMatrix();
      tmpMat.multiplyMatrices(carMat, localObj.matrix);
      headGlowMesh.setMatrixAt(counts.head++, tmpMat);
    }
    if (isNight && distSq < 110 * 110 && counts.beam < 48) {
      localObj.position.set(0, -0.035, 0);
      localObj.rotation.set(0, 0, 0);
      localObj.scale.set(c.type === "motoconcho" ? 0.55 : 1.0, 1, 1);
      localObj.updateMatrix();
      tmpMat.multiplyMatrices(carMat, localObj.matrix);
      beamMesh.setMatrixAt(counts.beam++, tmpMat);
    }
  }

  if (lightsOn || c.braking) {
    for (let t = 0; t < spec.taillightPos.length && counts.tail < maxGlows; t++) {
      const [lx, ly, lz] = spec.taillightPos[t];
      localObj.position.set(lx, ly - 0.045, lz);
      localObj.rotation.set(0, 0, 0);
      localObj.scale.setScalar(c.braking ? 1.25 : 0.78);
      localObj.updateMatrix();
      tmpMat.multiplyMatrices(carMat, localObj.matrix);
      tailGlowMesh.setMatrixAt(counts.tail++, tmpMat);
    }
  }

  if (distSq < 140 * 140 && counts.blinker + 2 <= 200) {
    let blinkDir = 0;
    if (c.transition && c.transition.turnDir) blinkDir = c.transition.turnDir;
    else if (Math.abs(c.targetAvoid - c.avoidOffset) > 0.12 || Math.abs(c.avoidOffset) > 0.25) {
      blinkDir = c.targetAvoid < c.avoidOffset - 0.05 || c.avoidOffset < -0.25 ? 1 : -1;
    }
    if (blinkDir !== 0 && ((simTime * 2.6 + c.id * 0.17) % 1.0) < 0.55) {
      const bx = blinkDir * Math.max(0.28, spec.halfWidth - 0.10);
      const fPos = spec.headlightPos[0];
      const rPos = spec.taillightPos[0];
      localObj.position.set(bx, fPos[1] - 0.045, fPos[2]);
      localObj.rotation.set(0, 0, 0);
      localObj.scale.setScalar(1);
      localObj.updateMatrix();
      tmpMat.multiplyMatrices(carMat, localObj.matrix);
      blinkerMesh.setMatrixAt(counts.blinker++, tmpMat);
      localObj.position.set(bx, rPos[1] - 0.045, rPos[2]);
      localObj.updateMatrix();
      tmpMat.multiplyMatrices(carMat, localObj.matrix);
      blinkerMesh.setMatrixAt(counts.blinker++, tmpMat);
    }
  }

  counts.lightbar = pushPoliceLightbarForCar(
    c, simTime, policeLightbarMesh, carMat, localObj, tmpMat, col, counts.lightbar
  );
}
