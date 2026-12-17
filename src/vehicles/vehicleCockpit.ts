import * as THREE from "three";
import { VEHICLE_SEAT_OFFSETS } from "../traffic/index.ts";
import { drawInfotainmentScreen, drawSportCluster } from "./cockpitGauges.ts";
import { buildCockpitRig, type CockpitRigParts } from "./cockpitMesh.ts";
import type { ActiveVehicleState, PlayerLike } from "./types.ts";
import type { VehicleLightingRig } from "./vehicleRender.ts";

export function setVehicleExteriorVisible(
  active: ActiveVehicleState | null,
  lighting: VehicleLightingRig,
  player: PlayerLike | null | undefined,
  visible: boolean
): void {
  if (!active?.rig?.root) return;
  for (const ch of active.rig.root.children) {
    if (ch !== lighting.spotLight && ch !== lighting.spotTarget && ch !== lighting.beamPool) {
      ch.visible = visible;
    }
  }
  if (player?.mesh) player.mesh.visible = visible;
}

export class VehicleCockpit {
  root = new THREE.Group();
  private _parts: CockpitRigParts;
  private _clusterCtx: CanvasRenderingContext2D | null = null;
  private _clusterTex: THREE.CanvasTexture;
  private _infoCtx: CanvasRenderingContext2D | null = null;
  private _infoTex: THREE.CanvasTexture;
  private _mirrorTarget: THREE.WebGLRenderTarget;
  private _mirrorCam = new THREE.PerspectiveCamera(42, 256 / 96, 0.6, 260);
  private _mirrorFrame = 0;
  private _lastUiMs = 0;
  private _wiperPhase = 0;
  private _worldPos = new THREE.Vector3();
  private _worldQuat = new THREE.Quaternion();
  private _mirrorWorldPos = new THREE.Vector3();
  private _mirrorLookPos = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.root.name = "VehicleCockpit3D";
    this.root.visible = false;
    this._mirrorTarget = new THREE.WebGLRenderTarget(256, 96, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
    });

    const cCanvas = document.createElement("canvas");
    cCanvas.width = 512; cCanvas.height = 192;
    this._clusterCtx = cCanvas.getContext("2d");
    this._clusterTex = new THREE.CanvasTexture(cCanvas);
    this._clusterTex.colorSpace = THREE.SRGBColorSpace;

    const iCanvas = document.createElement("canvas");
    iCanvas.width = 256; iCanvas.height = 160;
    this._infoCtx = iCanvas.getContext("2d");
    this._infoTex = new THREE.CanvasTexture(iCanvas);
    this._infoTex.colorSpace = THREE.SRGBColorSpace;

    this._parts = buildCockpitRig(this._mirrorTarget.texture, this._clusterTex, this._infoTex);
    this.root.add(this._parts.cabFrame, this._parts.driverRig);
    scene.add(this.root);
  }

  hide(): void {
    this.root.visible = false;
  }

  updateAndRenderMirror(
    active: ActiveVehicleState,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer | null | undefined,
    dt = 0.016,
    isRaining = false,
    nowMs = performance.now()
  ): void {
    const seat = VEHICLE_SEAT_OFFSETS[active.type] || VEHICLE_SEAT_OFFSETS.sedan;
    const eyeLocalY = active.spec.height * 0.78 - 0.08;
    const cabW = Math.max(1.52, Math.min(2.15, active.spec.width * 0.90));

    active.rig.chassisPivot.updateMatrixWorld(true);
    active.rig.chassisPivot.getWorldPosition(this._worldPos);
    active.rig.chassisPivot.getWorldQuaternion(this._worldQuat);
    this.root.position.copy(this._worldPos);
    this.root.quaternion.copy(this._worldQuat);
    this._parts.cabFrame.position.set(0, eyeLocalY, seat.z);
    this._parts.cabFrame.scale.set(cabW / 1.66, 1, 1);
    this._parts.driverRig.position.set(seat.x, eyeLocalY, seat.z);

    const paint = Number.isFinite(active.colorHex) ? active.colorHex : 0x2b3e52;
    this._parts.hoodMat.color.setHex(paint);
    this._parts.wingMirrorMat.color.setHex(paint);

    const steerNorm = active.steerAngle / Math.max(0.25, active.profile.steerMax);
    this._parts.wheelPivot.rotation.z = -steerNorm * 2.25;

    if (isRaining) {
      this._wiperPhase += dt * 4.6;
      const sweep = Math.max(0, Math.sin(this._wiperPhase)) * 1.15;
      this._parts.wiperL.rotation.z = -sweep;
      this._parts.wiperR.rotation.z = -sweep;
    } else if (this._wiperPhase > 0.01) {
      this._wiperPhase = 0;
      this._parts.wiperL.rotation.z = 0;
      this._parts.wiperR.rotation.z = 0;
    }

    this.root.visible = true;

    if (nowMs - this._lastUiMs >= 66) {
      this._lastUiMs = nowMs;
      if (this._clusterCtx) {
        drawSportCluster(this._clusterCtx, active);
        this._clusterTex.needsUpdate = true;
      }
      if (this._infoCtx) {
        drawInfotainmentScreen(this._infoCtx, active);
        this._infoTex.needsUpdate = true;
      }
    }

    this._mirrorFrame++;
    if (renderer && this._mirrorFrame % 2 === 0) {
      const fx = Math.sin(active.yaw);
      const fz = Math.cos(active.yaw);
      const mirrorY = (Number.isFinite(active.y) ? active.y : this._worldPos.y) + active.spec.height * 0.88;
      this._mirrorWorldPos.set(
        active.x - fx * (active.spec.length * 0.16), mirrorY, active.z - fz * (active.spec.length * 0.16)
      );
      this._mirrorLookPos.set(
        this._mirrorWorldPos.x - fx * 30, mirrorY - 0.5, this._mirrorWorldPos.z - fz * 30
      );
      this._mirrorCam.position.copy(this._mirrorWorldPos);
      this._mirrorCam.lookAt(this._mirrorLookPos);

      const prevTarget = renderer.getRenderTarget();
      this.root.visible = false;
      renderer.setRenderTarget(this._mirrorTarget);
      renderer.render(scene, this._mirrorCam);
      renderer.setRenderTarget(prevTarget);
      this.root.visible = true;
    }
  }
}
