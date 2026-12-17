import { getBridgeSpecAt, isWaterSurfaceAt } from "../terrain/index.ts";
import { CAR_PAINT_PALETTE } from "./driverAppearances.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { computeLaneOffset, hashCoord } from "./roadGraphHelpers.ts";
import type {
  ParkedVehicle,
  RoadEdge,
  SampleOut,
  VehicleSpec,
  VehicleType,
  WorldLike,
} from "./types.ts";
import { VEHICLE_SPECS } from "./vehicleSpecs.ts";

export const MAX_PARKED_CARS = 110;

export function isClearOfIntersections(graph: RoadGraph, x: number, z: number, minNodeDist = 14.0): boolean {
  const minD2 = minNodeDist * minNodeDist;
  const nodes = graph.nodes;
  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const dx = nd.x - x;
    const dz = nd.z - z;
    if (dx * dx + dz * dz < minD2) return false;
  }
  return true;
}

function getMaxMovingLaneOffset(e: RoadEdge): number {
  if (e.oneway) {
    return Math.abs(computeLaneOffset(e, 0, "sedan"));
  }
  if (e.width >= 11.5 && e.lanes >= 4) {
    return Math.max(
      Math.abs(computeLaneOffset(e, 0, "sedan")),
      Math.abs(computeLaneOffset(e, 1, "sedan"))
    );
  }
  return Math.abs(computeLaneOffset(e, 0, "sedan"));
}

export function populateParkedCars(
  graph: RoadGraph,
  world: WorldLike | null | undefined,
  existingParked: ParkedVehicle[],
  densityFactor: number,
  sample: SampleOut,
  allocId: () => number,
  px: number,
  pz: number
): ParkedVehicle[] {
  const keepExisting = existingParked.filter(
    (p) => p.carjackLocked || (p.userLeft && Math.hypot(p.wx - px, p.wz - pz) < 420)
  );
  const nextParked: ParkedVehicle[] = [...keepExisting];
  const parkEdges = graph.parkableEdges;
  const parkTarget = Math.min(MAX_PARKED_CARS, Math.round(92 * Math.min(1.25, Math.max(0.25, densityFactor))));
  const parkedTypes: VehicleType[] = [
    "sedan", "suv", "pickup", "sedan", "taxi", "suv", "guagua", "motoconcho", "motoconcho",
  ];

  const canPlaceSpot = (sx: number, sz: number, spec: VehicleSpec): boolean => {
    if (isWaterSurfaceAt(sx, sz, 1.0) || Boolean(getBridgeSpecAt(sx, sz, 6.0))) return false;
    if (!isClearOfIntersections(graph, sx, sz, 14.0)) return false;
    if (world && typeof world.collide === "function") {
      const [cx, cz] = world.collide(sx, sz, spec.halfWidth + 0.25);
      if (Math.hypot(cx - sx, cz - sz) > 0.15) return false;
    }
    for (let j = 0; j < nextParked.length; j++) {
      const other = nextParked[j];
      const minGap =
        spec.type === "motoconcho" && other.type === "motoconcho"
          ? 2.1
          : Math.max(5.8, spec.radius + other.spec.radius + 1.0);
      if (Math.hypot(other.wx - sx, other.wz - sz) < minGap) {
        return false;
      }
    }
    return true;
  };

  for (let i = 0; i < parkEdges.length && nextParked.length < parkTarget; i++) {
    const e = parkEdges[i];
    if (e.cls < 2 || e.cls > 4) continue;
    if (Math.hypot(e.midX - px, e.midZ - pz) > 350) continue;

    const movingLaneOffset = getMaxMovingLaneOffset(e);
    const startS = 14;
    const endS = e.len - 14;
    for (let s = startS; s < endS && nextParked.length < parkTarget; s += 18) {
      const h = hashCoord(e.midX + s * 1.7, e.midZ - s * 1.3);
      if (h > 0.48) continue;

      let type = parkedTypes[Math.floor(h * 100) % parkedTypes.length];
      let spec = VEHICLE_SPECS[type];
      let curbOff = Math.max(1.8, e.width * 0.5 - spec.halfWidth - 0.12);

      if (curbOff - spec.halfWidth <= movingLaneOffset + 1.05) {
        type = "motoconcho";
        spec = VEHICLE_SPECS.motoconcho;
        curbOff = Math.max(1.8, e.width * 0.5 - spec.halfWidth - 0.12);
        if (curbOff - spec.halfWidth <= movingLaneOffset + 1.05) continue;
      }

      const sideSign = h < 0.24 ? 1 : -1;
      const clusterCount =
        type === "motoconcho" && hashCoord(e.midX - s * 2.1, e.midZ + s * 1.9) < 0.65
          ? (hashCoord(s * 3.7, e.midX) < 0.5 ? 3 : 2)
          : 1;

      for (let k = 0; k < clusterCount && nextParked.length < parkTarget; k++) {
        const spotS = s + k * 2.45;
        if (spotS > endS) break;
        graph.sampleEdge(e, spotS, curbOff * sideSign, sample);
        if (!canPlaceSpot(sample.x, sample.z, spec)) continue;

        const colorIdx = Math.floor(hashCoord(sample.x + k * 7, sample.z - k * 5) * 1000);
        const palette = spec.livery && spec.liveryPalette ? spec.liveryPalette : CAR_PAINT_PALETTE;
        nextParked.push({
          id: allocId(),
          type,
          spec,
          wx: sample.x,
          wz: sample.z,
          yaw: sideSign > 0 ? sample.yaw : sample.yaw + Math.PI,
          colorHex: palette[colorIdx % palette.length],
          userLeft: false,
          carjackLocked: false,
        });
      }
    }
  }
  return nextParked;
}
