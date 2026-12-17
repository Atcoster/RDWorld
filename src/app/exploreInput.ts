import * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";

export interface ExploreInputHost {
  isExploreActive: () => boolean;
  getTargetAlt: () => number;
  getTargetPitch: () => number;
  setTargetPitch: (p: number) => void;
  addTargetYaw: (dy: number) => void;
  panByScreenDelta: (dx: number, dy: number) => void;
  zoomBy: (factor: number) => void;
  flyTo: (x: number, z: number, opts?: { alt?: number; yaw?: number; pitch?: number }) => void;
  getCamera: () => THREE.PerspectiveCamera;
  onRightClickContext?: (x: number, z: number, clientX: number, clientY: number) => void;
}

export const ORBIT_PITCH_MIN = 0.36;
export const ORBIT_PITCH_MAX = 1.48;

export function lerpOrbitAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function computeKeyboardPanDelta(
  keys: Record<string, boolean>,
  orbitYaw: number,
  satAlt: number,
  dt: number
): { dx: number; dz: number } {
  let panFwd = 0;
  let panRight = 0;
  if (keys["KeyW"] || keys["ArrowUp"]) panFwd += 1;
  if (keys["KeyS"] || keys["ArrowDown"]) panFwd -= 1;
  if (keys["KeyA"] || keys["ArrowLeft"]) panRight -= 1;
  if (keys["KeyD"] || keys["ArrowRight"]) panRight += 1;
  if (panFwd === 0 && panRight === 0) return { dx: 0, dz: 0 };

  const len = Math.hypot(panFwd, panRight);
  const panSpeed = Math.max(45, satAlt * 0.72) * dt;
  const nf = (panFwd / len) * panSpeed;
  const nr = (panRight / len) * panSpeed;
  const sinY = Math.sin(orbitYaw);
  const cosY = Math.cos(orbitYaw);
  return {
    dx: nr * cosY - nf * sinY,
    dz: -nr * sinY - nf * cosY,
  };
}

export function bindExploreMouseControls(
  canvas: HTMLCanvasElement,
  host: ExploreInputHost
): void {
  let dragMode: "none" | "orbit" | "pan" = "none";
  let panButton = -1;
  let downX = 0;
  let downY = 0;
  let dragMoved = false;
  let lastX = 0;
  let lastY = 0;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const rayHit = new THREE.Vector3();

  canvas.addEventListener(
    "wheel",
    (e: WheelEvent) => {
      if (!host.isExploreActive()) return;
      e.preventDefault();
      e.stopPropagation();
      host.zoomBy(1 + Math.sign(e.deltaY) * 0.14);
    },
    { passive: false, capture: true }
  );

  canvas.addEventListener(
    "pointerdown",
    (e: PointerEvent) => {
      if (!host.isExploreActive() || e.target !== canvas) return;
      if (e.button === 0) dragMode = "orbit";
      else if (e.button === 2 || e.button === 1) { dragMode = "pan"; panButton = e.button; }
      else return;
      e.preventDefault();
      e.stopPropagation();
      downX = e.clientX;
      downY = e.clientY;
      dragMoved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    },
    { capture: true }
  );

  window.addEventListener(
    "pointermove",
    (e: PointerEvent) => {
      if (!host.isExploreActive() || dragMode === "none") return;
      e.stopPropagation();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (!dragMoved && Math.hypot(e.clientX - downX, e.clientY - downY) >= 6) {
        dragMoved = true;
      }
      if (dragMode === "orbit") {
        host.addTargetYaw(-dx * 0.0062);
        const nextPitch = host.getTargetPitch() + dy * 0.005;
        host.setTargetPitch(Math.max(ORBIT_PITCH_MIN, Math.min(ORBIT_PITCH_MAX, nextPitch)));
      } else if (dragMode === "pan" && dragMoved) {
        host.panByScreenDelta(dx, dy);
      }
    },
    { capture: true }
  );

  canvas.addEventListener(
    "dblclick",
    (e: MouseEvent) => {
      if (!host.isExploreActive() || e.target !== canvas) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, host.getCamera());
      if (raycaster.ray.intersectPlane(groundPlane, rayHit)) {
        const clampedX = Math.max(-16000, Math.min(16000, rayHit.x));
        const clampedZ = Math.max(-16000, Math.min(16000, rayHit.z));
        host.flyTo(clampedX, clampedZ, {
          alt: Math.max(58, host.getTargetAlt() * 0.56),
        });
      }
    },
    { capture: true }
  );

  const stopDrag = (e: PointerEvent) => {
    if (dragMode === "none") return;
    const wasCleanRightClick =
      e.type === "pointerup" && dragMode === "pan" && panButton === 2 && !dragMoved && e.button === 2;
    if (
      e.type === "pointercancel" ||
      e.button === 0 ||
      e.button === 1 ||
      e.button === 2 ||
      (typeof e.buttons === "number" && e.buttons === 0)
    ) {
      dragMode = "none";
      panButton = -1;
      if (host.isExploreActive()) e.stopPropagation();
    }
    if (wasCleanRightClick && host.isExploreActive() && host.onRightClickContext) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, host.getCamera());
        let planeY = 0;
        let hit = false;
        for (let k = 0; k < 3; k++) {
          groundPlane.constant = -planeY;
          if (!raycaster.ray.intersectPlane(groundPlane, rayHit)) break;
          hit = true;
          planeY = getSurfaceY(rayHit.x, rayHit.z);
        }
        if (hit) {
          host.onRightClickContext(Math.max(-16000, Math.min(16000, rayHit.x)), Math.max(-16000, Math.min(16000, rayHit.z)), e.clientX, e.clientY);
        }
      }
    }
  };

  window.addEventListener("pointerup", stopDrag, { capture: true });
  window.addEventListener("pointercancel", stopDrag, { capture: true });
  window.addEventListener("blur", () => {
    dragMode = "none";
  });
}
