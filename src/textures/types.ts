import type * as THREE from "three";

export type FacadeStyleName =
  | "colonial"
  | "gazcue"
  | "modern"
  | "urban_dr"
  | "commercial"
  | "industrial";

export type RngFn = () => number;

export interface FacadeMapSet {
  albedo: HTMLCanvasElement;
  normal: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
  metalness?: HTMLCanvasElement;
  emissive: HTMLCanvasElement;
}

export interface SurfaceMapSet {
  albedo: HTMLCanvasElement;
  normal: HTMLCanvasElement;
  roughness?: HTMLCanvasElement;
  emissive?: HTMLCanvasElement;
}

export interface SurfacePack {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture | null;
  emissiveMap: THREE.CanvasTexture | null;
}

export interface StyleConfigEntry {
  normalScale: number;
  metalness: number;
  nightBoost: number;
  emissiveHex: number;
  envMapIntensity?: number;
}

export interface ColonialPalette {
  wall: number;
  trim: number;
  shutter: number;
  glass: number;
  accent: number;
  name: string;
}

export interface GazcuePalette {
  wall: number;
  trim: number;
  accent: number;
  glass: number;
  metal: number;
  name: string;
}

export interface ModernPalette {
  spandrel: number;
  glassTop: number;
  glassBot: number;
  mullion: number;
  name: string;
}

export interface UrbanDRPalette {
  wall: number;
  trim: number;
  reja: number;
  glass: number;
  shop: boolean;
  name: string;
}

export interface CommercialPalette {
  wall: number;
  band: number;
  trim: number;
  glassTop: number;
  glassBot: number;
  name: string;
}

export interface IndustrialPalette {
  wall: number;
  ribDark: number;
  ribLight: number;
  concrete: number;
  name: string;
}

export interface StylePalettesMap {
  colonial: ColonialPalette[];
  gazcue: GazcuePalette[];
  modern: ModernPalette[];
  urban_dr: UrbanDRPalette[];
  commercial: CommercialPalette[];
  industrial: IndustrialPalette[];
}

export interface UrbanGroundMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture | null;
  userData?: Record<string, unknown>;
}

export interface PBRMaterials {
  asphalt: THREE.MeshStandardMaterial;
  cobblestone: THREE.MeshStandardMaterial;
  plazaBrick: THREE.MeshStandardMaterial;
  colonialArcade: THREE.MeshStandardMaterial;
  dominicanFlag: THREE.MeshStandardMaterial;
  leafClusterMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkNormalMap: THREE.CanvasTexture;
  shopfront: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  colonialStoneWall: THREE.MeshStandardMaterial;
  urbanGround: UrbanGroundMaps;
  urbanPad: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  palmFrondMap: THREE.CanvasTexture;
  water: THREE.MeshStandardMaterial;
  inlandWater: THREE.MeshStandardMaterial;
  colonialIron: THREE.MeshStandardMaterial;
  awningFabric: THREE.MeshStandardMaterial;
  markings: THREE.MeshStandardMaterial;
  crosswalk: THREE.MeshStandardMaterial;
  yellowMarking: THREE.MeshStandardMaterial;
  pole: THREE.MeshStandardMaterial;
  lamp: THREE.MeshStandardMaterial;
  signGreen: THREE.MeshStandardMaterial;
  signBlue: THREE.MeshStandardMaterial;
  tinacoBlue: THREE.MeshStandardMaterial;
  tinacoBlack: THREE.MeshStandardMaterial;
  acUnit: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  balconyRail: THREE.MeshStandardMaterial;
}

export interface SharedMaterials {
  facades: THREE.MeshStandardMaterial[];
  roof: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  markings: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  trunkPalm: THREE.MeshStandardMaterial;
  leaves: THREE.MeshStandardMaterial;
  frond: THREE.MeshStandardMaterial;
  pole: THREE.MeshStandardMaterial;
  lamp: THREE.MeshStandardMaterial;
  cable: THREE.LineBasicMaterial;
  manhole: THREE.MeshStandardMaterial;
}

export interface StorefrontSignEntry {
  label: string;
  sublabel?: string;
  palette?: string;
}
