import { latLonToWorld, TILE_SIZE } from "./projection.ts";
import { RAW_LANDMARKS_A } from "./landmarksDataA.ts";
import { RAW_LANDMARKS_B } from "./landmarksDataB.ts";
import type { Landmark, RawLandmark } from "./types.ts";

const RAW_LANDMARKS: readonly RawLandmark[] = [
  ...RAW_LANDMARKS_A,
  ...RAW_LANDMARKS_B,
];

export const LANDMARKS: readonly Landmark[] = Object.freeze(
  RAW_LANDMARKS.map((lm) => {
    const world = latLonToWorld(lm.lat, lm.lon);
    const spawnWorld = {
      x: world.x + lm.spawnOffset.x,
      z: world.z + lm.spawnOffset.z,
    };
    const tileX = Math.floor(world.x / TILE_SIZE);
    const tileZ = Math.floor(world.z / TILE_SIZE);
    return Object.freeze({
      ...lm,
      x: world.x,
      z: world.z,
      world: Object.freeze(world),
      spawnWorld: Object.freeze(spawnWorld),
      tile: Object.freeze({ tx: tileX, tz: tileZ }),
      dimensions: Object.freeze({ ...lm.dimensions }),
      spawnOffset: Object.freeze({ ...lm.spawnOffset }),
    });
  })
);

const LANDMARK_BY_ID = new Map<string, Landmark>(LANDMARKS.map((lm) => [lm.id, lm]));

/**
 * Retrieve a landmark definition by id.
 */
export function getLandmarkById(id: string): Landmark | null {
  return LANDMARK_BY_ID.get(id) || null;
}
