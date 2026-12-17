import type { VehicleType } from "../traffic/index.ts";
import type { CamModeConfig, DriveProfile } from "./types.ts";

export const DRIVE_PROFILES: Record<VehicleType, DriveProfile> = {
  taxi: {
    topSpeedKmh: 112, reverseKmh: 30, accel: 11.4, brake: 21.5, drag: 0.24, rollDrag: 1.4,
    steerMax: 0.68, steerSpeed: 6.2, steerReturn: 8.8, grip: 10.2, driftGrip: 3.4,
    pitchScale: 0.018, rollScale: 0.048, leanMoto: false, hornFreqs: [415, 523],
  },
  sedan: {
    topSpeedKmh: 114, reverseKmh: 30, accel: 11.0, brake: 21.0, drag: 0.23, rollDrag: 1.35,
    steerMax: 0.66, steerSpeed: 6.0, steerReturn: 8.5, grip: 10.4, driftGrip: 3.5,
    pitchScale: 0.018, rollScale: 0.045, leanMoto: false, hornFreqs: [425, 535],
  },
  suv: {
    topSpeedKmh: 122, reverseKmh: 28, accel: 10.4, brake: 19.5, drag: 0.26, rollDrag: 1.5,
    steerMax: 0.63, steerSpeed: 5.5, steerReturn: 7.8, grip: 9.2, driftGrip: 3.3,
    pitchScale: 0.022, rollScale: 0.062, leanMoto: false, hornFreqs: [370, 466],
  },
  pickup: {
    topSpeedKmh: 110, reverseKmh: 27, accel: 9.8, brake: 19.0, drag: 0.27, rollDrag: 1.55,
    steerMax: 0.62, steerSpeed: 5.4, steerReturn: 7.6, grip: 8.8, driftGrip: 3.1,
    pitchScale: 0.021, rollScale: 0.058, leanMoto: false, hornFreqs: [349, 440],
  },
  motoconcho: {
    topSpeedKmh: 84, reverseKmh: 14, accel: 14.2, brake: 22.5, drag: 0.28, rollDrag: 1.2,
    steerMax: 0.78, steerSpeed: 7.8, steerReturn: 10.2, grip: 12.2, driftGrip: 5.0,
    pitchScale: 0.026, rollScale: 0.34, leanMoto: true, hornFreqs: [640, 810],
  },
  guagua: {
    topSpeedKmh: 94, reverseKmh: 22, accel: 7.8, brake: 17.5, drag: 0.30, rollDrag: 1.7,
    steerMax: 0.58, steerSpeed: 5.2, steerReturn: 7.0, grip: 8.0, driftGrip: 3.1,
    pitchScale: 0.024, rollScale: 0.072, leanMoto: false, hornFreqs: [293, 370],
  },
  bus: {
    topSpeedKmh: 82, reverseKmh: 18, accel: 5.4, brake: 15.5, drag: 0.34, rollDrag: 1.8,
    steerMax: 0.54, steerSpeed: 4.4, steerReturn: 6.4, grip: 7.4, driftGrip: 3.2,
    pitchScale: 0.018, rollScale: 0.055, leanMoto: false, hornFreqs: [220, 277],
  },
  truck: {
    topSpeedKmh: 88, reverseKmh: 20, accel: 6.2, brake: 16.5, drag: 0.32, rollDrag: 1.75,
    steerMax: 0.56, steerSpeed: 4.7, steerReturn: 6.7, grip: 7.6, driftGrip: 3.0,
    pitchScale: 0.020, rollScale: 0.064, leanMoto: false, hornFreqs: [233, 293],
  },
  police: {
    topSpeedKmh: 134, reverseKmh: 34, accel: 12.8, brake: 23.0, drag: 0.22, rollDrag: 1.3,
    steerMax: 0.68, steerSpeed: 6.5, steerReturn: 9.2, grip: 11.0, driftGrip: 3.6,
    pitchScale: 0.018, rollScale: 0.044, leanMoto: false, hornFreqs: [440, 587],
  },
};

export const DRIVE_CAM_MODES: CamModeConfig[] = [
  { mode: "chase", label: "Persecución" },
  { mode: "far", label: "Amplia" },
  { mode: "hood", label: "Capó" },
  { mode: "cockpit", label: "Cabina 3D" },
];

export const SUMMON_CYCLE: VehicleType[] = ["taxi", "sedan", "suv", "pickup", "motoconcho"];
export const BASE_FOV = 62;
export const INTERACT_MAX_DIST = 7.2;

const CIRCLE_FRACS_1 = [0];
const CIRCLE_FRACS_2 = [-0.26, 0.26];
const CIRCLE_FRACS_3 = [-0.33, 0, 0.33];

export function getCircleFracs(type: VehicleType | string): number[] {
  if (type === "motoconcho") return CIRCLE_FRACS_1;
  if (type === "bus" || type === "truck") return CIRCLE_FRACS_3;
  return CIRCLE_FRACS_2;
}

export function isTypingElement(el: Element | null | undefined): boolean {
  if (!el) return false;
  const tag = (el as HTMLElement).tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean((el as HTMLElement).isContentEditable);
}

export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
