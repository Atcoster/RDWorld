import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import type { GroundPose } from "../terrain/types.ts";
import type { ActiveVehicleState } from "./types.ts";

interface RapierRig {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  chassis: RAPIER.RigidBody;
  mass: number;
  lastVehicleKey: string;
  smoothedGroundY: number;
}

export interface SuspensionPoseOffset {
  yOffset: number;
  pitch: number;
  roll: number;
  rapierActive: boolean;
}

let rig: RapierRig | null = null;
let initStarted = false;
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");

function ensureRapierStarted(): void {
  if (initStarted || rig) return;
  initStarted = true;
  void RAPIER.init()
    .then(() => {
      const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
      const chassis = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(0, 0, 0)
          .enabledTranslations(false, true, false)
          .enabledRotations(true, false, true)
          .setLinearDamping(8.5)
          .setAngularDamping(10.0)
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.88, 0.36, 1.85).setMass(1250), chassis);
      rig = {
        rapier: RAPIER,
        world,
        chassis,
        mass: chassis.mass() || 1250,
        lastVehicleKey: "",
        smoothedGroundY: NaN,
      };
    })
    .catch(() => { /* graceful kinematic fallback */ });
}

export function stepRapierSuspension(
  a: ActiveVehicleState,
  pose: GroundPose,
  longAccel: number,
  latForce: number,
  safeDt: number
): SuspensionPoseOffset {
  ensureRapierStarted();

  const prof = a.profile;
  const fallbackPitch = Math.max(-0.075, Math.min(0.085, -longAccel * prof.pitchScale * 0.14));
  const fallbackRoll = prof.leanMoto
    ? Math.max(-0.42, Math.min(0.42, -latForce * prof.rollScale * 0.09))
    : Math.max(-0.09, Math.min(0.09, latForce * prof.rollScale * 0.08));

  if (!rig) {
    a.pitch += (fallbackPitch - a.pitch) * Math.min(1, safeDt * 10);
    a.roll += (fallbackRoll - a.roll) * Math.min(1, safeDt * 10);
    return { yOffset: 0, pitch: a.pitch, roll: a.roll, rapierActive: false };
  }

  const vKey = `${a.type}_${Math.round(a.spec.length * 10)}`;
  if (rig.lastVehicleKey !== vKey || !Number.isFinite(rig.smoothedGroundY)) {
    rig.lastVehicleKey = vKey;
    rig.smoothedGroundY = pose.y;
    rig.chassis.setTranslation({ x: 0, y: 0, z: 0 }, true);
    rig.chassis.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    rig.chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    rig.chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  const bumpDelta = Math.max(-0.22, Math.min(0.22, pose.y - rig.smoothedGroundY));
  rig.smoothedGroundY += bumpDelta * Math.min(1, safeDt * 16);

  const c = rig.chassis;
  const t = c.translation();
  const v = c.linvel();
  const r = c.rotation();
  _quat.set(r.x, r.y, r.z, r.w);
  _euler.setFromQuaternion(_quat, "YXZ");

  // 4-corner spring-damper restoring force + gravity compensation + bump compression
  const kSpring = 38000;
  const cDamper = 6200;
  const yErr = -bumpDelta * 0.32 - t.y;
  const fy = Math.max(-32000, Math.min(42000, rig.mass * 9.81 + yErr * kSpring - v.y * cDamper));

  const pitchStiff = 19000;
  const rollStiff = prof.leanMoto ? 9500 : 21000;
  const av = c.angvel();
  const tx = (fallbackPitch - _euler.x) * pitchStiff - av.x * 2600;
  const tz = (fallbackRoll - _euler.z) * rollStiff - av.z * 2600;

  c.resetForces(true);
  c.resetTorques(true);
  c.addForce({ x: 0, y: fy, z: 0 }, true);
  c.addTorque({ x: tx, y: 0, z: tz }, true);

  rig.world.timestep = Math.min(0.033, Math.max(0.004, safeDt));
  rig.world.step();

  const nt = c.translation();
  const nr = c.rotation();
  _quat.set(nr.x, nr.y, nr.z, nr.w);
  _euler.setFromQuaternion(_quat, "YXZ");

  const yOff = Math.max(-0.12, Math.min(0.14, nt.y));
  a.pitch = Math.max(-0.11, Math.min(0.11, _euler.x));
  a.roll = Math.max(-0.42, Math.min(0.42, _euler.z));

  return { yOffset: yOff, pitch: a.pitch, roll: a.roll, rapierActive: true };
}

export function isRapierSuspensionReady(): boolean {
  return rig !== null;
}
