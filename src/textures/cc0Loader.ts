import * as THREE from "three";

export const CC0_PATHS = {
  asphaltDiff: "./assets/textures/cc0/asphalt_03_diff_1k.jpg",
  asphaltNormal: "./assets/textures/cc0/asphalt_03_nor_gl_1k.jpg",
  asphaltRough: "./assets/textures/cc0/asphalt_03_rough_1k.jpg",
  asphaltAerialDiff: "./assets/textures/cc0/aerial_asphalt_01_diff_1k.jpg",
  sidewalkDiff: "./assets/textures/cc0/sidewalk_cc0_diff_1k.jpg",
  sidewalkNormal: "./assets/textures/cc0/sidewalk_cc0_nor_gl_1k.jpg",
  sidewalkRough: "./assets/textures/cc0/sidewalk_cc0_rough_1k.jpg",
  cobbleDiff: "./assets/textures/cc0/cobble_cc0_diff_1k.jpg",
  cobbleNormal: "./assets/textures/cc0/cobble_cc0_nor_gl_1k.jpg",
  cobbleRough: "./assets/textures/cc0/cobble_cc0_rough_1k.jpg",
  grassDiff: "./assets/textures/cc0/grass_ground_diff_1k.jpg",
  grassNormal: "./assets/textures/cc0/grass_ground_nor_gl_1k.jpg",
  sunsetSky: "./assets/textures/cc0/sunset_sky.jpg",
} as const;

const _loader = typeof Image !== "undefined" ? new THREE.TextureLoader() : null;
const _texCache = new Map<string, THREE.Texture>();
const _pending = new Map<string, Array<(tex: THREE.Texture) => void>>();

export function loadCc0Texture(
  url: string,
  isColor: boolean,
  repeat: boolean,
  onReady: (tex: THREE.Texture) => void
): void {
  const existing = _texCache.get(url);
  if (existing) {
    onReady(existing);
    return;
  }
  if (!_loader) return;

  const list = _pending.get(url);
  if (list) {
    list.push(onReady);
    return;
  }
  _pending.set(url, [onReady]);

  _loader.load(
    url,
    (tex) => {
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.anisotropy = 8;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      tex.userData = { keep: true };
      _texCache.set(url, tex);

      const callbacks = _pending.get(url) || [];
      _pending.delete(url);
      for (const cb of callbacks) cb(tex);
    },
    undefined,
    () => {
      _pending.delete(url);
    }
  );
}

export function bindCc0SurfaceMaps(
  mat: THREE.MeshStandardMaterial,
  opts: { mapPath?: string; normalPath?: string; roughnessPath?: string; onSwap?: () => void }
): void {
  if (opts.mapPath) {
    loadCc0Texture(opts.mapPath, true, true, (tex) => {
      mat.map = tex;
      mat.needsUpdate = true;
      opts.onSwap?.();
    });
  }
  if (opts.normalPath) {
    loadCc0Texture(opts.normalPath, false, true, (tex) => {
      mat.normalMap = tex;
      mat.needsUpdate = true;
      opts.onSwap?.();
    });
  }
  if (opts.roughnessPath) {
    loadCc0Texture(opts.roughnessPath, false, true, (tex) => {
      mat.roughnessMap = tex;
      mat.needsUpdate = true;
      opts.onSwap?.();
    });
  }
}

export function loadSunsetSkyTexture(onReady: (tex: THREE.Texture) => void): void {
  loadCc0Texture(CC0_PATHS.sunsetSky, true, false, (tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    onReady(tex);
  });
}
