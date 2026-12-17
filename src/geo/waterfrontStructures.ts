import { WATERFRONT_STRUCTURES_A } from "./waterfrontStructuresA.ts";
import { WATERFRONT_STRUCTURES_B } from "./waterfrontStructuresB.ts";
import type { ChannelBuoy, MooredVessel, WaterfrontStructure } from "./types.ts";

export const WATERFRONT_STRUCTURES: readonly Readonly<WaterfrontStructure>[] = Object.freeze([
  ...WATERFRONT_STRUCTURES_A,
  ...WATERFRONT_STRUCTURES_B,
]);

export const CHANNEL_BUOYS: readonly Readonly<ChannelBuoy>[] = Object.freeze([
  Object.freeze({ id: "buoy_mouth_w", x: 1865, z: 335, color: "green", beaconPeriod: 2.2 }),
  Object.freeze({ id: "buoy_mouth_e", x: 2055, z: 190, color: "red", beaconPeriod: 2.2 }),
  Object.freeze({ id: "buoy_harbor_w1", x: 1965, z: 40, color: "green", beaconPeriod: 2.6 }),
  Object.freeze({ id: "buoy_harbor_e1", x: 2215, z: -20, color: "red", beaconPeriod: 2.6 }),
  Object.freeze({ id: "buoy_harbor_w2", x: 2028, z: -220, color: "green", beaconPeriod: 2.4 }),
  Object.freeze({ id: "buoy_harbor_e2", x: 2225, z: -225, color: "red", beaconPeriod: 2.4 }),
  Object.freeze({ id: "buoy_mid_w", x: 1988, z: -475, color: "green", beaconPeriod: 2.8 }),
  Object.freeze({ id: "buoy_mid_e", x: 2048, z: -470, color: "red", beaconPeriod: 2.8 }),
  Object.freeze({ id: "buoy_up_w", x: 1935, z: -760, color: "green", beaconPeriod: 2.5 }),
  Object.freeze({ id: "buoy_up_e", x: 2032, z: -765, color: "red", beaconPeriod: 2.5 }),
  Object.freeze({ id: "buoy_flot_w", x: 1900, z: -965, color: "green", beaconPeriod: 3.0 }),
  Object.freeze({ id: "buoy_flot_e", x: 1995, z: -960, color: "red", beaconPeriod: 3.0 }),
]);

export const MOORED_VESSELS: readonly MooredVessel[] = Object.freeze([
  { id: "moored_cargo_north", type: "cargo_ship", x: 1892, z: -926, yaw: 0.358, halfBeam: 9.0 },
  { id: "moored_ferry_dondiego", type: "ferry_don_diego", x: 1938, z: -600, yaw: 0.107, halfBeam: 9.0 },
  { id: "moored_ferry_cruise", type: "ferry_don_diego", x: 1982, z: -405, yaw: 0.365, halfBeam: 9.0 },
  { id: "moored_cargo_capilla", type: "cargo_ship", x: 2022, z: -592, yaw: 0.08, halfBeam: 9.0 },
  { id: "moored_ferry_sans_souci", type: "ferry_don_diego", x: 2414, z: -90, yaw: 0.317, halfBeam: 9.0 },
  { id: "moored_tug_sans_souci", type: "tugboat", x: 2442, z: -4, yaw: 0.317, halfBeam: 4.5 },
  { id: "moored_tug_dondiego", type: "tugboat", x: 1944, z: -505, yaw: 0.18, halfBeam: 4.5 },
  { id: "moored_yacht_1", type: "yacht_sport", x: 2106, z: -858, yaw: -1.458, halfBeam: 2.8 },
  { id: "moored_yacht_2", type: "yacht_sport", x: 2108, z: -834, yaw: -1.458, halfBeam: 2.8 },
  { id: "moored_sailboat_1", type: "sailboat", x: 2110, z: -810, yaw: -1.458, halfBeam: 2.2 },
  { id: "moored_yacht_3", type: "yacht_sport", x: 2112, z: -786, yaw: -1.458, halfBeam: 2.8 },
  { id: "moored_fishing_1", type: "fishing_boat", x: 1945, z: -40, yaw: 0.55, halfBeam: 1.8 },
  { id: "moored_fishing_2", type: "fishing_boat", x: 1956, z: -22, yaw: 0.50, halfBeam: 1.8 },
  { id: "moored_speedboat_1", type: "speedboat", x: 2012, z: -310, yaw: 0.384, halfBeam: 1.5 },
]);
