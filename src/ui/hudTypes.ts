export interface HudWorldPoint {
  x: number;
  z: number;
}

export interface HudLatLon {
  lat: number;
  lon: number;
}

export type HudDestinationCategory = "historic" | "civic" | "commercial" | "park" | "neighborhoods";

export interface HudDestination {
  kind: "landmark" | "neighborhood";
  id: string;
  name: string;
  category: HudDestinationCategory;
  rawCategory: string;
  description: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
  raw: any;
}

export interface HudWaypoint {
  x: number;
  z: number;
  name: string;
  sector: string;
  lat: number;
  lon: number;
  dest: HudDestination | null;
}

export interface HudWaypointInput {
  x: number;
  z: number;
  name?: string;
  lat?: number;
  lon?: number;
  dest?: HudDestination | null;
}

export interface CityPin {
  x: number;
  y: number;
  r: number;
  dest: HudDestination;
  priority: number;
}

export interface CityBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  spanX: number;
  spanZ: number;
  centerX: number;
  centerZ: number;
}

export interface CityMapTransform {
  scale: number;
  baseScale: number;
  toX: (wx: number) => number;
  toY: (wz: number) => number;
  fromScreen: (sx: number, sy: number) => HudWorldPoint;
}

export interface HudOptions {
  world: any;
  player: any;
  manifest?: any;
  env?: any;
  traffic?: any;
  vehicles?: any;
  pedestrians?: any;
  nav?: any;
  renderer?: any;
  geoSantoDomingo?: any;
  onFastTravel?: ((dest: any) => void) | null;
  onSummonVehicle?: ((type?: string) => void) | null;
  onToggleVehicle?: (() => void) | null;
  onToggleLabels?: (() => void) | null;
  onToggleSatellite?: (() => void) | null;
  onWaypointChange?: ((wp: HudWaypoint | null) => void) | null;
  onMapRightClick?: ((target: { clientX: number; clientY: number; x: number; z: number }) => void) | null;
}

export interface HudInteractCache {
  visible: boolean;
  key: string;
}

export interface HudModeState {
  lastMode: string | null;
  lastEnvIconKey: string;
  interactCache: HudInteractCache;
}
