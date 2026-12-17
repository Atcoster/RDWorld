import type * as THREE from "three";
import { N8AOPass } from "n8ao";

export function createN8AOPass(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number
): N8AOPass | null {
  if (!renderer.capabilities.isWebGL2) return null;
  try {
    const pass = new N8AOPass(scene, camera, width, height);
    pass.configuration.halfRes = true;
    pass.configuration.aoSamples = 12;
    pass.configuration.denoiseSamples = 4;
    pass.configuration.denoiseRadius = 8;
    pass.configuration.aoRadius = 2.2;
    pass.configuration.distanceFalloff = 1.0;
    pass.configuration.intensity = 2.0;
    pass.configuration.screenSpaceRadius = false;
    pass.configuration.gammaCorrection = false;
    pass.configuration.autoRenderBeauty = true;
    pass.configuration.colorMultiply = true;
    return pass;
  } catch (err) {
    console.warn("[postProcess] N8AOPass disabled:", err);
    return null;
  }
}

export function updateN8AOPass(
  pass: N8AOPass | null,
  renderPass: { enabled: boolean },
  isSatellite: boolean,
  nightFactor: number,
  overcast: number
): boolean {
  if (!pass) {
    renderPass.enabled = true;
    return false;
  }
  const active = !isSatellite;
  pass.enabled = active;
  renderPass.enabled = !active;
  if (active) {
    pass.configuration.intensity = 2.0 * (1.0 - nightFactor * 0.45) * (1.0 - overcast * 0.25);
  }
  return active;
}
