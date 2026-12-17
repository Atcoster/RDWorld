import * as THREE from "three";
import { getVehicleGroundPose } from "../terrain/index.ts";
import type { OccupantSystem } from "./occupantSystem.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { createSignalOrbMesh, renderTrafficSignalOrbs } from "./signalSystem.ts";
import type { EnvStateLike, OccupantCounters, ParkedVehicle, TrafficCar, VehicleType, WorldLike } from "./types.ts";
import { createTrafficHeadlightPoolTexture, pushCarLightEffects, type LightCounts } from "./vehicleLightEffects.ts";
import type { VehicleTypePool } from "./vehiclePool.ts";

export class TrafficRenderer {
  headGlowMesh: THREE.InstancedMesh;
  tailGlowMesh: THREE.InstancedMesh;
  beamMesh: THREE.InstancedMesh;
  sigOrbMesh: THREE.InstancedMesh;
  blinkerMesh: THREE.InstancedMesh;
  policeLightbarMesh: THREE.InstancedMesh;
  dummy = new THREE.Object3D();
  private carMat = new THREE.Matrix4();
  private localObj = new THREE.Object3D();
  private tmpMat = new THREE.Matrix4();
  private col = new THREE.Color();

  constructor(group: THREE.Group, maxGlows: number) {
    this.dummy.rotation.order = "YXZ";

    this.headGlowMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.28, 0.13, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfff3cc, transparent: true, opacity: 0.92 }),
      maxGlows
    );
    this.headGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.headGlowMesh.frustumCulled = false;
    this.headGlowMesh.count = 0;
    group.add(this.headGlowMesh);

    this.tailGlowMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.30, 0.13, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff241c, transparent: true, opacity: 0.94 }),
      maxGlows
    );
    this.tailGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tailGlowMesh.frustumCulled = false;
    this.tailGlowMesh.count = 0;
    group.add(this.tailGlowMesh);

    const beamGeo = new THREE.PlaneGeometry(3.4, 9.5);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0.09, 5.8);
    this.beamMesh = new THREE.InstancedMesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        map: createTrafficHeadlightPoolTexture(),
        color: 0xfff0c2,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      48
    );
    this.beamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.beamMesh.frustumCulled = false;
    this.beamMesh.count = 0;
    group.add(this.beamMesh);

    this.sigOrbMesh = createSignalOrbMesh(group, this.col);

    this.blinkerMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.15, 0.09, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.96 }),
      200
    );
    this.blinkerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.blinkerMesh.frustumCulled = false;
    this.blinkerMesh.count = 0;
    group.add(this.blinkerMesh);

    this.policeLightbarMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.30, 0.075, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      32
    );
    this.policeLightbarMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.policeLightbarMesh.frustumCulled = false;
    this.policeLightbarMesh.count = 0;
    for (let i = 0; i < 32; i++) {
      this.policeLightbarMesh.setColorAt(i, this.col.setHex(i % 2 === 0 ? 0xff1e24 : 0x1e6eff));
    }
    group.add(this.policeLightbarMesh);
  }

  renderEmpty(pools: Map<VehicleType, VehicleTypePool>, occupants: OccupantSystem): void {
    for (const pool of pools.values()) {
      pool.beginFrame();
      pool.endFrame();
    }
    this.headGlowMesh.count = 0;
    this.tailGlowMesh.count = 0;
    this.beamMesh.count = 0;
    this.sigOrbMesh.count = 0;
    this.blinkerMesh.count = 0;
    this.policeLightbarMesh.count = 0;
    occupants.clear();
  }

  renderAll(
    pools: Map<VehicleType, VehicleTypePool>,
    occupants: OccupantSystem,
    cars: TrafficCar[],
    parked: ParkedVehicle[],
    world: WorldLike | null | undefined,
    graph: RoadGraph,
    simTime: number,
    px: number,
    pz: number,
    envState: EnvStateLike | null | undefined
  ): void {
    for (const pool of pools.values()) pool.beginFrame();
    const isNight = Boolean(envState && envState.isNight);
    const isRain = Boolean(envState && (envState.weather === "rain" || envState.weather === "storm"));
    const lightsOn = isNight || isRain;

    const dummy = this.dummy;
    const carMat = this.carMat;
    const col = this.col;
    const maxGlows = this.headGlowMesh.instanceMatrix.count;
    const counts: LightCounts = { head: 0, tail: 0, beam: 0, blinker: 0, lightbar: 0 };
    const occState: OccupantCounters = { carCount: 0, carArmCount: 0, motoCount: 0, motoArmCount: 0, motoLegCount: 0 };

    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const pool = pools.get(c.type);
      if (!pool) continue;
      const wb = Math.max(1.5, c.spec.length * 0.64);
      const tw = Math.max(0.7, (c.spec.halfWidth || 0.9) * 1.75);
      const pose = getVehicleGroundPose(c.wx, c.wz, c.yaw, wb, tw, Number.isFinite(c.wy) ? c.wy : undefined);
      c.wy = pose.y;
      dummy.rotation.order = "YXZ";
      dummy.position.set(c.wx, pose.y + 0.095, c.wz);
      dummy.rotation.set(pose.pitch, c.yaw, pose.roll);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      carMat.copy(dummy.matrix);
      pool.pushInstance(carMat, col.setHex(c.colorHex));

      const distSq = (c.wx - px) ** 2 + (c.wz - pz) ** 2;
      occupants.pushVehicleOccupants(c, carMat, distSq, occState);
      pushCarLightEffects(
        c, distSq, isNight, lightsOn, simTime, maxGlows, carMat,
        this.localObj, this.tmpMat, col,
        this.headGlowMesh, this.tailGlowMesh, this.beamMesh, this.blinkerMesh, this.policeLightbarMesh, counts
      );
    }

    for (let i = 0; i < parked.length; i++) {
      const p = parked[i];
      const pool = pools.get(p.type);
      if (!pool) continue;
      const pLen = p.spec ? p.spec.length : 4.2;
      const pHw = p.spec ? (p.spec.halfWidth || 0.9) : 0.9;
      const pose = getVehicleGroundPose(
        p.wx, p.wz, p.yaw, Math.max(1.6, pLen * 0.64), Math.max(0.7, pHw * 1.75), Number.isFinite(p.wy) ? p.wy : undefined
      );
      p.wy = pose.y;
      dummy.rotation.order = "YXZ";
      dummy.position.set(p.wx, pose.y + 0.092, p.wz);
      dummy.rotation.set(pose.pitch, p.yaw, pose.roll);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pool.pushInstance(dummy.matrix, col.setHex(p.colorHex));
    }

    for (const pool of pools.values()) pool.endFrame();
    occupants.flush(occState);
    this.headGlowMesh.count = counts.head;
    this.headGlowMesh.instanceMatrix.needsUpdate = true;
    this.tailGlowMesh.count = counts.tail;
    this.tailGlowMesh.instanceMatrix.needsUpdate = true;
    this.beamMesh.count = counts.beam;
    this.beamMesh.instanceMatrix.needsUpdate = true;
    this.blinkerMesh.count = counts.blinker;
    this.blinkerMesh.instanceMatrix.needsUpdate = true;
    this.policeLightbarMesh.count = counts.lightbar;
    this.policeLightbarMesh.instanceMatrix.needsUpdate = true;
    if (this.policeLightbarMesh.instanceColor) this.policeLightbarMesh.instanceColor.needsUpdate = true;

    renderTrafficSignalOrbs(world, graph, simTime, this.sigOrbMesh, dummy, col, px, pz);
  }
}
