import { getSurfaceY } from "../terrain/index.ts";
import { VEHICLE_SPECS, type VehicleType } from "../traffic/index.ts";
import { lerpAngle } from "./driveProfiles.ts";
import type {
  CarjackState,
  PedestriansLike,
  PlayerLike,
  TrafficLike,
  VehicleInteractable,
  VehicleToggleResult,
  WorldLike,
} from "./types.ts";
import type { VehicleAudioSynth } from "./vehicleAudio.ts";
import { computeDoorPosition } from "./vehicleMount.ts";
import { animateCarjackPlayerPose } from "./vehicleRender.ts";

export interface CarjackHost {
  world: WorldLike | null | undefined;
  traffic: TrafficLike | null | undefined;
  player: PlayerLike | null | undefined;
  pedestrians: PedestriansLike | null | undefined;
  audio: VehicleAudioSynth;
  getCarjack: () => CarjackState | null;
  setCarjack: (cj: CarjackState | null) => void;
  mountVehicle: (type: VehicleType, x: number, z: number, yaw: number, colorHex: number | null) => void;
  emitIncident: (type: string, x: number, z: number, severity: number) => void;
}

function findTrafficCarById(traffic: TrafficLike | null | undefined, id: number) {
  if (!traffic || !traffic.cars) return null;
  for (let i = 0; i < traffic.cars.length; i++) {
    if (traffic.cars[i].id === id) return traffic.cars[i];
  }
  return null;
}

export function abortCarjackFlow(host: CarjackHost): boolean {
  const cj = host.getCarjack();
  if (!cj) return false;
  const tid = cj.targetId;
  if (!cj.ejected) {
    const car = findTrafficCarById(host.traffic, tid);
    if (car) car.driverEjected = false;
  }
  host.setCarjack(null);
  if (host.traffic && typeof host.traffic.abortJacking === "function") {
    host.traffic.abortJacking(tid);
  }
  if (host.player) {
    if (typeof host.player.setSeatedState === "function") {
      host.player.setSeatedState(false, null);
    } else {
      host.player.inVehicle = false;
    }
    host.player.vel.set(0, 0, 0);
    host.player.moving = 0;
  }
  return true;
}

export function startCarjackFlow(host: CarjackHost, best: VehicleInteractable): VehicleToggleResult {
  if (!host.traffic || typeof host.traffic.freezeVehicleForJacking !== "function") {
    const claimed = host.traffic!.claimVehicle(best.id);
    if (!claimed) return { entered: false, exited: false, vehicleType: null, message: "Vehículo no disponible" };
    host.mountVehicle(claimed.type, claimed.x, claimed.z, claimed.yaw, claimed.colorHex);
    const spec = VEHICLE_SPECS[claimed.type as VehicleType] || VEHICLE_SPECS.sedan;
    return { entered: true, exited: false, vehicleType: claimed.type, message: `Entraste al vehículo (${spec.label})` };
  }

  const frozen = host.traffic.freezeVehicleForJacking(best.id);
  if (!frozen) {
    return { entered: false, exited: false, vehicleType: null, message: "Vehículo no disponible" };
  }
  if (frozen.isParked) {
    const claimed = host.traffic.claimVehicle(frozen.id);
    if (!claimed) return { entered: false, exited: false, vehicleType: null, message: "Vehículo no disponible" };
    host.mountVehicle(claimed.type, claimed.x, claimed.z, claimed.yaw, claimed.colorHex);
    const spec = VEHICLE_SPECS[claimed.type as VehicleType] || VEHICLE_SPECS.sedan;
    return { entered: true, exited: false, vehicleType: claimed.type, message: `Entraste al vehículo (${spec.label})` };
  }

  const spec = VEHICLE_SPECS[frozen.type as VehicleType] || VEHICLE_SPECS.sedan;
  const door = computeDoorPosition(host.world, host.player, frozen.x, frozen.z, frozen.yaw, spec);
  if (host.player && typeof host.player.clearMoveTarget === "function") {
    host.player.clearMoveTarget();
  }

  host.setCarjack({
    active: true,
    phase: "approach",
    targetId: frozen.id,
    type: frozen.type,
    label: spec.label,
    colorHex: frozen.colorHex,
    driverSeed: frozen.driverSeed || 101,
    hasPassenger: Boolean(frozen.hasPassenger),
    passengerSeed: frozen.passengerSeed || ((frozen.driverSeed || 101) + 97),
    startX: host.player!.pos.x,
    startZ: host.player!.pos.z,
    doorX: door.x,
    doorZ: door.z,
    doorSide: door.side,
    elapsed: 0,
    duration: 1.25,
    ejected: false,
  });

  return {
    entered: false,
    exited: false,
    carjacking: true,
    vehicleType: frozen.type,
    message: `Abordando ${spec.label}`,
  };
}

export function updateCarjackFlow(host: CarjackHost, safeDt: number): void {
  const cj = host.getCarjack();
  const player = host.player;
  if (!cj || !cj.active || !player) return;

  const car = findTrafficCarById(host.traffic, cj.targetId);
  if (!car) {
    abortCarjackFlow(host);
    return;
  }

  const spec = car.spec || VEHICLE_SPECS[cj.type] || VEHICLE_SPECS.sedan;
  const sideDist = spec.halfWidth + 0.78;
  let doorX = car.wx + cj.doorSide * Math.cos(car.yaw) * sideDist;
  let doorZ = car.wz - cj.doorSide * Math.sin(car.yaw) * sideDist;
  if (host.world && typeof host.world.collide === "function") {
    [doorX, doorZ] = host.world.collide(doorX, doorZ, player.radius || 0.45);
  }
  cj.doorX = doorX;
  cj.doorZ = doorZ;

  cj.elapsed += safeDt;
  const tApproachEnd = 0.35;
  const tPullEnd = 0.88;
  const hintY = Number.isFinite(player.pos.y) ? player.pos.y : undefined;

  if (cj.elapsed < tApproachEnd) {
    cj.phase = "approach";
    const u = Math.min(1, cj.elapsed / tApproachEnd);
    const ease = 1 - Math.pow(1 - u, 2);
    const nx = cj.startX + (doorX - cj.startX) * ease;
    const nz = cj.startZ + (doorZ - cj.startZ) * ease;
    player.pos.set(nx, getSurfaceY(nx, nz, hintY), nz);
    const lookYaw = Math.atan2(car.wx - nx, car.wz - nz);
    if (Number.isFinite(lookYaw)) {
      player.facing = lookYaw;
      player.meshYaw = lerpAngle(player.meshYaw, lookYaw, Math.min(1, safeDt * 14));
    }
  } else if (cj.elapsed < tPullEnd) {
    cj.phase = "pull_driver";
    player.pos.set(doorX, getSurfaceY(doorX, doorZ, hintY), doorZ);
    const doorLook = Math.atan2(car.wx - doorX, car.wz - doorZ);
    if (Number.isFinite(doorLook)) {
      player.facing = doorLook;
      player.meshYaw = lerpAngle(player.meshYaw, doorLook, Math.min(1, safeDt * 16));
    }

    if (!cj.ejected) {
      cj.ejected = true;
      (car as any).driverEjected = true;
      host.audio.playCarjackCue();
      host.emitIncident("carjack", car.wx, car.wz, 1.0);
      if (host.pedestrians && typeof host.pedestrians.spawnEjectedDriver === "function") {
        const ejectDist = spec.halfWidth + 0.78;
        const ejectSide = cj.doorSide;
        const ex = car.wx + ejectSide * Math.cos(car.yaw) * ejectDist - Math.sin(car.yaw) * 0.45;
        const ez = car.wz - ejectSide * Math.sin(car.yaw) * ejectDist - Math.cos(car.yaw) * 0.45;
        host.pedestrians.spawnEjectedDriver({
          x: ex, z: ez, yaw: car.yaw + ejectSide * Math.PI * 0.5,
          fleeFromX: car.wx, fleeFromZ: car.wz, driverSeed: cj.driverSeed, vehicleType: cj.type,
        });
        if (cj.hasPassenger) {
          const px = car.wx - ejectSide * Math.cos(car.yaw) * ejectDist - Math.sin(car.yaw) * 0.35;
          const pz = car.wz + ejectSide * Math.sin(car.yaw) * ejectDist - Math.cos(car.yaw) * 0.35;
          host.pedestrians.spawnEjectedDriver({
            x: px, z: pz, yaw: car.yaw - ejectSide * Math.PI * 0.5,
            fleeFromX: car.wx, fleeFromZ: car.wz, driverSeed: cj.passengerSeed, vehicleType: cj.type,
          });
        }
      }
    }
  } else if (cj.elapsed < cj.duration) {
    cj.phase = "board";
    const u = Math.min(1, (cj.elapsed - tPullEnd) / (cj.duration - tPullEnd));
    const ease = u * u;
    const nx = doorX + (car.wx - doorX) * ease;
    const nz = doorZ + (car.wz - doorZ) * ease;
    player.pos.set(nx, getSurfaceY(nx, nz, hintY), nz);
    player.facing = car.yaw;
    player.meshYaw = lerpAngle(player.meshYaw, car.yaw, Math.min(1, safeDt * 14));
  } else {
    const targetId = cj.targetId;
    host.setCarjack(null);
    const claimed = host.traffic!.claimVehicle(targetId);
    if (claimed) {
      host.mountVehicle(claimed.type, claimed.x, claimed.z, claimed.yaw, claimed.colorHex);
    } else if (typeof player.setSeatedState === "function") {
      player.setSeatedState(false, null);
    }
    return;
  }

  animateCarjackPlayerPose(player, cj.phase, cj.elapsed, safeDt, hintY);
}
