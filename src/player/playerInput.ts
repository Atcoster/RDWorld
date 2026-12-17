import {
  DRAG_THRESHOLD_PX,
  MOVE_KEY_CODES,
  isTypingTarget,
  type PlayerState,
} from "./playerConstants.ts";
import { pickGroundPoint } from "./playerNavigation.ts";

function bindPointerControls(player: PlayerState, dom: HTMLElement): () => void {
  let leftDown = false;
  let rightDown = false;
  let downX = 0;
  let downY = 0;
  let lx = 0;
  let ly = 0;
  let dragged = false;

  const resetMouseState = () => {
    leftDown = false;
    rightDown = false;
    dragged = false;
    player._mouseForward = false;
  };

  dom.addEventListener("pointerdown", (e: PointerEvent) => {
    if (e.target !== dom) return;
    if (player.inVehicle) return resetMouseState();
    const wasAnyDown = leftDown || rightDown;
    if (e.button === 0) leftDown = true;
    else if (e.button === 2) rightDown = true;
    else return;

    if (!wasAnyDown) {
      downX = e.clientX;
      downY = e.clientY;
      dragged = false;
    }
    lx = e.clientX;
    ly = e.clientY;
    try {
      dom.setPointerCapture(e.pointerId);
    } catch {}
  });

  dom.addEventListener("pointermove", (e: PointerEvent) => {
    if (player.inVehicle || player.topDownMode) return;
    if (typeof e.buttons === "number") {
      leftDown = (e.buttons & 1) !== 0;
      rightDown = (e.buttons & 2) !== 0;
    }
    if (!leftDown && !rightDown) return;
    const dx = e.clientX - lx;
    const dy = e.clientY - ly;
    lx = e.clientX;
    ly = e.clientY;
    if (!dragged && Math.hypot(e.clientX - downX, e.clientY - downY) >= DRAG_THRESHOLD_PX) {
      dragged = true;
    }
    if (dragged || rightDown) {
      player._targetYaw -= dx * 0.0052;
      const minPitch = player.firstPerson ? -0.92 : 0.06;
      const maxPitch = player.firstPerson ? 1.05 : 1.28;
      player._targetPitch = Math.min(maxPitch, Math.max(minPitch, player._targetPitch + dy * 0.0038));
      player._manualCamTimer = 1.1;
    }
  });

  const handlePointerEnd = (e: PointerEvent, isCancel: boolean) => {
    const wasCleanRightClick =
      !isCancel && e.button === 2 && rightDown && !dragged && !leftDown && !player.inVehicle && !player.topDownMode;
    if (e.button === 0) leftDown = false;
    else if (e.button === 2) rightDown = false;
    else if (isCancel) {
      leftDown = false;
      rightDown = false;
    }
    if (!leftDown && !rightDown) dragged = false;
    if (wasCleanRightClick) {
      const pt = pickGroundPoint(player, e.clientX, e.clientY);
      if (pt) {
        player.onRightClickContext?.(pt.x, pt.z, e.clientX, e.clientY);
      }
    }
  };

  dom.addEventListener("pointerup", (e: PointerEvent) => handlePointerEnd(e, false));
  dom.addEventListener("pointercancel", (e: PointerEvent) => handlePointerEnd(e, true));
  window.addEventListener("pointerup", (e: PointerEvent) => {
    if (e.target !== dom && (leftDown || rightDown)) handlePointerEnd(e, true);
  });
  return resetMouseState;
}

export function bindPlayerInput(player: PlayerState): void {
  if (typeof window === "undefined") return;
  const kd = (e: KeyboardEvent) => {
    if (isTypingTarget(document.activeElement)) return;
    player.keys[e.code] = true;
    if (e.code === "Space" && !e.repeat) player._jumpBufferTimer = 0.14;
    if (e.code === "CapsLock" && !e.repeat) player._sprintToggle = !player._sprintToggle;
    if (MOVE_KEY_CODES.has(e.code)) player.clearMoveTarget();
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  };
  const ku = (e: KeyboardEvent) => {
    player.keys[e.code] = false;
  };
  const dom = document.getElementById("c");
  const resetMouse = dom ? bindPointerControls(player, dom) : () => {};
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  window.addEventListener("blur", () => {
    for (const k in player.keys) player.keys[k] = false;
    player._sprintToggle = false;
    player._jumpBufferTimer = 0;
    resetMouse();
  });
  if (!dom) return;
  dom.addEventListener(
    "wheel",
    (e: WheelEvent) => {
      if (player.topDownMode || player.firstPerson) return;
      e.preventDefault();
      player._targetDist = Math.min(
        36,
        Math.max(2.8, player._targetDist * (1 + Math.sign(e.deltaY) * 0.12))
      );
    },
    { passive: false }
  );
}
