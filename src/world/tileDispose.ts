import * as THREE from "three";

export function disposeGroup(group: THREE.Object3D): void {
  group.traverse((o: any) => {
    if (o.geometry && !(o.geometry.userData && o.geometry.userData.keep)) {
      o.geometry.disposeBoundsTree?.();
      o.geometry.dispose();
    }
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m || (m.userData && m.userData.keep)) continue;
        if (m.map && !(m.map.userData && m.map.userData.keep)) m.map.dispose();
        m.dispose();
      }
    }
  });
}
