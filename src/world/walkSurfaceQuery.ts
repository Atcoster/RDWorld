import * as THREE from "three";
import type { TileRecord } from "./worldTypes.ts";

const WALK_RAY = new THREE.Raycaster();
const WALK_ORIGIN = new THREE.Vector3();
const WALK_DOWN = new THREE.Vector3(0, -1, 0);
const WALK_HITS: THREE.Intersection[] = [];

export function queryWalkSurfaceY(
  tiles: Map<string, TileRecord>,
  ts: number,
  x: number,
  z: number,
  baseY: number,
  extraSurfaces: readonly THREE.Object3D[] = []
): number {
  WALK_ORIGIN.set(x, baseY + 1.5, z);
  WALK_RAY.set(WALK_ORIGIN, WALK_DOWN);
  WALK_RAY.near = 0;
  WALK_RAY.far = 2.6;

  let bestY = baseY;
  const minHitY = baseY - 0.35;
  const maxHitY = baseY + 1.25;

  for (const rec of tiles.values()) {
    const surfaces = rec.walkSurfaces;
    if (!surfaces || !surfaces.length) continue;
    const rb = rec.roadBounds;
    const inTile = x >= rec.ox - 24 && x <= rec.ox + ts + 24 && z >= rec.oz - 24 && z <= rec.oz + ts + 24;
    const inRoad = Boolean(rb && x >= rb.minX - 16 && x <= rb.maxX + 16 && z >= rb.minZ - 16 && z <= rb.maxZ + 16);
    if (!inTile && !inRoad) continue;

    WALK_HITS.length = 0;
    WALK_RAY.intersectObjects(surfaces, true, WALK_HITS);
    for (let i = 0; i < WALK_HITS.length; i++) {
      const hy = WALK_HITS[i].point.y;
      if (hy >= minHitY && hy <= maxHitY && hy > bestY) {
        bestY = hy;
      }
    }
  }

  if (extraSurfaces.length) {
    WALK_HITS.length = 0;
    WALK_RAY.intersectObjects(extraSurfaces as THREE.Object3D[], true, WALK_HITS);
    for (let i = 0; i < WALK_HITS.length; i++) {
      const hy = WALK_HITS[i].point.y;
      if (hy >= minHitY && hy <= maxHitY && hy > bestY) bestY = hy;
    }
  }

  return bestY + 0.008;
}
