import * as THREE from "three";
import { pickPaintColor } from "./driverAppearances.ts";
import { attachGlbRigModel, attachProceduralRigBody, attachRigLights } from "./drivenRigBuilders.ts";
import type { DrivenVehicleRig, VehicleType } from "./types.ts";
import { ensureVehicleAsset } from "./vehicleAssetLoader.ts";
import { VEHICLE_SPECS } from "./vehicleSpecs.ts";

// Builds a live hierarchical vehicle mesh group for VehicleController (driven car)
export function createDrivenVehicleRig(type: VehicleType, colorHex?: number | null): DrivenVehicleRig {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  const paintHex = colorHex || pickPaintColor(type);
  const root = new THREE.Group();
  const chassisPivot = new THREE.Group();
  root.add(chassisPivot);

  const frontWheelPivots: THREE.Object3D[] = [];
  const wheelSpinMeshes: THREE.Object3D[] = [];
  const headlightMats: THREE.Material[] = [];
  const taillightMats: THREE.Material[] = [];

  const entry = ensureVehicleAsset(type);
  attachRigLights(type, spec, chassisPivot, headlightMats, taillightMats);

  if (entry.loaded && entry.glbRoot) {
    attachGlbRigModel(
      spec, paintHex, entry, root, chassisPivot,
      frontWheelPivots, wheelSpinMeshes, headlightMats, taillightMats
    );
  } else {
    attachProceduralRigBody(
      type, spec, paintHex, entry, root, chassisPivot,
      frontWheelPivots, wheelSpinMeshes
    );
    ensureVehicleAsset(type, (loadedEntry) => {
      if (loadedEntry.loaded && loadedEntry.glbRoot && root.parent) {
        attachGlbRigModel(
          spec, paintHex, loadedEntry, root, chassisPivot,
          frontWheelPivots, wheelSpinMeshes, headlightMats, taillightMats
        );
      }
    });
  }

  return {
    root,
    chassisPivot,
    frontWheelPivots,
    wheelSpinMeshes,
    headlightMats,
    taillightMats,
    spec,
    colorHex: paintHex,
  };
}
