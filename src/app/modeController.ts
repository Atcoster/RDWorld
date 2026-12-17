import * as GeoSD from "../geo/index.ts";
import { ExperienceBarController, type AppCameraMode } from "../ui/experienceBar.ts";
import { t } from "../ui/i18n.ts";
import { LandmarkCardController } from "../ui/landmarkCard.ts";
import { fastTravelTo } from "./spawnTravel.ts";
import type { AppRuntime } from "./types.ts";

export function setAppCameraMode(
  rt: AppRuntime,
  mode: AppCameraMode,
  silent = false
): AppCameraMode {
  if (mode === "flight") {
    if (rt.hud?.mapOpen) rt.hud.closeMap();
    if (rt.hud?.studioOpen) rt.hud.closeStudio();
    rt.satellite.setView(false, true);
    if (rt.player && typeof rt.player.setTopDownMode === "function") {
      rt.player.setTopDownMode(true);
    }
    rt.flight.start(0);
    rt.cameraMode = "flight";
    rt.experienceBar?.syncMode("flight");
    rt.experienceBar?.updateFlightUi(rt.flight.getState());
    rt.hud?.syncFlightState?.(true);
    if (!silent) rt.hud?.showToast(t("toast.flight"));
    return "flight";
  }

  if (rt.flight.active) {
    rt.flight.stop();
    rt.hud?.syncFlightState?.(false);
  }

  if (mode === "explore") {
    rt.satellite.setView(true, true);
    rt.cameraMode = "explore";
    rt.experienceBar?.syncMode("explore");
    if (!silent) rt.hud?.showToast(t("toast.explore"));
    return "explore";
  }

  rt.satellite.setView(false, true);
  if (rt.player && typeof rt.player.setTopDownMode === "function") {
    rt.player.setTopDownMode(false);
  }
  rt.cameraMode = "walk";
  rt.experienceBar?.syncMode("walk");
  if (!silent) rt.hud?.showToast(t("toast.walk"));
  return "walk";
}

export function initExperienceControllers(rt: AppRuntime): void {
  rt.landmarkCard = new LandmarkCardController({
    landmarks: GeoSD.LANDMARKS,
    getNeighborhoodAt: (x, z) => GeoSD.getNeighborhoodAt(x, z),
    worldToLatLon: (x, z) => GeoSD.worldToLatLon(x, z),
    onWalkHere: (lm) => {
      setAppCameraMode(rt, "walk", true);
      fastTravelTo(rt, lm);
    },
    onExploreHere: (lm) => {
      setAppCameraMode(rt, "explore", true);
      const wx = lm.world?.x ?? lm.x ?? 0;
      const wz = lm.world?.z ?? lm.z ?? 0;
      rt.satellite.flyTo(wx, wz, { alt: 145, pitch: 0.72 });
    },
    onCycleFly: (lm) => {
      if (!rt.satellite.satelliteMode) return;
      const wx = lm.world?.x ?? lm.x ?? 0;
      const wz = lm.world?.z ?? lm.z ?? 0;
      rt.satellite.flyTo(wx, wz, { alt: Math.min(rt.satellite.satTargetAlt, 165) });
    },
  });

  rt.experienceBar = new ExperienceBarController({
    onSelectMode: (mode) => setAppCameraMode(rt, mode, false),
    onOrientNorth: () => {
      rt.satellite.orientNorth();
      rt.hud?.showToast(t("toast.north"));
    },
    onZoomIn: () => rt.satellite.zoomBy(0.72),
    onZoomOut: () => rt.satellite.zoomBy(1.38),
    onResetExplore: () => {
      rt.satellite.resetView();
      rt.hud?.showToast(t("toast.reset"));
    },
    onFlightPrev: () => {
      rt.flight.prevStop();
      rt.experienceBar?.updateFlightUi(rt.flight.getState());
    },
    onFlightTogglePause: () => {
      rt.flight.togglePause();
      rt.experienceBar?.updateFlightUi(rt.flight.getState());
    },
    onFlightNext: () => {
      rt.flight.nextStop();
      rt.experienceBar?.updateFlightUi(rt.flight.getState());
    },
    onFlightSeek: (sec) => {
      rt.flight.seek(sec);
      rt.experienceBar?.updateFlightUi(rt.flight.getState());
    },
    onFlightEnd: () => setAppCameraMode(rt, "walk", false),
    onLanguageChanged: () => {
      rt.landmarkCard?.refreshLanguage();
      rt.hud?.refreshLanguage?.();
      if (rt.flight.active) rt.experienceBar?.updateFlightUi(rt.flight.getState());
    },
  });

  rt.experienceBar.syncMode(rt.cameraMode);
}
