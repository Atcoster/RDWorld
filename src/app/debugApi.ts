import * as GeoSD from "../geo/index.ts";
import * as geoWaterfront from "../geo/index.ts";
import { WATER_Y, getTerrainY, getSurfaceY, getBridgeDeckY, isWaterSurfaceAt } from "../terrain/index.ts";
import { getSatelliteProvider, setSatelliteProvider, type SatelliteProvider } from "../world/satelliteImagery.ts";
import { setLang, type AppLang } from "../ui/i18n.ts";
import type { AppCameraMode } from "../ui/experienceBar.ts";
import { setAppCameraMode } from "./modeController.ts";
import { handleSetWalkSpeed, handleToggleFirstPerson, handleTogglePathAssist, handleToggleSound } from "./hotkeys.ts";
import { fastTravelTo } from "./spawnTravel.ts";
import type { AppRuntime } from "./types.ts";

export function attachDebugApi(rt: AppRuntime): void {
  rt.vehicles?.setRenderer?.(rt.renderer);
  (window as any).__rdw = {
    scene: rt.scene,
    camera: rt.camera,
    renderer: rt.renderer,
    geo: rt.geo,
    manifest: rt.manifest,
    geoSD: GeoSD,
    world: rt.world,
    env: rt.env,
    postProcess: rt.postProcess,
    maritime: rt.maritime,
    geoWaterfront,
    elevation: { WATER_Y, getTerrainY, getSurfaceY, getBridgeDeckY, isWaterSurfaceAt },
    player: rt.player,
    traffic: rt.traffic,
    vehicles: rt.vehicles,
    pedestrians: rt.pedestrians,
    nav: rt.nav,
    hud: rt.hud,
    fastTravelTo: (target: any) => fastTravelTo(rt, target),
    toggleSatelliteView: () => setAppCameraMode(rt, rt.satellite.satelliteMode ? "walk" : "explore", false),
    setSatelliteView: (enabled: boolean, silent = false) => setAppCameraMode(rt, enabled ? "explore" : "walk", silent),
    setCameraMode: (mode: AppCameraMode, silent = false) => setAppCameraMode(rt, mode, silent),
    startGuidedFlight: () => setAppCameraMode(rt, "flight", false),
    stopGuidedFlight: () => setAppCameraMode(rt, "walk", false),
    openLandmarkCard: (id: string) => rt.landmarkCard ? rt.landmarkCard.open(id) : false,
    closeLandmarkCard: () => rt.landmarkCard?.close(),
    setLanguage: (lang: AppLang) => {
      const next = setLang(lang);
      rt.experienceBar?.refreshLanguage();
      rt.landmarkCard?.refreshLanguage();
      rt.walkBar?.refreshLanguage();
      rt.hud?.refreshLanguage?.();
      return next;
    },
    setFirstPerson: (enabled?: boolean) => handleToggleFirstPerson(rt, enabled),
    setWalkSpeedLevel: (level: number) => handleSetWalkSpeed(rt, level, false),
    setPathAssist: (enabled?: boolean) => handleTogglePathAssist(rt, enabled),
    toggleSound: (enabled?: boolean) => handleToggleSound(rt, enabled),
    cycleCamera() {
      if (rt.vehicles && rt.vehicles.isDriving()) return rt.vehicles.cycleCameraMode();
      if (!rt.satellite.satelliteMode && rt.player && typeof rt.player.cycleCameraPreset === "function") {
        return { mode: "walk", label: rt.player.cycleCameraPreset() };
      }
      return null;
    },
    setDriveCameraMode(mode: string) {
      return rt.vehicles?.setCameraMode ? rt.vehicles.setCameraMode(mode) : null;
    },
    setWaypoint(x: number, z: number, name = "Destino GPS") {
      return rt.hud ? rt.hud.setWaypoint({ x, z, name }) : null;
    },
    clearWaypoint() {
      if (rt.hud) rt.hud.clearWaypoint();
    },
    setSatelliteAltitude(alt: number) {
      return rt.satellite.setAltitude(alt);
    },
    getSatelliteProvider: () => getSatelliteProvider(),
    setSatelliteProvider: (p: SatelliteProvider) => setSatelliteProvider(p),
    getStats() {
      const p = rt.player.pos;
      const ll = GeoSD.worldToLatLon(p.x, p.z);
      const nb = GeoSD.getNeighborhoodAt(p.x, p.z);
      const envSt = rt.env.getState();
      return {
        pos: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) },
        latLon: { lat: +ll.lat.toFixed(6), lon: +ll.lon.toFixed(6) },
        neighborhood: nb ? nb.name : "",
        street: rt.hud.street || rt.world.nearestStreetName(p.x, p.z, 90) || "",
        fps: rt.hud._fps,
        tilesLoaded: rt.world.tiles.size,
        worldStats: typeof rt.world.getDebugStats === "function" ? rt.world.getDebugStats() : null,
        landmarksLoaded: rt.world.landmarks ? rt.world.landmarks.getLoadedCount() : 0,
        maritime: rt.maritime && typeof rt.maritime.getDebugStats === "function" ? rt.maritime.getDebugStats() : null,
        trafficCount: rt.traffic.getCount(),
        trafficStats: typeof rt.traffic.getDebugStats === "function" ? rt.traffic.getDebugStats() : null,
        pedestrianCount: rt.pedestrians.getCount(),
        pedStats: typeof rt.pedestrians.getDebugStats === "function" ? rt.pedestrians.getDebugStats() : null,
        fleeingPedestrians: typeof rt.pedestrians.getFleeingCount === "function" ? rt.pedestrians.getFleeingCount() : 0,
        driving: rt.vehicles.isDriving(),
        cameraMode: rt.flight.active ? "flight" : rt.satellite.satelliteMode ? "satellite" : rt.player.firstPerson ? "first_person" : "third_person",
        firstPerson: Boolean(rt.player.firstPerson),
        walkSpeedLevel: rt.player.walkSpeedLevel,
        pathAssist: Boolean(rt.player.pathAssist),
        soundEnabled: Boolean(rt.ambientAudio?.isEnabled()),
        soundMix: rt.ambientAudio ? rt.ambientAudio.getMixWeights() : null,
        wildlife: rt.wildlife ? rt.wildlife.getDebugStats() : null,
        satelliteAlt: +rt.satellite.satAlt.toFixed(1),
        carjacking: typeof rt.vehicles.getJackingState === "function" ? rt.vehicles.getJackingState() : null,
        activeVehicle: rt.vehicles.getActiveVehicle(),
        moveTarget: typeof rt.player.getMoveTarget === "function" ? rt.player.getMoveTarget() : null,
        env: envSt,
        drawCalls: rt.renderer.info.render.calls,
        triangles: rt.renderer.info.render.triangles,
        postProcess: rt.postProcess ? rt.postProcess.getStats() : null,
        navLabelsVisible: rt.nav.getVisibleCount(),
      };
    },
  };
}
