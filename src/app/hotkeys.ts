import { WALK_SPEED_TIERS } from "../player/index.ts";
import { t } from "../ui/i18n.ts";
import { setAppCameraMode } from "./modeController.ts";
import type { AppRuntime } from "./types.ts";

const SOUND_OFF_SVG = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/>`;
const SOUND_ON_SVG = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>`;

export function isTypingTarget(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null;
  if (!node) return false;
  const tag = node.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || node.isContentEditable;
}

export function handleToggleVehicle(rt: AppRuntime): void {
  if (!rt.vehicles) return;
  const res = rt.vehicles.tryToggleEnterExit();
  if (rt.hud && res && res.message) {
    rt.hud.showToast(res.message);
  }
}

export function handleSummonVehicle(rt: AppRuntime, explicitType?: string): void {
  if (!rt.vehicles || !rt.player) return;
  if (typeof rt.vehicles.abortCarjack === "function") rt.vehicles.abortCarjack();
  const res = rt.vehicles.spawnVehicleNear(rt.player.pos.x, rt.player.pos.z, explicitType);
  if (rt.hud && res && res.message) {
    rt.hud.showToast(res.message);
  }
}

export function handleToggleLabels(rt: AppRuntime): void {
  if (!rt.nav) return;
  const on = rt.nav.toggle();
  if (rt.hud) {
    rt.hud.syncLabelsState(on);
    rt.hud.showToast(on ? "Etiquetas 3D activadas" : "Etiquetas 3D ocultas");
  }
}

export function syncSoundButton(rt: AppRuntime): void {
  const on = Boolean(rt.ambientAudio?.isEnabled());
  const btn = document.getElementById("btn-sound");
  const icon = document.getElementById("btn-sound-icon");
  if (btn) btn.setAttribute("aria-pressed", on ? "true" : "false");
  if (icon) icon.innerHTML = on ? SOUND_ON_SVG : SOUND_OFF_SVG;
}

export function handleToggleSound(rt: AppRuntime, explicit?: boolean): boolean {
  if (!rt.ambientAudio) return false;
  const on = typeof explicit === "boolean" ? rt.ambientAudio.setEnabled(explicit) : rt.ambientAudio.toggle();
  syncSoundButton(rt);
  rt.hud?.showToast(t(on ? "toast.soundOn" : "toast.soundOff"));
  return on;
}

export function handleToggleFirstPerson(rt: AppRuntime, explicit?: boolean): boolean {
  if (!rt.player || typeof rt.player.setFirstPerson !== "function") return false;
  const next = typeof explicit === "boolean" ? rt.player.setFirstPerson(explicit) : rt.player.toggleFirstPerson();
  rt.hud?.showToast(t(next ? "toast.fpOn" : "toast.fpOff"));
  return next;
}

export function handleSetWalkSpeed(rt: AppRuntime, level: number, silent = false): number {
  if (!rt.player || typeof rt.player.setWalkSpeedLevel !== "function") return 2;
  const next = rt.player.setWalkSpeedLevel(level);
  const tier = WALK_SPEED_TIERS[next - 1];
  if (!silent && tier) rt.hud?.showToast(`${t(tier.i18nKey)} · ${tier.speed.toFixed(1)} m/s`);
  return next;
}

export function handleTogglePathAssist(rt: AppRuntime, explicit?: boolean): boolean {
  if (!rt.player || typeof rt.player.setPathAssist !== "function") return false;
  const next = typeof explicit === "boolean" ? rt.player.setPathAssist(explicit) : rt.player.setPathAssist(!rt.player.pathAssist);
  rt.hud?.showToast(t(next ? "toast.assistOn" : "toast.assistOff"));
  return next;
}

export function bindGlobalHotkeys(rt: AppRuntime): void {
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      if (rt.hud && rt.hud.mapOpen) {
        e.preventDefault();
        rt.hud.closeMap();
        return;
      }
      if (rt.hud && rt.hud.studioOpen) {
        e.preventDefault();
        rt.hud.closeStudio();
        return;
      }
      if (rt.landmarkCard && rt.landmarkCard.isOpen()) {
        e.preventDefault();
        rt.landmarkCard.close();
        return;
      }
      if (rt.flight.active) {
        e.preventDefault();
        setAppCameraMode(rt, "walk", false);
        return;
      }
      if (rt.satellite.satelliteMode) {
        e.preventDefault();
        setAppCameraMode(rt, "walk", false);
        return;
      }
      return;
    }

    if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;

    if (e.code === "KeyM" && !e.repeat) {
      e.preventDefault();
      if (rt.hud) rt.hud.toggleMap();
    } else if (e.code === "Tab" && !e.repeat) {
      e.preventDefault();
      if (rt.hud) rt.hud.toggleStudio();
    } else if (e.code === "KeyL" && !e.repeat) {
      e.preventDefault();
      handleToggleLabels(rt);
    } else if (e.code === "KeyT" && !e.repeat) {
      e.preventDefault();
      setAppCameraMode(rt, rt.satellite.satelliteMode ? "walk" : "explore", false);
    } else if (e.code === "KeyG" && !e.repeat) {
      e.preventDefault();
      setAppCameraMode(rt, rt.flight.active ? "walk" : "flight", false);
    } else if (e.code === "KeyC" && !e.repeat) {
      e.preventDefault();
      if (rt.vehicles && rt.vehicles.isDriving()) {
        const res = rt.vehicles.cycleCameraMode();
        if (rt.hud && res) rt.hud.showToast(`Cámara: ${res.label}`);
      } else if (!rt.satellite.satelliteMode && !rt.flight.active && rt.player && typeof rt.player.cycleCameraPreset === "function") {
        const label = rt.player.cycleCameraPreset();
        if (rt.hud && label) rt.hud.showToast(`Cámara: ${label}`);
      }
    } else if (e.code === "KeyR" && !e.repeat) {
      if (rt.satellite.satelliteMode) {
        e.preventDefault();
        rt.satellite.orientNorth();
        if (rt.hud) rt.hud.showToast("Vista orientada al norte");
      } else if (rt.vehicles && rt.vehicles.isDriving() && typeof rt.vehicles.recenterCamera === "function") {
        e.preventDefault();
        rt.vehicles.recenterCamera();
        if (rt.hud) rt.hud.showToast("Cámara centrada");
      }
    } else if ((e.code === "KeyF" || e.code === "KeyE") && !e.repeat) {
      e.preventDefault();
      handleToggleVehicle(rt);
    } else if (e.code === "KeyV" && !e.repeat) {
      e.preventDefault();
      handleSummonVehicle(rt, undefined);
    } else if (e.code === "KeyP" && !e.repeat) {
      if (!rt.satellite.satelliteMode && !rt.flight.active && !rt.vehicles?.isDriving()) {
        e.preventDefault();
        handleToggleFirstPerson(rt);
      }
    } else if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (m && !rt.satellite.satelliteMode && !rt.flight.active && !rt.vehicles?.isDriving()) {
        e.preventDefault();
        handleSetWalkSpeed(rt, Number(m[1]));
      }
    }
  });
}
