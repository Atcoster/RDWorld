export interface BridgeDeckSpec {
  id: string;
  name: string;
  style: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWid: number;
  roadHalfWid: number;
  walkWidth: number;
  deckY: number;
  rampMeters: number;
  archSpan: boolean;
}

export interface EnrichedBridgeSpec extends BridgeDeckSpec {
  cx: number;
  cz: number;
  len: number;
  halfLen: number;
  ux: number;
  uz: number;
  rx: number;
  rz: number;
  yaw: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OverpassSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ux: number;
  uz: number;
  rx: number;
  rz: number;
  len: number;
  cumStart: number;
}

export interface OverpassSpec {
  id: string;
  name: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  pts: ReadonlyArray<readonly [number, number]>;
  segs: readonly OverpassSeg[];
  len: number;
  ux: number;
  uz: number;
  rx: number;
  rz: number;
  halfWid: number;
  deckHeightAboveGround: number;
  rampMeters: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GroundPose {
  y: number;
  pitch: number;
  roll: number;
}
