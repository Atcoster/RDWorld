import * as THREE from "three";
import type { PlayerState } from "./playerConstants.ts";

type BonePoseSpec = [RegExp, number, number, number, number?];

const MOTO_BONE_POSES: readonly BonePoseSpec[] = [
  [/^hips$/i, 0.08, 0, 0, -0.84],
  [/^spine$/i, 0.14, 0, 0],
  [/^chest$/i, 0.14, 0, 0],
  [/^head$/i, -0.22, 0, 0],
  [/thigh.*l$/i, 0.92, 0, -0.24],
  [/thigh.*r$/i, 0.92, 0, 0.24],
  [/shin.*l$/i, -1.18, 0, 0],
  [/shin.*r$/i, -1.18, 0, 0],
  [/upper_?arm.*l$/i, 1.08, 0, -0.06],
  [/upper_?arm.*r$/i, 1.08, 0, 0.06],
  [/forearm.*l$/i, 0.38, 0, 0],
  [/forearm.*r$/i, 0.38, 0, 0],
];

const CAR_BONE_POSES: readonly BonePoseSpec[] = [
  [/^hips$/i, -0.02, 0, 0, -0.82],
  [/^spine$/i, -0.02, 0, 0],
  [/^chest$/i, -0.02, 0, 0],
  [/^head$/i, 0.04, 0, 0],
  [/thigh.*l$/i, 1.42, 0, -0.06],
  [/thigh.*r$/i, 1.42, 0, 0.06],
  [/shin.*l$/i, -1.36, 0, 0],
  [/shin.*r$/i, -1.36, 0, 0],
  [/foot.*l$/i, 0.14, 0, 0],
  [/foot.*r$/i, 0.14, 0, 0],
  [/upper_?arm.*l$/i, 0.96, 0, -0.12],
  [/upper_?arm.*r$/i, 0.96, 0, 0.12],
  [/forearm.*l$/i, 0.46, 0, 0],
  [/forearm.*r$/i, 0.46, 0, 0],
];

export function findBone(player: PlayerState, regex: RegExp): THREE.Bone | null {
  if (!player._bones || player._bones.size === 0) return null;
  for (const [name, bone] of player._bones) {
    if (regex.test(name)) return bone;
  }
  return null;
}

export function poseBoneDelta(
  player: PlayerState,
  regex: RegExp,
  rx: number,
  ry: number,
  rz: number,
  dyOffset = 0
): void {
  const bone = findBone(player, regex);
  if (!bone) return;
  const rest = player._boneRest.get(bone.name);
  if (!rest) return;
  if (dyOffset !== 0) {
    bone.position.set(rest.pos.x, rest.pos.y + dyOffset, rest.pos.z);
  } else {
    bone.position.copy(rest.pos);
  }
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "XYZ"));
    bone.quaternion.copy(rest.quat).multiply(q);
  } else {
    bone.quaternion.copy(rest.quat);
  }
}

export function resetBonesToRest(player: PlayerState): void {
  if (!player._bones || player._bones.size === 0) return;
  for (const [name, bone] of player._bones) {
    const rest = player._boneRest.get(name);
    if (rest) {
      bone.position.copy(rest.pos);
      bone.quaternion.copy(rest.quat);
    }
  }
}

export function resetProcRig(player: PlayerState): void {
  const r = player._procRig;
  if (!r) return;
  r.torso.position.set(0, 0.92, 0);
  r.torso.rotation.set(0, 0, 0);
  r.head.rotation.set(0, 0, 0);
  r.armL.rotation.set(0, 0, 0);
  r.armR.rotation.set(0, 0, 0);
  r.legL.position.y = 0.90;
  r.legR.position.y = 0.90;
  r.legL.rotation.set(0, 0, 0);
  r.legR.rotation.set(0, 0, 0);
}

export function applySeatedState(
  player: PlayerState,
  seated: boolean,
  rigType: string | null = "car"
): void {
  player.seated = Boolean(seated);
  player.seatedType = player.seated ? rigType || "car" : null;

  if (player.seated) {
    player.inVehicle = true;
    player._sprintToggle = false;
    player.clearMoveTarget();
    player._mouseForward = false;
    player.vel.set(0, 0, 0);
    player.vy = 0;
    player.onGround = true;
    player.moving = 0;
    player.mesh.visible = true;
    if (player.blob) player.blob.visible = false;
    player.mesh.rotation.set(0, 0, 0);

    const isMoto = player.seatedType === "moto";
    const isVan = player.seatedType === "van";
    player.mesh.scale.setScalar(isMoto ? 0.96 : isVan ? 0.94 : 0.87);

    if (player.mixer && player._currentAction) {
      player._currentAction.paused = true;
    }
    if (player._bones && player._bones.size > 0) {
      resetBonesToRest(player);
      const table = isMoto ? MOTO_BONE_POSES : CAR_BONE_POSES;
      for (const [rxp, rx, ry, rz, dy] of table) {
        poseBoneDelta(player, rxp, rx, ry, rz, dy ?? 0);
      }
    }
    if (player._procRig) {
      const r = player._procRig;
      if (isMoto) {
        r.torso.position.set(0, 0.08, 0);
        r.torso.rotation.set(0.24, 0, 0);
        r.head.rotation.set(-0.20, 0, 0);
        r.legL.position.y = 0.06;
        r.legR.position.y = 0.06;
        r.legL.rotation.set(-0.85, 0, 0.24);
        r.legR.rotation.set(-0.85, 0, -0.24);
        r.armL.rotation.set(-1.12, 0, -0.08);
        r.armR.rotation.set(-1.12, 0, 0.08);
      } else {
        r.torso.position.set(0, 0.11, 0);
        r.torso.rotation.set(-0.03, 0, 0);
        r.head.rotation.set(0.03, 0, 0);
        r.legL.position.y = 0.09;
        r.legR.position.y = 0.09;
        r.legL.rotation.set(-1.38, 0, 0.06);
        r.legR.rotation.set(-1.38, 0, -0.06);
        r.armL.rotation.set(-1.02, 0, -0.14);
        r.armR.rotation.set(-1.02, 0, 0.14);
      }
    }
    return;
  }

  player.inVehicle = false;
  if (player.scene && player.mesh.parent !== player.scene) {
    player.scene.add(player.mesh);
  }
  player.mesh.scale.setScalar(1);
  player.mesh.rotation.set(0, player.meshYaw, 0);
  player.mesh.position.copy(player.pos);
  player.mesh.visible = !player.firstPerson;
  if (player.blob) {
    player.blob.visible = !player.firstPerson;
    player.blob.position.set(player.pos.x, player.pos.y + 0.025, player.pos.z);
    player.blob.scale.setScalar(1);
  }
  resetBonesToRest(player);
  resetProcRig(player);
  if (player.mixer && player._currentAction) {
    player._currentAction.paused = false;
  }
}
