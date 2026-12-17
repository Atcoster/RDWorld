import * as THREE from "three";

export const foliageWindUniforms = {
  uTime: { value: 0 },
  uWindSpeed: { value: 1.0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.85, 0.3).normalize() },
  uSunColor: { value: new THREE.Color(0xfff2db) },
};

export function updateFoliageUniforms(
  elapsed: number,
  windSpeed: number,
  sunDir: THREE.Vector3,
  sunColor: THREE.Color
): void {
  foliageWindUniforms.uTime.value = elapsed;
  foliageWindUniforms.uWindSpeed.value = windSpeed;
  foliageWindUniforms.uSunDir.value.copy(sunDir);
  foliageWindUniforms.uSunColor.value.copy(sunColor);
}

export function applyFoliageShader(
  mat: THREE.MeshStandardMaterial,
  isPalmFrond: boolean
): void {
  const modeKey = isPalmFrond ? "palm" : "crown";
  mat.customProgramCacheKey = () => `repdom-foliage-${modeKey}-v2`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = foliageWindUniforms.uTime;
    shader.uniforms.uWindSpeed = foliageWindUniforms.uWindSpeed;
    shader.uniforms.uSunDir = foliageWindUniforms.uSunDir;
    shader.uniforms.uSunColor = foliageWindUniforms.uSunColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform float uWindSpeed;
        varying vec3 vFoliageWorldPos;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 fInstOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          fInstOrigin = instanceMatrix[3].xyz;
        #endif
        float fPhase = fInstOrigin.x * 0.23 + fInstOrigin.z * 0.27;
        float fWind = clamp(uWindSpeed, 0.65, 2.9);
        float fTradeWave = 0.72 + 0.52 * smoothstep(-0.6, 0.85, sin(uTime * 0.58 + fInstOrigin.x * 0.022 + fInstOrigin.z * 0.017));
        float fBreeze = fWind * fTradeWave;
        ${
          isPalmFrond
            ? `float fWeight = clamp(position.z / 3.4, 0.0, 1.0);
               float fW2 = fWeight * fWeight;
               float fSwell = sin(uTime * (1.42 + 0.34 * fWind) + fPhase) * 0.16 * fBreeze;
               float fFlutter = cos(uTime * 3.8 + fPhase * 1.9 + position.z * 1.8) * 0.055 * fBreeze;
               float fTwist = sin(uTime * 2.5 + position.x * 3.2 + fPhase) * 0.026 * fBreeze;
               transformed.y += (fSwell + fFlutter) * fW2 + fTwist * fWeight;
               transformed.x += sin(uTime * 1.25 + fPhase * 0.85 + position.z * 0.5) * 0.11 * fBreeze * fWeight;`
            : `float fWeight = clamp(position.y * 0.24, 0.0, 1.0);
               float fGustX = sin(uTime * (1.35 + 0.28 * fWind) + fPhase + position.y * 0.38) * 0.105 * fBreeze;
               float fGustZ = cos(uTime * (1.12 + 0.24 * fWind) + fPhase * 1.3 + position.y * 0.25) * 0.085 * fBreeze;
               float fRustle = sin(uTime * 3.6 + position.x * 2.1 + position.z * 2.3 + fPhase) * 0.032 * fBreeze;
               transformed.x += (fGustX + fRustle) * fWeight;
               transformed.z += (fGustZ + fRustle * 0.7) * fWeight;`
        }`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 fWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fWorld = instanceMatrix * fWorld;
        #endif
        fWorld = modelMatrix * fWorld;
        vFoliageWorldPos = fWorld.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vFoliageWorldPos;`
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        vec3 fViewDir = normalize(cameraPosition - vFoliageWorldPos);
        vec3 fSunN = normalize(uSunDir);
        float fBacklit = pow(clamp(dot(fViewDir, -fSunN), 0.0, 1.0), 2.8);
        float fWrap = clamp(dot(geometryNormal, fSunN) * 0.5 + 0.5, 0.0, 1.0);
        float fSunUp = smoothstep(-0.04, 0.24, fSunN.y);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * (fBacklit * 0.34 + fWrap * 0.06) * fSunUp;`
      );
  };
  mat.needsUpdate = true;
}
