import { VEHICLE_LABELS } from "./hudFormatting.ts";

export interface SpeedoRefs {
  elSpeedo: HTMLElement | null;
  elSpeedoVal: HTMLElement | null;
  elSpeedoGear: HTMLElement | null;
  elSpeedoType: HTMLElement | null;
  elSpeedoLights: HTMLElement | null;
}

export function updateSpeedometer(refs: SpeedoRefs, vehicles: any): void {
  if (!refs.elSpeedo) return;
  const driving = Boolean(vehicles && typeof vehicles.isDriving === "function" && vehicles.isDriving());
  if (!driving) {
    refs.elSpeedo.classList.add("hidden");
    return;
  }
  refs.elSpeedo.classList.remove("hidden");
  const av = vehicles.getActiveVehicle ? vehicles.getActiveVehicle() : null;
  if (!av) return;

  if (refs.elSpeedoVal) refs.elSpeedoVal.textContent = String(Math.round(Math.abs(av.speedKmh || 0)));
  if (refs.elSpeedoGear) refs.elSpeedoGear.textContent = String(av.gear || "N");
  if (refs.elSpeedoType) refs.elSpeedoType.textContent = VEHICLE_LABELS[av.type] || av.type || "Vehículo";
  if (refs.elSpeedoLights) {
    const on = Boolean(av.headlightsOn);
    refs.elSpeedoLights.dataset.on = on ? "true" : "false";
    refs.elSpeedoLights.textContent = on ? "Luces: On" : "Luces: Off";
  }
}

export function showHudToast(
  elToast: HTMLElement | null,
  elToastText: HTMLElement | null,
  prevTimer: ReturnType<typeof setTimeout> | null,
  message: string,
  durationMs = 2800
): ReturnType<typeof setTimeout> | null {
  if (!elToast || !elToastText || !message) return prevTimer;
  elToastText.textContent = message;
  elToast.classList.add("visible");
  if (prevTimer) clearTimeout(prevTimer);
  return setTimeout(() => elToast.classList.remove("visible"), durationMs);
}
