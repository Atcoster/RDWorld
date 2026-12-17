import * as THREE from "three";
import { getSurfaceY, getVehicleGroundPose } from "../terrain/index.ts";
import type { DrivenVehicleRig, VehicleSpec, VehicleType } from "../traffic/index.ts";
import type { ActiveVehicleState, PlayerLike } from "./types.ts";
import { stepRapierSuspension } from "./rapierSuspension.ts";

export function createHeadlightPoolTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 112, 8, 64, 64, 62);
  g.addColorStop(0, "rgba(255, 248, 220, 0.85)");
  g.addColorStop(0.45, "rgba(255, 240, 195, 0.32)");
  g.addColorStop(1, "rgba(255, 232, 170, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface VehicleLightingRig {
  spotLight: THREE.SpotLight;
  spotTarget: THREE.Object3D;
  beamPoolMat: THREE.MeshBasicMaterial;
  beamPool: THREE.Mesh;
}

export function createVehicleLightingRig(): VehicleLightingRig {
  const spotLight = new THREE.SpotLight(0xfff1cc, 0, 52, Math.PI * 0.28, 0.55, 1.35);
  spotLight.castShadow = false;
  const spotTarget = new THREE.Object3D();
  spotLight.target = spotTarget;

  const poolGeo = new THREE.PlaneGeometry(5.6, 15.0);
  poolGeo.rotateX(-Math.PI / 2);
  poolGeo.translate(0, 0.08, 8.8);
  const beamPoolMat = new THREE.MeshBasicMaterial({
    map: createHeadlightPoolTexture(),
    color: 0xfff2cc,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamPool = new THREE.Mesh(poolGeo, beamPoolMat);
  beamPool.visible = false;

  return { spotLight, spotTarget, beamPoolMat, beamPool };
}

export function attachLightingToRig(
  lighting: VehicleLightingRig,
  rig: DrivenVehicleRig,
  spec: VehicleSpec,
  type: VehicleType
): void {
  lighting.spotLight.position.set(0, Math.min(1.05, spec.height * 0.55), spec.length * 0.45);
  lighting.spotTarget.position.set(0, 0.1, spec.length * 0.5 + 22);
  rig.root.add(lighting.spotLight);
  rig.root.add(lighting.spotTarget);
  lighting.beamPool.scale.set(type === "motoconcho" ? 0.6 : 1.0, 1, 1);
  rig.root.add(lighting.beamPool);
}

export function detachLightingFromRig(lighting: VehicleLightingRig, rig: DrivenVehicleRig): void {
  rig.root.remove(lighting.spotLight);
  rig.root.remove(lighting.spotTarget);
  rig.root.remove(lighting.beamPool);
}

export function applyLightingVisuals(
  lighting: VehicleLightingRig,
  active: ActiveVehicleState | null,
  braking: boolean
): void {
  if (!active) return;
  const hlOn = active.headlightsOn;
  lighting.spotLight.intensity = hlOn ? 4.2 : 0;
  lighting.beamPool.visible = hlOn;

  for (const mat of active.rig.headlightMats) {
    const m = mat as THREE.MeshStandardMaterial;
    if (m.emissive) {
      m.emissive.setHex(hlOn ? 0xfff4cc : 0x000000);
      m.emissiveIntensity = hlOn ? 2.2 : 0.0;
    } else if (m.color) {
      m.color.setHex(hlOn ? 0xfffce0 : 0x8a8778);
    }
  }
  for (const mat of active.rig.taillightMats) {
    const m = mat as THREE.MeshStandardMaterial;
    if (m.emissive) {
      m.emissive.setHex(braking ? 0xff2218 : (hlOn ? 0xaa1410 : 0x000000));
      m.emissiveIntensity = braking ? 2.6 : (hlOn ? 0.9 : 0.0);
    } else if (m.color) {
      if (braking) m.color.setHex(0xff2218);
      else if (hlOn) m.color.setHex(0xc41a14);
      else m.color.setHex(0x5c1111);
    }
  }
}

export function applyVehicleSuspensionAndWheels(
  a: ActiveVehicleState,
  prevVFwd: number,
  absFwd: number,
  safeDt: number
): void {
  const spec = a.spec;
  const longAccel = (a.vForward - prevVFwd) / safeDt;
  const latForce = a.steerAngle * Math.min(18, absFwd) * Math.sign(a.vForward || 1);

  const pose = getVehicleGroundPose(
    a.x,
    a.z,
    a.yaw,
    Math.max(1.6, spec.length * 0.64),
    Math.max(0.7, (spec.halfWidth || 0.9) * 1.75),
    Number.isFinite(a.y) ? a.y : undefined
  );
  const susp = stepRapierSuspension(a, pose, longAccel, latForce, safeDt);
  a.y = pose.y + susp.yOffset;
  a.rig.root.rotation.order = "YXZ";
  a.rig.root.position.set(a.x, a.y + 0.092, a.z);
  a.rig.root.rotation.set(pose.pitch, a.yaw, pose.roll);
  a.rig.chassisPivot.rotation.order = "YXZ";
  a.rig.chassisPivot.rotation.set(susp.pitch, 0, susp.roll);

  a.wheelSpin += (a.vForward * safeDt) / Math.max(0.2, spec.wheelRadius);
  for (let i = 0; i < a.rig.frontWheelPivots.length; i++) {
    a.rig.frontWheelPivots[i].rotation.y = a.steerAngle;
  }
  for (let i = 0; i < a.rig.wheelSpinMeshes.length; i++) {
    a.rig.wheelSpinMeshes[i].rotation.x = a.wheelSpin;
  }
}

export function animateCarjackPlayerPose(
  player: PlayerLike,
  phase: "approach" | "pull_driver" | "board",
  elapsed: number,
  safeDt: number,
  hintY?: number
): void {
  const cjY = getSurfaceY(player.pos.x, player.pos.z, hintY);
  player.pos.y = cjY;
  if (player.mesh) {
    player.mesh.position.set(player.pos.x, cjY, player.pos.z);
    player.mesh.rotation.y = player.meshYaw;
  }
  if (player.blob) player.blob.position.set(player.pos.x, cjY + 0.025, player.pos.z);
  if (player.mixer) {
    if (typeof player._setAnim === "function") {
      player._setAnim(phase === "approach" ? "walk" : "idle");
    }
    player.mixer.update(safeDt);
  } else if (player._procRig) {
    const r = player._procRig;
    if (phase === "approach") {
      const s = Math.sin(elapsed * 14);
      r.legL.rotation.x = s * 0.55;
      r.legR.rotation.x = -s * 0.55;
      r.armL.rotation.x = -s * 0.45;
      r.armR.rotation.x = s * 0.45;
    } else if (phase === "pull_driver") {
      r.armL.rotation.x = -1.15;
      r.armR.rotation.x = -0.85;
      r.torso.rotation.x = 0.16;
    }
  }
}
