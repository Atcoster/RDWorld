import * as THREE from "three";
import { distSqPointToSeg, pointInRing } from "./polygonUtils.ts";
import { buildPropsMeshes } from "./streetPropsMesh.ts";
import { disposeGroup } from "./tileDispose.ts";
import type { TileRecord } from "./worldTypes.ts";

const TREE_KEYS = new Set([
  "royalPalms", "coconutPalms", "streetTrees", "tropicalTrees", "colonialOaks",
]);

const PRUNE_KEYS = [
  "royalPalms", "coconutPalms", "streetTrees", "tropicalTrees", "colonialOaks",
  "shrubs", "colonialLamps", "poles", "bollards", "trashBins", "hydrants",
  "parkedMotos", "streetBarriers", "utilityBoxes", "busStops", "marketStalls",
  "cafeTerraces", "cafeUmbrellas", "plazaBenches", "signs",
];

export function upgradeAllTilesWithGLBProps(tiles: Map<string, TileRecord>): void {
  for (const rec of tiles.values()) {
    if (rec.usesGLBProps || !rec.propData) continue;
    for (const k of PRUNE_KEYS) {
      if (k === "signs") continue;
      const arr = rec.propData[k];
      if (Array.isArray(arr) && arr.some((p: any) => p._pruned)) {
        rec.propData[k] = arr.filter((p: any) => !p._pruned);
      }
    }
    const built = buildPropsMeshes(rec.propData, rec.tile, true, false);
    if (built.lampsAndCables) disposeGroup(built.lampsAndCables);

    while (rec.dynamicPropHolder.children.length) {
      const ch = rec.dynamicPropHolder.children[0];
      rec.dynamicPropHolder.remove(ch);
      disposeGroup(ch);
    }
    rec.dynamicPropHolder.add(built.alwaysVisible);

    while (rec.dynamicDetailHolder.children.length) {
      const ch = rec.dynamicDetailHolder.children[0];
      rec.dynamicDetailHolder.remove(ch);
      disposeGroup(ch);
    }
    rec.dynamicDetailHolder.add(built.detailVisible);

    if (rec.dynamicMicroHolder) {
      while (rec.dynamicMicroHolder.children.length) {
        const ch = rec.dynamicMicroHolder.children[0];
        rec.dynamicMicroHolder.remove(ch);
        disposeGroup(ch);
      }
      if (built.microVisible) rec.dynamicMicroHolder.add(built.microVisible);
    }
    rec.propMeshes = built.propMeshes;
    rec.usesGLBProps = true;
  }
}

export function pruneAdjacentTilePropsAgainstNewTile(
  tiles: Map<string, TileRecord>,
  ts: number,
  newRec: TileRecord
): void {
  const newFps = newRec.footprints || [];
  const newRoads = newRec.roadSegs || [];
  if (!newFps.length && !newRoads.length) return;

  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const dummy = new THREE.Object3D();
  const instMat = new THREE.Matrix4();

  const hitsNewTile = (x: number, z: number, isTree: boolean): boolean => {
    const bPad = isTree ? 1.0 : 0.25;
    for (let i = 0; i < newFps.length; i++) {
      const fp = newFps[i];
      if (fp.nonSolid && !fp.isHero) continue;
      if (x < fp.x0 - bPad || x > fp.x1 + bPad || z < fp.z0 - bPad || z > fp.z1 + bPad) continue;
      if (pointInRing(x, z, fp.pts, fp.n)) return true;
    }
    const rPad = isTree ? 1.45 : 0.35;
    for (let i = 0; i < newRoads.length; i++) {
      const s = newRoads[i];
      if (x < s.minX - rPad || x > s.maxX + rPad || z < s.minZ - rPad || z > s.maxZ + rPad) continue;
      const minD = s.hw + rPad;
      if (distSqPointToSeg(x, z, s.ax, s.az, s.bx, s.bz).d2 < minD * minD) return true;
    }
    return false;
  };

  const rb = newRec.roadBounds;
  const fb = newRec.fpBounds;
  const uMinX = Math.min(rb ? rb.minX : Infinity, fb ? fb.minX : Infinity) - 8;
  const uMaxX = Math.max(rb ? rb.maxX : -Infinity, fb ? fb.maxX : -Infinity) + 8;
  const uMinZ = Math.min(rb ? rb.minZ : Infinity, fb ? fb.minZ : Infinity) - 8;
  const uMaxZ = Math.max(rb ? rb.maxZ : -Infinity, fb ? fb.maxZ : -Infinity) + 8;

  for (const adjRec of tiles.values()) {
    if (adjRec === newRec || !adjRec.propData) continue;
    const arb = adjRec.roadBounds, afb = adjRec.fpBounds;
    const aMinX = Math.min(adjRec.ox, arb ? arb.minX : Infinity, afb ? afb.minX : Infinity);
    const aMaxX = Math.max(adjRec.ox + ts, arb ? arb.maxX : -Infinity, afb ? afb.maxX : -Infinity);
    const aMinZ = Math.min(adjRec.oz, arb ? arb.minZ : Infinity, afb ? afb.minZ : Infinity);
    const aMaxZ = Math.max(adjRec.oz + ts, arb ? arb.maxZ : -Infinity, afb ? afb.maxZ : -Infinity);
    if (aMinX > uMaxX + 60 || aMaxX < uMinX - 60 || aMinZ > uMaxZ + 60 || aMaxZ < uMinZ - 60) {
      continue;
    }

    for (let k = 0; k < PRUNE_KEYS.length; k++) {
      const propKey = PRUNE_KEYS[k];
      const arr = adjRec.propData[propKey];
      if (!arr || !arr.length) continue;

      const isTree = TREE_KEYS.has(propKey);
      const kept: any[] = [];
      const removedIdx: number[] = [];
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        if (p._pruned) continue;
        if (hitsNewTile(p.x, p.z, isTree)) removedIdx.push(i);
        else kept.push(p);
      }
      if (!removedIdx.length) continue;

      if (propKey === "signs" && adjRec.signGroup) {
        for (const rIdx of removedIdx) arr[rIdx]._pruned = true;
        const poleMesh = adjRec.signGroup.userData.poleMesh as THREE.InstancedMesh | undefined;
        const plaqueMesh = adjRec.signGroup.userData.plaqueMesh as THREE.Mesh | undefined;
        if (poleMesh) {
          for (const rIdx of removedIdx) poleMesh.setMatrixAt(rIdx, zeroMat);
          poleMesh.instanceMatrix.needsUpdate = true;
        }
        const posAttr = plaqueMesh?.geometry?.attributes?.position as THREE.BufferAttribute | undefined;
        if (posAttr) {
          for (const rIdx of removedIdx) {
            const startV = rIdx * 12;
            for (let v = 0; v < 12 && startV + v < posAttr.count; v++) posAttr.setXYZ(startV + v, 0, -100, 0);
          }
          posAttr.needsUpdate = true;
        }
        continue;
      }

      const meshes = adjRec.propMeshes ? adjRec.propMeshes.get(propKey) : null;
      if (!meshes) continue;
      const canCompactAll = meshes.length > 0 && meshes.every(
        (im) => (im.userData.itemStride || 1) === 1 && Boolean(im.userData.localMatrix)
      );
      if (canCompactAll) adjRec.propData[propKey] = kept;
      else for (const rIdx of removedIdx) arr[rIdx]._pruned = true;

      for (let m = 0; m < meshes.length; m++) {
        const im = meshes[m];
        const stride = im.userData.itemStride || 1;
        const localMat = im.userData.localMatrix as THREE.Matrix4 | undefined;
        if (canCompactAll && stride === 1 && localMat) {
          for (let i = 0; i < kept.length; i++) {
            const it = kept[i];
            dummy.position.set(it.x, it.y || 0, it.z);
            dummy.rotation.set(0, it.yaw || 0, 0);
            dummy.scale.setScalar(it.scale || 1);
            dummy.updateMatrix();
            instMat.multiplyMatrices(dummy.matrix, localMat);
            im.setMatrixAt(i, instMat);
          }
          for (let i = kept.length; i < im.count; i++) im.setMatrixAt(i, zeroMat);
          im.count = kept.length;
        } else {
          for (const rIdx of removedIdx) {
            const base = rIdx * stride;
            for (let s = 0; s < stride && base + s < im.count; s++) im.setMatrixAt(base + s, zeroMat);
          }
        }
        im.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
