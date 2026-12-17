import * as THREE from "three";
import { NightLightPool } from "../environment/nightLightPool.ts";
import { resolveWalkSpeed } from "../player/index.ts";
import { updateFoliageUniforms } from "../world/index.ts";
import { setLoadProgress } from "./domRefs.ts";
import { handleSummonVehicle } from "./hotkeys.ts";
import { attachAutoSaveLifecycle, savePlayerPosition } from "./playerPersistence.ts";
import { trySettlePendingSnap } from "./spawnTravel.ts";
import type { AppRuntime } from "./types.ts";

export function startAppFrameLoop(rt: AppRuntime): void {
  const clock = new THREE.Clock();
  const minInitialTiles = 4;
  const nightLights = new NightLightPool(rt.scene);
  let lastSaveMs = 0, lastSavedX = NaN, lastSavedZ = NaN, lastSavedFacing = NaN;
  attachAutoSaveLifecycle(() => rt.player, () => rt.started);

  rt.renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, clock.getDelta());
    const now = performance.now();
    const envState = rt.env.getState();

    if (!rt.started) {
      const pct = 28 + Math.min(68, (rt.world.loaded / minInitialTiles) * 68);
      setLoadProgress(
        rt.domRefs,
        pct,
        `Cargando sectores de ${rt.spawn.name}... (${rt.world.loaded}/${minInitialTiles})`
      );
      const elapsed = now - rt.bootStartMs;
      if (rt.world.loaded >= minInitialTiles || (rt.world.loaded > 0 && elapsed > 3500)) {
        rt.started = true;
        setLoadProgress(rt.domRefs, 100, "Santo Domingo listo");
        if (rt.domRefs.loadingEl) rt.domRefs.loadingEl.classList.add("hidden");
        rt.hud.show();
      }
    }

    const aerialCamera = rt.flight.active || rt.satellite.satelliteMode;
    if (rt.vehicles.isDriving()) {
      rt.vehicles.update(dt, envState);
      rt.player.update(dt);
    } else if (typeof rt.vehicles.isCarjacking === "function" && rt.vehicles.isCarjacking()) {
      rt.vehicles.update(dt, envState);
    } else {
      if (!aerialCamera) {
        rt.player.update(dt);
        if (rt.started && rt.traffic) {
          const [nx, nz] = rt.traffic.pushOutOf(rt.player.pos.x, rt.player.pos.z, rt.player.radius);
          rt.player.pos.x = nx;
          rt.player.pos.z = nz;
        }
      }
      rt.vehicles.update(dt, envState);
    }

    const px = rt.player.pos.x;
    const pz = rt.player.pos.z;
    const stream = rt.flight.active ? rt.flight.getStreamAnchor() : rt.satellite.getStreamAnchor(px, pz);
    rt.world.update(stream.x, stream.z, {
      satelliteMode: aerialCamera,
      camY: rt.camera.position.y,
    });
    rt.world.pump();

    if (rt.pendingSnap) {
      trySettlePendingSnap(rt);
    }

    if (rt.initialDrivePending && rt.started && !rt.pendingSnap) {
      const spawnKey = rt.world.key(Math.floor(px / rt.world.ts), Math.floor(pz / rt.world.ts));
      if (rt.world.tiles.has(spawnKey)) {
        rt.initialDrivePending = false;
        handleSummonVehicle(rt, "taxi");
      }
    }

    rt.env.update(dt, px, pz);
    if (aerialCamera && rt.scene.fog) {
      const fog = rt.scene.fog as THREE.Fog;
      const alt = rt.flight.active ? rt.flight.curAlt : rt.satellite.satAlt;
      fog.near = Math.max(fog.near, alt * 1.8);
      fog.far = Math.max(fog.far, alt * 4.5 + 1100);
    }
    rt.ground.position.x = stream.x;
    rt.ground.position.z = stream.z;

    const nextEnv = rt.env.getState();
    const lightInfo = rt.env.getLightingInfo();
    nightLights.update(lightInfo.nightFactor, aerialCamera ? stream.x : px, aerialCamera ? stream.z : pz, rt.world);
    updateFoliageUniforms(
      lightInfo.elapsed,
      lightInfo.windSpeed,
      lightInfo.sunDir,
      lightInfo.sunColor
    );
    if (rt.maritime) {
      rt.maritime.update(dt, px, pz, nextEnv);
    }
    if (rt.wildlife) {
      rt.wildlife.update(dt, px, pz, nextEnv);
    }
    if (rt.ambientAudio) {
      rt.ambientAudio.update(dt, aerialCamera ? stream.x : px, aerialCamera ? stream.z : pz, nextEnv, rt.world);
    }

    const nightTarget = nextEnv.isNight ? 1 : 0;
    if (rt.world.landmarks && nightTarget !== rt.lastLandmarkNight) {
      rt.lastLandmarkNight = nightTarget;
      rt.world.landmarks.setNightMode(nightTarget);
    }

    const pedList = typeof rt.pedestrians.getActivePeds === "function" ? rt.pedestrians.getActivePeds() : null;
    rt.traffic.update(dt, px, pz, nextEnv, pedList);
    const vehicleList = rt.traffic.getVehicles();
    if (rt.vehicles.isDriving()) {
      const av = rt.vehicles.getActiveVehicle();
      if (av) {
        vehicleList.push({
          id: -1,
          type: av.type,
          x: av.x,
          z: av.z,
          yaw: av.yaw,
          speed: (av.speedKmh || 0) / 3.6,
          radius: 2.5,
          isParked: false,
        });
      }
    }
    rt.pedestrians.update(dt, px, pz, nextEnv, vehicleList, {
      satelliteMode: aerialCamera,
      camY: rt.camera.position.y,
    });

    if (rt.flight.active) {
      rt.flight.update(rt.camera, dt);
      rt.experienceBar?.updateFlightUi(rt.flight.getState());
    } else if (rt.satellite.satelliteMode) {
      rt.satellite.updateCamera(rt.camera, rt.player, rt.vehicles, dt);
      rt.experienceBar?.updateCompass(rt.satellite.orbitYaw);
    } else {
      if (rt.camera.up.y < 0.99) rt.camera.up.set(0, 1, 0);
      if (rt.vehicles.isDriving()) {
        rt.vehicles.cameraPlacement(rt.camera, dt);
      } else {
        rt.player.cameraPlacement(rt.camera, dt);
      }
    }

    if (rt.started) {
      if (rt.player && now - lastSaveMs >= 2000) {
        const dxS = px - lastSavedX, dzS = pz - lastSavedZ, dF = Math.abs(rt.player.facing - lastSavedFacing);
        if (!Number.isFinite(lastSavedX) || Math.hypot(dxS, dzS) > 0.5 || dF > 0.15) {
          savePlayerPosition(px, pz, rt.player.facing);
          lastSavedX = px; lastSavedZ = pz; lastSavedFacing = rt.player.facing; lastSaveMs = now;
        }
      }
      rt.nav.update(rt.camera, aerialCamera ? stream.x : px, aerialCamera ? stream.z : pz, now);
      rt.hud.tick(now, dt);
      if (rt.walkBar) {
        const jacking = typeof rt.vehicles.isCarjacking === "function" && rt.vehicles.isCarjacking();
        const walkVisible = !aerialCamera && !rt.vehicles.isDriving() && !jacking;
        const boost = Boolean(rt.player.keys?.ShiftLeft || rt.player.keys?.ShiftRight || rt.player._sprintToggle);
        const { effectiveTier } = resolveWalkSpeed(rt.player.walkSpeedLevel, boost);
        rt.walkBar.sync({
          visible: walkVisible,
          firstPerson: Boolean(rt.player.firstPerson),
          speedLevel: rt.player.walkSpeedLevel,
          effectiveTier,
          pathAssist: Boolean(rt.player.pathAssist),
        });
      }
    }

    if (rt.postProcess && rt.postProcess.enabled) {
      rt.postProcess.update({
        sunDir: lightInfo.sunDir,
        sunColor: lightInfo.sunColor,
        nightFactor: lightInfo.nightFactor,
        overcast: lightInfo.overcast,
        wetness: lightInfo.wetness,
        isSatellite: aerialCamera,
      });
      rt.postProcess.render();
    } else {
      rt.renderer.render(rt.scene, rt.camera);
    }
  });
}
