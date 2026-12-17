import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { N8AOPass } from "n8ao";
import { createN8AOPass, updateN8AOPass } from "./n8aoHelper.ts";
import { CINEMATIC_GRADE_SHADER } from "./postProcessingShader.ts";

export interface PostProcessUpdateParams {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  nightFactor: number;
  overcast: number;
  wetness: number;
  isSatellite: boolean;
}

const _projVec = new THREE.Vector3();
const _camForward = new THREE.Vector3();

export class PostProcessPipeline {
  enabled = true;
  private _renderer: THREE.WebGLRenderer;
  private _scene: THREE.Scene;
  private _camera: THREE.PerspectiveCamera;
  private _composer: EffectComposer;
  private _renderPass: RenderPass;
  private _n8aoPass: N8AOPass | null;
  private _n8aoActive = false;
  private _bloomPass: UnrealBloomPass;
  private _outputPass: OutputPass;
  private _gradePass: ShaderPass;
  private _msaaSamples = 0;
  private _isHalfFloat = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ) {
    this._renderer = renderer;
    this._scene = scene;
    this._camera = camera;

    const size = renderer.getSize(new THREE.Vector2());
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);
    const pr = renderer.getPixelRatio();

    let rt: THREE.WebGLRenderTarget;
    const isWebGL2 = renderer.capabilities.isWebGL2;
    try {
      const samples = isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 4) : 0;
      rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples,
      });
      this._msaaSamples = samples;
      this._isHalfFloat = true;
    } catch {
      rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.UnsignedByteType,
        samples: 0,
      });
      this._msaaSamples = 0;
      this._isHalfFloat = false;
    }

    this._composer = new EffectComposer(renderer, rt);
    this._composer.setPixelRatio(pr);
    this._composer.setSize(w, h);

    this._renderPass = new RenderPass(scene, camera);
    this._n8aoPass = createN8AOPass(renderer, scene, camera, Math.round(w * pr), Math.round(h * pr));
    this._bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.52, 1.05);
    this._outputPass = new OutputPass();
    this._gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);

    this._composer.addPass(this._renderPass);
    if (this._n8aoPass) {
      this._composer.addPass(this._n8aoPass);
      this._n8aoActive = updateN8AOPass(this._n8aoPass, this._renderPass, false, 0, 0);
    }
    this._composer.addPass(this._bloomPass);
    this._composer.addPass(this._outputPass);
    this._composer.addPass(this._gradePass);

    this._updateTexelSize(w, h, pr);
  }

  private _updateTexelSize(width: number, height: number, pixelRatio: number): void {
    const ew = Math.max(1, width * pixelRatio);
    const eh = Math.max(1, height * pixelRatio);
    this._gradePass.uniforms.uTexelSize.value.set(1 / ew, 1 / eh);
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this._composer.setPixelRatio(pixelRatio);
    this._composer.setSize(w, h);
    this._n8aoPass?.setSize(Math.max(1, Math.round(w * pixelRatio)), Math.max(1, Math.round(h * pixelRatio)));
    this._bloomPass.setSize(w * pixelRatio, h * pixelRatio);
    this._updateTexelSize(w, h, pixelRatio);
  }

  update(params: PostProcessUpdateParams): void {
    const { sunDir, sunColor, nightFactor, overcast, wetness, isSatellite } = params;
    this._n8aoActive = updateN8AOPass(this._n8aoPass, this._renderPass, isSatellite, nightFactor, overcast);

    // Adaptive HDR bloom thresholds across day, golden hour, and night
    const sunElev = sunDir.y;
    const goldenMask =
      sunElev > 0.0 && sunElev < 0.34
        ? 1.0 - Math.abs(sunElev - 0.16) / 0.18
        : 0.0;
    const goldenClamped = Math.max(0, Math.min(1, goldenMask)) * (1.0 - nightFactor);

    let threshold = 1.08 - goldenClamped * 0.14 - nightFactor * 0.30;
    let strength = 0.20 + goldenClamped * 0.09 + nightFactor * 0.16 + wetness * 0.05;
    const radius = 0.48 + goldenClamped * 0.08 + nightFactor * 0.04;

    strength *= 1.0 - overcast * 0.35;
    if (isSatellite) {
      strength *= 0.45;
      threshold += 0.12;
    }

    this._bloomPass.threshold = threshold;
    this._bloomPass.strength = Math.max(0.06, strength);
    this._bloomPass.radius = radius;

    // Project sun direction to screen UV for subtle atmospheric sun veil
    this._camera.getWorldDirection(_camForward);
    const sunDot = _camForward.dot(sunDir);
    let sunVeil = 0.0;

    if (!isSatellite && sunElev > 0.0 && sunDot > 0.25) {
      _projVec.copy(this._camera.position).addScaledVector(sunDir, 1000).project(this._camera);
      if (_projVec.z <= 1.0) {
        const sx = _projVec.x * 0.5 + 0.5;
        const sy = _projVec.y * 0.5 + 0.5;
        this._gradePass.uniforms.uSunScreenPos.value.set(sx, sy);
        const facingBoost = Math.pow((sunDot - 0.25) / 0.75, 1.6);
        const lowSunBoost = 0.65 + goldenClamped * 0.65;
        sunVeil = facingBoost * lowSunBoost * (1.0 - overcast * 0.85) * (1.0 - nightFactor);
      }
    }

    const u = this._gradePass.uniforms;
    u.uSunVeil.value = sunVeil;
    u.uSunColor.value.copy(sunColor);
    u.uNightFactor.value = nightFactor;
    u.uOvercast.value = overcast;
    u.uVignette.value = isSatellite ? 0.04 : 0.13;
    u.uSharpen.value = isSatellite ? 0.12 : 0.16;
    u.uMicroAO.value = isSatellite ? 0.12 : 0.24 * (1.0 - nightFactor * 0.45);
    u.uVibrance.value = isSatellite ? 0.06 : 0.11;
  }

  render(): void {
    if (!this.enabled) {
      this._renderer.render(this._scene, this._camera);
      return;
    }
    const prevAutoReset = this._renderer.info.autoReset;
    this._renderer.info.autoReset = false;
    this._renderer.info.reset();
    this._composer.render();
    this._renderer.info.autoReset = prevAutoReset;
  }

  getStats(): {
    enabled: boolean;
    n8aoActive: boolean;
    msaaSamples: number;
    halfFloat: boolean;
    bloomStrength: number;
    bloomThreshold: number;
  } {
    return {
      enabled: this.enabled,
      n8aoActive: this._n8aoActive,
      msaaSamples: this._msaaSamples,
      halfFloat: this._isHalfFloat,
      bloomStrength: +this._bloomPass.strength.toFixed(3),
      bloomThreshold: +this._bloomPass.threshold.toFixed(3),
    };
  }

  dispose(): void {
    this._n8aoPass?.dispose();
    this._bloomPass.dispose();
    this._outputPass.dispose();
    this._gradePass.dispose();
    this._composer.dispose();
  }
}
