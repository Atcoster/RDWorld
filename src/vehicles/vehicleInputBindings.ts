import { isTypingElement } from "./driveProfiles.ts";
import type { VehicleAudioSynth } from "./vehicleAudio.ts";

export interface MouseInputState {
  mouseDriveActive: boolean;
  mouseOrbitActive: boolean;
  mouseNormX: number;
  mouseNormY: number;
  orbitLastX: number;
  orbitLastY: number;
}

export interface InputBindingsHost {
  keys: Record<string, boolean>;
  mouse: MouseInputState;
  audio: VehicleAudioSynth;
  isDriving: () => boolean;
  onClearKeys: () => void;
  onHonk: () => void;
  onToggleHeadlights: () => void;
  onOrbitDrag: (dx: number, dy: number) => void;
  onOrbitStart: () => void;
}

export function attachVehicleInputBindings(host: InputBindingsHost): void {
  if (typeof window === "undefined") return;

  const onKeyDown = (e: KeyboardEvent): void => {
    if (isTypingElement(e.target as Element) || isTypingElement(document.activeElement)) return;
    host.keys[e.code] = true;
    if (!host.isDriving()) return;

    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyH" && !e.repeat) {
      host.onHonk();
    } else if (e.code === "KeyK" && !e.repeat) {
      host.onToggleHeadlights();
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    host.keys[e.code] = false;
  };

  const onBlur = (): void => {
    host.onClearKeys();
    host.mouse.mouseDriveActive = false;
    host.mouse.mouseOrbitActive = false;
    host.audio.muteNow(true);
  };

  const onVisibilityChange = (): void => {
    if (typeof document !== "undefined" && document.hidden) {
      host.audio.muteNow(true);
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  if (typeof document === "undefined") return;
  const dom = document.getElementById("c");
  if (!dom) return;

  dom.addEventListener("pointerdown", (e: PointerEvent) => {
    if (!host.isDriving() || e.target !== dom) return;
    if (isTypingElement(document.activeElement)) return;
    if (e.button === 2) {
      host.mouse.mouseOrbitActive = true;
      host.mouse.orbitLastX = e.clientX;
      host.mouse.orbitLastY = e.clientY;
      host.onOrbitStart();
    }
  });

  window.addEventListener("pointermove", (e: PointerEvent) => {
    if (!host.isDriving()) return;
    if (host.mouse.mouseOrbitActive) {
      const dx = e.clientX - host.mouse.orbitLastX;
      const dy = e.clientY - host.mouse.orbitLastY;
      host.mouse.orbitLastX = e.clientX;
      host.mouse.orbitLastY = e.clientY;
      host.onOrbitDrag(dx, dy);
    }
  });

  window.addEventListener("pointerup", (e: PointerEvent) => {
    if (e.button === 0 || (typeof e.buttons === "number" && (e.buttons & 1) === 0)) {
      host.mouse.mouseDriveActive = false;
    }
    if (e.button === 2 || (typeof e.buttons === "number" && (e.buttons & 2) === 0)) {
      host.mouse.mouseOrbitActive = false;
    }
  });

  window.addEventListener("pointercancel", () => {
    host.mouse.mouseDriveActive = false;
    host.mouse.mouseOrbitActive = false;
  });
}
