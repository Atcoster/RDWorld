import { VEHICLE_SPECS, type VehicleType } from "../traffic/index.ts";
import { startCarjackFlow, type CarjackHost } from "./carjackStateMachine.ts";
import { INTERACT_MAX_DIST, SUMMON_CYCLE } from "./driveProfiles.ts";
import type {
  ActiveVehicleState,
  PlayerLike,
  TrafficLike,
  VehicleInteractable,
  VehicleSpawnResult,
  VehicleToggleResult,
  WorldLike,
} from "./types.ts";

export function findNearestInteractable(
  traffic: TrafficLike | null | undefined,
  player: PlayerLike | null | undefined,
  active: ActiveVehicleState | null,
  isCarjacking: boolean
): VehicleInteractable | null {
  if (!traffic || !player || active || isCarjacking) return null;
  const px = player.pos.x;
  const pz = player.pos.z;
  let best: VehicleInteractable | null = null;
  let bestD = INTERACT_MAX_DIST;

  const scanList = (arr: TrafficLike["cars"], isParked: boolean): void => {
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (!v || v.carjackLocked) continue;
      const spec = v.spec || VEHICLE_SPECS[v.type] || VEHICLE_SPECS.sedan;
      const d = Math.hypot(v.wx - px, v.wz - pz);
      if (d <= INTERACT_MAX_DIST && d < bestD) {
        bestD = d;
        best = {
          id: v.id,
          type: v.type,
          label: spec.label,
          isParked,
          hasDriver: !isParked,
          dist: d,
          x: v.wx,
          z: v.wz,
        };
      }
    }
  };

  scanList(traffic.cars, false);
  scanList(traffic.parked, true);
  return best;
}

export function enterNearestVehicleFlow(
  carjackHost: CarjackHost,
  best: VehicleInteractable | null
): VehicleToggleResult {
  if (!carjackHost.traffic || !carjackHost.player) {
    return { entered: false, exited: false, vehicleType: null, message: "No hay vehículos disponibles" };
  }
  if (!best) {
    return {
      entered: false,
      exited: false,
      vehicleType: null,
      message: "Acércate a un coche o pulsa V para pedir un vehículo",
    };
  }
  if (best.isParked) {
    const claimed = carjackHost.traffic.claimVehicle(best.id);
    if (!claimed) {
      return { entered: false, exited: false, vehicleType: null, message: "Vehículo no disponible" };
    }
    carjackHost.mountVehicle(claimed.type, claimed.x, claimed.z, claimed.yaw, claimed.colorHex);
    const spec = VEHICLE_SPECS[claimed.type as VehicleType] || VEHICLE_SPECS.sedan;
    return { entered: true, exited: false, vehicleType: claimed.type, message: `Entraste al vehículo (${spec.label})` };
  }
  return startCarjackFlow(carjackHost, best);
}

export function spawnVehicleNearFlow(
  world: WorldLike | null | undefined,
  traffic: TrafficLike | null | undefined,
  player: PlayerLike | null | undefined,
  active: ActiveVehicleState | null,
  summonIndex: { value: number },
  abortCarjack: () => void,
  unmountVisuals: () => void,
  mountVehicle: (type: VehicleType, x: number, z: number, yaw: number, colorHex: number | null) => void,
  x?: number,
  z?: number,
  type?: VehicleType
): VehicleSpawnResult {
  abortCarjack();
  let chosenType: VehicleType | null = type && VEHICLE_SPECS[type] ? type : null;
  if (!chosenType) {
    chosenType = SUMMON_CYCLE[summonIndex.value % SUMMON_CYCLE.length];
    summonIndex.value++;
  } else {
    const idx = SUMMON_CYCLE.indexOf(chosenType);
    if (idx >= 0) summonIndex.value = idx + 1;
  }

  let spawnX = Number.isFinite(x) ? x! : (player ? player.pos.x : 0);
  let spawnZ = Number.isFinite(z) ? z! : (player ? player.pos.z : 0);
  let spawnYaw = player ? player.facing : Math.PI;

  if (active) {
    spawnX = active.x;
    spawnZ = active.z;
    spawnYaw = active.yaw;
    unmountVisuals();
  } else {
    if (traffic && typeof traffic.getNearestRoadSpawn === "function") {
      const roadSpot = traffic.getNearestRoadSpawn(spawnX, spawnZ, 120);
      if (roadSpot) {
        spawnX = roadSpot.x;
        spawnZ = roadSpot.z;
        spawnYaw = roadSpot.yaw;
      }
    }
    if (world && typeof world.collide === "function") {
      const spec = VEHICLE_SPECS[chosenType];
      [spawnX, spawnZ] = world.collide(spawnX, spawnZ, spec.halfWidth + 0.5);
    }
  }

  mountVehicle(chosenType, spawnX, spawnZ, spawnYaw, null);
  const spec = VEHICLE_SPECS[chosenType];
  return {
    spawned: true,
    entered: true,
    vehicleType: chosenType,
    x: spawnX,
    z: spawnZ,
    message: `${spec.label} listo para conducir`,
  };
}
