import type * as THREE from "three";
import { createPartWriters, finalizeMerged } from "./proceduralHelpers.ts";
import {
  buildMotoconchoParts,
  buildPickupParts,
  buildSedanFamilyParts,
  buildSuvParts,
} from "./proceduralLightBodies.ts";
import { buildBusParts, buildGuaguaParts, buildTruckParts } from "./proceduralHeavyBodies.ts";
import type { ProceduralVehicleBuffers, VehicleType } from "./types.ts";

export function buildProceduralVehicleBuffers(type: VehicleType | string): ProceduralVehicleBuffers {
  const bodyParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const writers = createPartWriters(bodyParts, trimParts);

  if (type === "sedan" || type === "taxi" || type === "police") {
    buildSedanFamilyParts(type, writers);
  } else if (type === "suv") {
    buildSuvParts(writers);
  } else if (type === "pickup") {
    buildPickupParts(writers);
  } else if (type === "guagua") {
    buildGuaguaParts(writers);
  } else if (type === "bus") {
    buildBusParts(writers);
  } else if (type === "truck") {
    buildTruckParts(writers);
  } else {
    buildMotoconchoParts(writers);
  }

  return {
    bodyGeo: finalizeMerged(bodyParts),
    trimGeo: finalizeMerged(trimParts),
  };
}
