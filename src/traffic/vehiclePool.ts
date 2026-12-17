import * as THREE from "three";
import type { ProceduralVehicleBuffers, VehicleAssetEntry, VehicleSpec, VehicleType } from "./types.ts";
import { ensureVehicleAsset, isGlassMaterial } from "./vehicleAssetLoader.ts";
import { VEHICLE_SPECS } from "./vehicleSpecs.ts";

interface PoolPart {
  mesh: THREE.InstancedMesh;
  paintable: boolean;
  owned: boolean;
}

export class VehicleTypePool {
  type: VehicleType;
  spec: VehicleSpec;
  maxCount: number;
  parentGroup: THREE.Group;
  parts: PoolPart[];
  count: number;

  constructor(type: VehicleType, maxCount: number, parentGroup: THREE.Group) {
    this.type = type;
    this.spec = VEHICLE_SPECS[type];
    this.maxCount = maxCount;
    this.parentGroup = parentGroup;
    this.parts = [];
    this.count = 0;

    const entry = ensureVehicleAsset(type, (loadedEntry) => {
      this._adoptGlb(loadedEntry);
    });
    if (entry.loaded && entry.instancedParts) {
      this._adoptGlb(entry);
    } else {
      this._buildProceduralPool(entry.procedural);
    }
  }

  _clearParts(): void {
    for (const p of this.parts) {
      this.parentGroup.remove(p.mesh);
      if (p.owned) {
        p.mesh.geometry.dispose();
        if (Array.isArray(p.mesh.material)) p.mesh.material.forEach((m) => m.dispose());
        else p.mesh.material.dispose();
      }
    }
    this.parts.length = 0;
  }

  _buildProceduralPool(proc: ProceduralVehicleBuffers): void {
    this._clearParts();
    const dummyColor = new THREE.Color(0xffffff);
    if (proc.bodyGeo) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.24,
      });
      const mesh = new THREE.InstancedMesh(proc.bodyGeo.clone(), mat, this.maxCount);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      for (let i = 0; i < this.maxCount; i++) mesh.setColorAt(i, dummyColor);
      this.parentGroup.add(mesh);
      this.parts.push({ mesh, paintable: true, owned: true });
    }
    if (proc.trimGeo) {
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.56,
        metalness: 0.14,
      });
      const mesh = new THREE.InstancedMesh(proc.trimGeo.clone(), mat, this.maxCount);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.parentGroup.add(mesh);
      this.parts.push({ mesh, paintable: false, owned: true });
    }
  }

  _adoptGlb(entry: VehicleAssetEntry): void {
    if (!entry.instancedParts || entry.instancedParts.length === 0) return;
    this._clearParts();
    const white = new THREE.Color(0xffffff);
    for (const part of entry.instancedParts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, this.maxCount);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const mats = Array.isArray(part.material) ? part.material : [part.material];
      let hasGlass = false;
      for (let m = 0; m < mats.length; m++) {
        if (isGlassMaterial(mats[m])) {
          mats[m].depthWrite = false;
          hasGlass = true;
        }
      }
      mesh.castShadow = !hasGlass;
      mesh.receiveShadow = true;
      if (hasGlass) mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      mesh.count = 0;
      if (part.paintable) {
        for (let i = 0; i < this.maxCount; i++) mesh.setColorAt(i, white);
      }
      this.parentGroup.add(mesh);
      this.parts.push({ mesh, paintable: part.paintable, owned: false });
    }
  }

  beginFrame(): void {
    this.count = 0;
  }

  pushInstance(matrix: THREE.Matrix4, colorObj: THREE.Color): void {
    const idx = this.count;
    if (idx >= this.maxCount) return;
    this.count = idx + 1;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      p.mesh.setMatrixAt(idx, matrix);
      if (p.paintable) p.mesh.setColorAt(idx, colorObj);
    }
  }

  endFrame(): void {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      p.mesh.count = this.count;
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.paintable && p.mesh.instanceColor) {
        p.mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
