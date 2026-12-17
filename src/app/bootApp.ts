import * as THREE from "three";
import { AmbientAudioManager } from "../audio/ambientAudio.ts";
import { buildOzamaBridges } from "../bridges/index.ts";
import { isElevationReady, initElevation, isWaterSurfaceAt } from "../terrain/index.ts";
import { EnvironmentManager, PostProcessPipeline } from "../environment/index.ts";
import { GeoData } from "../geo/index.ts";
import * as GeoSD from "../geo/index.ts";
import * as geoWaterfront from "../geo/index.ts";
import { MaritimeManager } from "../maritime/index.ts";
import { PedestrianManager } from "../pedestrians/index.ts";
import { Player } from "../player/index.ts";
import { Traffic } from "../traffic/index.ts";
import { Hud, NavigationLabels } from "../ui/index.ts";
import { WalkControlsBar } from "../ui/walkControlsBar.ts";
import { VehicleController } from "../vehicles/index.ts";
import { WorldManager } from "../world/index.ts";
import { ensureGroupBoundsTree, initBvhAcceleration } from "../world/bvhSetup.ts";
import { AmbientWildlifeManager } from "../world/ambientWildlife.ts";
import { attachDebugApi } from "./debugApi.ts";
import { bindAppErrorHandlers, failApp, fmtCount, parseBootQueryParams, queryAppDomRefs, setLoadProgress } from "./domRefs.ts";
import { startAppFrameLoop } from "./frameLoop.ts";
import {
  bindGlobalHotkeys, handleSetWalkSpeed, handleSummonVehicle,
  handleToggleFirstPerson, handleToggleLabels, handleTogglePathAssist,
  handleToggleSound, handleToggleVehicle, syncSoundButton,
} from "./hotkeys.ts";
import { GuidedFlightController } from "./guidedFlight.ts";
import { initExperienceControllers, setAppCameraMode } from "./modeController.ts";
import { SatelliteController } from "./satelliteController.ts";
import { fastTravelTo, placePlayerAtWorldPoint, resolveSpawnTarget } from "./spawnTravel.ts";
import { createAppContextMenu } from "./playerPersistence.ts";
import type { AppRuntime } from "./types.ts";

export async function bootApp(): Promise<void> {
  const domRefs = queryAppDomRefs();
  bindAppErrorHandlers(domRefs);
  const query = parseBootQueryParams(location.search);

  domRefs.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: domRefs.canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e: any) {
    failApp(domRefs, "WebGL no disponible en este navegador: " + (e?.message || e));
    throw e;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.35, 6000);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200000, 200000),
    new THREE.MeshStandardMaterial({ color: 0x0b2a2d, roughness: 0.96, metalness: 0.0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -6.0;
  ground.receiveShadow = true;
  ground.userData = { keep: true };
  (ground.material as THREE.MeshStandardMaterial).userData = { keep: true };
  scene.add(ground);

  const geo = new GeoData("./world/santo_domingo/");
  const spawn = resolveSpawnTarget(query.landmark);
  const rt: AppRuntime = {
    domRefs, query, renderer, scene, camera, ground, geo, manifest: null,
    env: null, postProcess: null, world: null, maritime: null, player: null, traffic: null,
    vehicles: null, pedestrians: null, nav: null, hud: null,
    satellite: null as unknown as SatelliteController,
    flight: new GuidedFlightController(),
    experienceBar: null,
    landmarkCard: null,
    walkBar: null,
    wildlife: null,
    ambientAudio: null,
    cameraMode: "walk",
    spawn,
    started: false, bootStartMs: performance.now(), initialDrivePending: query.drive,
    pendingSnap: null, lastLandmarkNight: -1,
  };
  let ctxMenu: ReturnType<typeof createAppContextMenu> | null = null;
  rt.satellite = new SatelliteController({
    camera, getPlayer: () => rt.player, getHud: () => rt.hud,
    onRightClickContext: (x, z, cx, cy) => ctxMenu?.open({ x, z, clientX: cx, clientY: cy }),
  });

  try {
    setLoadProgress(domRefs, 10, "Descargando cartografía de Santo Domingo...");
    rt.manifest = await geo.init();
    const c = rt.manifest.counts || {};
    if (domRefs.loadstats) {
      domRefs.loadstats.textContent =
        `${fmtCount(c.nodes_in_bbox)} nodos · ${fmtCount(c.roads)} vías · ${fmtCount(c.buildings)} edificios · ${fmtCount(c.poi_nodes)} POIs`;
    }
    setLoadProgress(domRefs, 26, "Preparando relieve DEM 1:1 y atmósfera caribeña...");
    await initElevation("./world/santo_domingo/elevation.bin");
    if (rt.spawn.id === "saved_position" && isElevationReady() && isWaterSurfaceAt(rt.spawn.x, rt.spawn.z, 0.25)) {
      rt.spawn = resolveSpawnTarget("catedral_primada");
    }

    rt.env = new EnvironmentManager(scene, renderer);
    if (query.time !== null && Number.isFinite(parseFloat(query.time))) rt.env.setTimeOfDay(parseFloat(query.time));
    if (query.weather) rt.env.setWeather(query.weather.trim().toLowerCase());
    rt.postProcess = new PostProcessPipeline(renderer, scene, camera);

    initBvhAcceleration();
    rt.world = new WorldManager(scene, geo);
    rt.world.addExtraWalkSurface(ensureGroupBoundsTree(buildOzamaBridges(scene)));
    let maritimeReady: Promise<void> | null = null;
    try {
      rt.maritime = new MaritimeManager(scene, { geoWaterfront: geoWaterfront as any });
      maritimeReady = rt.maritime.init().catch((err: unknown) => console.warn("[RepDomWorld] MaritimeManager init error:", err));
    } catch (err) {
      console.warn("[RepDomWorld] MaritimeManager construction error:", err);
    }

    rt.player = new Player(scene, rt.world);
    rt.player.onRightClickContext = (x, z, cx, cy) => ctxMenu?.open({ x, z, clientX: cx, clientY: cy });
    if (typeof rt.player.setCamera === "function") rt.player.setCamera(camera);
    rt.player.teleport(spawn.x, spawn.z, spawn.facing);
    rt.pendingSnap = { x: spawn.x, z: spawn.z, facing: spawn.facing, snapToRoad: spawn.snapToRoad, tries: 0 };

    rt.world.update(rt.player.pos.x, rt.player.pos.z);
    rt.world.pump();
    rt.env.update(0.016, rt.player.pos.x, rt.player.pos.z);

    rt.traffic = new Traffic(scene, rt.world);
    rt.pedestrians = new PedestrianManager(scene, rt.world);
    rt.vehicles = new VehicleController(scene, rt.world, rt.traffic, rt.player, rt.pedestrians);
    rt.pedestrians.setTraffic(rt.traffic);
    if (typeof rt.traffic.setHornCallback === "function") {
      rt.traffic.setHornCallback((x: number, z: number, intensity: number) => rt.vehicles.playWorldHorn(x, z, intensity));
    }
    rt.vehicles.setIncidentCallback((inc: any) => {
      const tRes = typeof rt.traffic.reportIncident === "function" ? rt.traffic.reportIncident(inc) : null;
      const pRes = typeof rt.pedestrians.reportIncident === "function" ? rt.pedestrians.reportIncident(inc) : null;
      if ((tRes?.alerted || pRes?.alerted) && rt.hud) rt.hud.showToast("Alerta Policial · Patrulla en camino");
    });

    rt.nav = new NavigationLabels(domRefs.navLabelsEl, rt.world, {
      landmarks: GeoSD.LANDMARKS,
      onSelectLandmark: (lm) => {
        if (rt.landmarkCard?.open(lm)) {
          if (rt.satellite.satelliteMode) {
            const wx = lm.world?.x ?? lm.x ?? 0;
            const wz = lm.world?.z ?? lm.z ?? 0;
            rt.satellite.flyTo(wx, wz, { alt: Math.min(rt.satellite.satTargetAlt, 165) });
          }
        } else {
          fastTravelTo(rt, lm);
        }
      },
      onSelectPOI: (poi, dist) => { if (rt.hud) rt.hud.showToast(`${poi.name} · ${Math.round(dist)} m`); },
    });

    rt.hud = new Hud({
      world: rt.world, player: rt.player, manifest: rt.manifest, env: rt.env, traffic: rt.traffic,
      vehicles: rt.vehicles, pedestrians: rt.pedestrians, nav: rt.nav, renderer, geoSantoDomingo: GeoSD,
      onFastTravel: (dest) => fastTravelTo(rt, dest),
      onSummonVehicle: (type) => handleSummonVehicle(rt, type),
      onToggleVehicle: () => handleToggleVehicle(rt),
      onToggleLabels: () => handleToggleLabels(rt),
      onToggleSatellite: () => setAppCameraMode(rt, rt.satellite.satelliteMode ? "walk" : "explore", false),
      onMapRightClick: (t) => ctxMenu?.open({ ...t, fromMapModal: true }),
      onWaypointChange: (wp) => {
        if (!rt.player) return;
        if (wp && typeof rt.player.setWaypoint === "function") rt.player.setWaypoint(wp.x, wp.z);
        else if (!wp && typeof rt.player.clearWaypoint === "function") rt.player.clearWaypoint();
      },
    });
    initExperienceControllers(rt);
    ctxMenu = createAppContextMenu(
      rt,
      (x, z) => placePlayerAtWorldPoint(rt, x, z, { switchToWalk: true }),
      () => setAppCameraMode(rt, "explore", true)
    );
    rt.wildlife = new AmbientWildlifeManager(scene);
    rt.ambientAudio = new AmbientAudioManager();
    rt.walkBar = new WalkControlsBar({
      onToggleFirstPerson: () => handleToggleFirstPerson(rt),
      onSelectSpeed: (lvl) => handleSetWalkSpeed(rt, lvl),
      onTogglePathAssist: () => handleTogglePathAssist(rt),
    });
    document.getElementById("btn-sound")?.addEventListener("click", () => handleToggleSound(rt));
    syncSoundButton(rt);
    rt.hud.syncLabelsState(rt.nav.isEnabled());
    rt.hud.syncSatelliteState(rt.satellite.satelliteMode);

    rt.satellite.bindMouseControls(domRefs.canvas);
    bindGlobalHotkeys(rt);
    if (query.satellite) setAppCameraMode(rt, "explore", true);

    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      rt.postProcess?.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
    });

    attachDebugApi(rt);

    setTimeout(() => { if (!rt.started) failApp(domRefs, "No se cargó ningún sector del mapa. Inicia el servidor local con `python serve.py` o `jugar.bat`."); }, 30000);
    if (query.autotest) {
      setTimeout(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" })), 2600);
      setTimeout(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" })), 6500);
    }

    if (maritimeReady) await maritimeReady;
    startAppFrameLoop(rt);
  } catch (e) {
    failApp(domRefs, e);
  }
}
