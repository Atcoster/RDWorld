export { VEHICLE_SPECS, VEHICLE_TYPES, VEHICLE_SEAT_OFFSETS } from "./vehicleSpecs.ts";
export { getDriverAppearance, CAR_PAINT_PALETTE, pickPaintColor } from "./driverAppearances.ts";
export { ensureVehicleAsset } from "./vehicleAssetLoader.ts";
export { createDrivenVehicleRig } from "./drivenVehicleRig.ts";
export { RoadGraph } from "./roadGraph.ts";
export { VehicleTypePool } from "./vehiclePool.ts";
export { Traffic } from "./trafficManager.ts";
export type {
  VehicleType,
  VehicleSpec,
  SeatOffset,
  DriverAppearance,
  DrivenVehicleRig,
  TrafficCar,
  ParkedVehicle,
  PlayerVehicleState,
  WorldLike,
  EnvStateLike,
} from "./types.ts";
