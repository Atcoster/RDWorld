import type { PropType, VesselSpec, VesselType } from "./types.ts";

export const MARITIME_ASSETS: Record<VesselType, string> = {
  cargo_ship: "./assets/maritime/cargo_ship.glb",
  ferry_don_diego: "./assets/maritime/ferry_don_diego.glb",
  yacht_sport: "./assets/maritime/yacht_sport.glb",
  fishing_boat: "./assets/maritime/fishing_boat.glb",
  tugboat: "./assets/maritime/tugboat.glb",
  buoy: "./assets/maritime/buoy.glb",
  speedboat: "./assets/maritime/speedboat.glb",
  sailboat: "./assets/maritime/sailboat.glb",
};

// NOTE: terminal_don_diego.glb belongs strictly to M4 (landmarks.js) and is NEVER loaded here.
export const PROP_ASSETS: Record<PropType, string> = {
  dock_pier: "./assets/props/dock_pier.glb",
  cleat_bollard: "./assets/props/cleat_bollard.glb",
  port_crane: "./assets/props/port_crane.glb",
  terminal_canopy: "./assets/props/terminal_canopy.glb",
};

export const VESSEL_SPECS: Record<VesselType, VesselSpec> = {
  cargo_ship:      { length: 95.8, beam: 17.0, draftY: -0.14, heaveAmp: 0.08, rollAmp: 0.010, pitchAmp: 0.006, cullDist: 2200 },
  ferry_don_diego: { length: 77.1, beam: 16.9, draftY: -0.12, heaveAmp: 0.09, rollAmp: 0.012, pitchAmp: 0.008, cullDist: 2000 },
  tugboat:         { length: 23.6, beam: 8.35, draftY: -0.08, heaveAmp: 0.12, rollAmp: 0.025, pitchAmp: 0.016, cullDist: 1650 },
  yacht_sport:     { length: 18.8, beam: 5.10, draftY: -0.06, heaveAmp: 0.12, rollAmp: 0.028, pitchAmp: 0.018, cullDist: 1450 },
  sailboat:        { length: 13.1, beam: 4.04, draftY: -0.05, heaveAmp: 0.14, rollAmp: 0.036, pitchAmp: 0.020, cullDist: 1450 },
  fishing_boat:    { length: 9.74, beam: 3.08, draftY: -0.04, heaveAmp: 0.16, rollAmp: 0.042, pitchAmp: 0.024, cullDist: 1300 },
  speedboat:       { length: 7.37, beam: 2.48, draftY: -0.04, heaveAmp: 0.15, rollAmp: 0.038, pitchAmp: 0.028, cullDist: 1300 },
  buoy:            { length: 2.24, beam: 2.18, draftY: -0.08, heaveAmp: 0.18, rollAmp: 0.065, pitchAmp: 0.055, cullDist: 1500 },
};

export function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
