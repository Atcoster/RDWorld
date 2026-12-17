export {
  ALL_LANDMARKS,
  CUSTOM_LANDMARK_COLLIDERS,
  EXTRA_LANDMARK_BY_ID,
  FALLBACK_DELAY_MS,
  STREAM_RADIUS,
  UNLOAD_RADIUS,
  defaultHalfExtents,
  type AssetCacheItem,
  type CircleCollider,
  type ColliderPart,
  type CustomColliderSpec,
  type DefaultHalfExtents,
  type LandmarkCollider,
  type LandmarkDimensions,
  type LandmarkEntry,
  type LandmarkEntryState,
  type LandmarkSpec,
  type LoadedLandmarkInfo,
  type MultiPartObbCollider,
  type ObbCollider,
} from "./catalog.ts";

export {
  addBox,
  addCyl,
  attachLandmarkPlinth,
  disposeTransientGroup,
  makeMat,
  markAssetKeep,
} from "./helpers.ts";

export { buildProceduralLandmark } from "./proceduralLandmarks.ts";
export { buildHistoricLandmarkGeometry, type ProceduralPalette } from "./proceduralHistoric.ts";
export { buildLandmarkColliders, collideLandmarks, refineColliderFromBox } from "./colliders.ts";
export { LandmarkManager } from "./landmarkManager.ts";
