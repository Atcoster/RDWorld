import type { Dimensions3D, Point2D, WorldPoint } from "./types.ts";

export interface PromenadeTier {
  width: number;
  minY: number;
  maxY: number;
}

export interface WaterfrontPromenadeSpec {
  replacedBuildingId: number;
  tileKey: string;
  spine: readonly Point2D[];
  lowerTier: Readonly<PromenadeTier>;
  upperCurb: Readonly<PromenadeTier>;
}

export interface HeroLandmarkSpec {
  id: string;
  osmId: number;
  name: string;
  category: string;
  neighborhoodId: string;
  x: number;
  z: number;
  rotationY: number;
  scale: readonly [number, number, number];
  dimensions: Readonly<Dimensions3D>;
  exclusionRadius: number;
  modelPath: string;
  spawnOffset: Readonly<WorldPoint>;
  spawnFacing: number;
  description: string;
  provenance: string;
}

export interface HeroBuildingOverride {
  landmarkId: string;
  name: string;
  modelPath: string;
  x: number;
  z: number;
  rotationY: number;
  scale: readonly [number, number, number];
  dimensions: Readonly<Dimensions3D>;
  suppressBoxMesh: boolean;
}

export interface RoadIdOverride {
  name: string;
  width: number;
  isCobble: boolean;
  sidewalkW: number;
}

export interface RoadNameOverride {
  maxWidth: number;
  isCobble: boolean;
  sidewalkW: number;
}

export interface RoadWidthOverrides {
  byId: Map<number, Readonly<RoadIdOverride>>;
  byName: Map<string, Readonly<RoadNameOverride>>;
}

export interface VerifiedRoadOverrideEntry {
  width?: number;
  maxWidth?: number;
  sidewalkW?: number;
  isCobble?: boolean;
  neighborhood?: string;
}

export interface VerifiedRoadOverrides {
  byId?: Record<string, VerifiedRoadOverrideEntry>;
  byName?: Record<string, VerifiedRoadOverrideEntry>;
}

export interface ResolvedRoadOverride {
  width: number;
  isCobble: boolean;
  sidewalkW: number;
}

export interface LaurelTreeSpec {
  x: number;
  z: number;
  scale: number;
  yaw: number;
}

export interface ParqueColonPedestal {
  baseSize: number;
  midSize: number;
  topSize: number;
  shaftHeight: number;
}

export interface ParqueColonSpec {
  center: Readonly<WorldPoint>;
  perimeterPolygon: readonly Point2D[];
  gateGapFraction: readonly [number, number];
  railingModuleLength: number;
  laurelTrees: readonly LaurelTreeSpec[];
  pedestal: Readonly<ParqueColonPedestal>;
}

export interface GeoManifest {
  existingTiles?: string[];
  [key: string]: unknown;
}
