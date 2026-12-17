import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createGltfLoader } from "../world/gltfLoaderFactory.ts";
import { buildProceduralVehicleBuffers } from "./proceduralModels.ts";
import type { InstancedAssetPart, VehicleAssetEntry, VehicleSpec, VehicleType } from "./types.ts";
import { VEHICLE_SPECS } from "./vehicleSpecs.ts";

const assetRegistry = new Map<VehicleType, VehicleAssetEntry>();
const assetListeners = new Map<VehicleType, Set<(entry: VehicleAssetEntry) => void>>();
let sharedGltfLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!sharedGltfLoader) sharedGltfLoader = createGltfLoader();
  return sharedGltfLoader;
}

function normalizeVehicleGLB(root: THREE.Object3D, spec: VehicleSpec): THREE.Object3D {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return root;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // If exported X-forward instead of Z-forward, rotate +90deg so front faces +Z
  if (size.x > size.z * 1.18) {
    root.rotation.y += Math.PI / 2;
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    box.getSize(size);
    box.getCenter(center);
  }

  // Fit real-world length if wildly out of bounds
  if (size.z > 0.05 && (size.z > spec.length * 1.45 || size.z < spec.length * 0.55)) {
    const s = spec.length / size.z;
    root.scale.multiplyScalar(s);
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    box.getSize(size);
    box.getCenter(center);
  }

  // Center X/Z and place bottom of tires cleanly at y=0
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  return root;
}

export function isGlassMaterial(mat: any): boolean {
  return Boolean(mat && (mat.transparent || /glass|window/i.test(mat.name || "")));
}

export function isPaintableMaterial(mat: any, meshName: string, spec: VehicleSpec): boolean {
  if (spec.livery) return false;
  if (mat && mat.transparent) return false;
  const n = ((mat && mat.name) || "") + " " + (meshName || "");
  if (/tire|tyre|wheel|rim|glass|window|windshield|light|lamp|chrome|mirror|trim|bumper|grille|rubber|seat|interior|dark|black|dash|steer|floor|cabin|fabric|leather|pillar|driver|cloth|skin/i.test(n)) {
    return false;
  }
  if (/body|paint|chassis|car|hood|door|cab|panel/i.test(n)) return true;
  if (mat && mat.color) {
    const lum = mat.color.r * 0.299 + mat.color.g * 0.587 + mat.color.b * 0.114;
    if (!mat.transparent && lum > 0.22 && (mat.roughness === undefined || mat.roughness < 0.75)) {
      return true;
    }
  }
  return false;
}

function extractInstancedParts(root: THREE.Object3D, spec: VehicleSpec): InstancedAssetPart[] {
  const parts: InstancedAssetPart[] = [];
  root.updateMatrixWorld(true);

  root.traverse((obj: any) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isSingle = mats.length === 1;
    const mat = isSingle ? mats[0].clone() : mats.map((m: THREE.Material) => m.clone());
    const paintable = isSingle && isPaintableMaterial(mat, obj.name, spec);
    if (paintable && (mat as any).color) {
      (mat as any).color.setHex(0xffffff);
    }
    parts.push({ geometry: geo, material: mat, paintable });
  });
  return parts;
}

export function ensureVehicleAsset(
  type: VehicleType,
  onReady?: (entry: VehicleAssetEntry) => void
): VehicleAssetEntry {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  let entry = assetRegistry.get(type);
  if (!entry) {
    entry = {
      type,
      loading: false,
      loaded: false,
      failed: false,
      glbRoot: null,
      instancedParts: null,
      procedural: buildProceduralVehicleBuffers(type),
    };
    assetRegistry.set(type, entry);
  }

  if (onReady) {
    if (entry.loaded) {
      onReady(entry);
    } else if (!entry.failed) {
      let set = assetListeners.get(type);
      if (!set) {
        set = new Set();
        assetListeners.set(type, set);
      }
      set.add(onReady);
    }
  }

  if (!entry.loading && !entry.loaded && !entry.failed && typeof window !== "undefined") {
    entry.loading = true;
    getLoader().load(
      spec.glb,
      (gltf) => {
        entry!.loading = false;
        const normalized = normalizeVehicleGLB(gltf.scene, spec);
        normalized.traverse((o: any) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        entry!.glbRoot = normalized;
        entry!.instancedParts = extractInstancedParts(normalized, spec);
        entry!.loaded = entry!.instancedParts.length > 0;
        const listeners = assetListeners.get(type);
        if (listeners) {
          for (const fn of listeners) fn(entry!);
          listeners.clear();
        }
      },
      undefined,
      () => {
        entry!.loading = false;
        entry!.failed = true;
        const listeners = assetListeners.get(type);
        if (listeners) listeners.clear();
      }
    );
  }
  return entry;
}
