import * as THREE from "three";
import { CLOUD_FRAG, CLOUD_VERT } from "./cloudRainShaders.ts";
import { WEATHER_PRESETS, markKeep } from "./presets.ts";
import { SKY_FRAG, SKY_VERT } from "./skyShaders.ts";
import type { CloudUniforms, SkyUniforms } from "./types.ts";

export interface SkyAndLightRig {
  hemiLight: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  skyUniforms: SkyUniforms;
  skyDome: THREE.Mesh;
  cloudUniforms: CloudUniforms;
  clouds: THREE.Mesh;
}

export function createSkyAndLightRig(
  scene: THREE.Scene,
  shadowExtent: number,
  renderer?: THREE.WebGLRenderer | null
): SkyAndLightRig {
  const hemiLight = new THREE.HemisphereLight(0xc4deff, 0x766c50, 0.85);
  hemiLight.userData = { keep: true };
  scene.add(hemiLight);

  const shadowRes = renderer && renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
  const sun = new THREE.DirectionalLight(0xfff2db, 2.95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  const sc = sun.shadow.camera;
  sc.left = -shadowExtent;
  sc.right = shadowExtent;
  sc.top = shadowExtent;
  sc.bottom = -shadowExtent;
  sc.near = 20;
  sc.far = 920;
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.13;
  sun.userData = { keep: true };
  sun.target.userData = { keep: true };
  scene.add(sun);
  scene.add(sun.target);

  // Indirect sky/limestone bounce fill light opposite the primary sun
  const bounceLight = new THREE.DirectionalLight(0xead5b4, 0.42);
  bounceLight.castShadow = false;
  bounceLight.userData = { keep: true };
  bounceLight.target.userData = { keep: true };
  scene.add(bounceLight);
  scene.add(bounceLight.target);

  const skyUniforms: SkyUniforms = {
    uZenithColor: { value: new THREE.Color(0x1f67bd) },
    uHorizonColor: { value: new THREE.Color(0xc7e3f7) },
    uGroundColor: { value: new THREE.Color(0x7f7b64) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.85, 0.3).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.4, -0.85, -0.3).normalize() },
    uSunColor: { value: new THREE.Color(0xfff3de) },
    uSunVisibility: { value: 1.0 },
    uStarVisibility: { value: 0.0 },
    uOvercast: { value: 0.0 },
    uLightning: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = markKeep(new THREE.Mesh(new THREE.SphereGeometry(3200, 32, 20), skyMat));
  skyDome.renderOrder = -2;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const cloudUniforms: CloudUniforms = {
    uTime: { value: 0.0 },
    uCoverage: { value: WEATHER_PRESETS.clear.cloudCoverage },
    uOpacity: { value: WEATHER_PRESETS.clear.cloudOpacity },
    uLightning: { value: 0.0 },
    uSunDir: { value: skyUniforms.uSunDir.value },
    uCloudLight: { value: new THREE.Color(0xffffff) },
    uCloudShadow: { value: new THREE.Color(0xa6bdd4) },
    uSunColor: { value: skyUniforms.uSunColor.value },
  };
  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    uniforms: cloudUniforms,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const clouds = markKeep(
    new THREE.Mesh(
      new THREE.SphereGeometry(2850, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      cloudMat
    )
  );
  clouds.renderOrder = -1;
  clouds.frustumCulled = false;
  scene.add(clouds);

  return { hemiLight, sun, bounceLight, skyUniforms, skyDome, cloudUniforms, clouds };
}
