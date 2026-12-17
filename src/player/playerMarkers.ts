import * as THREE from "three";
import type { MoveMarkerVisual, WaypointBeaconVisual } from "./playerConstants.ts";

export function createContactShadowBlob(): THREE.Mesh<
  THREE.CircleGeometry,
  THREE.MeshBasicMaterial
> {
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.025;
  return blob;
}

export function createWaypointBeacon(): WaypointBeaconVisual {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 4;

  const beamGeo = new THREE.CylinderGeometry(0.18, 0.55, 42, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe2b659,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 21;

  const ringGeo = new THREE.RingGeometry(0.9, 1.35, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf2c46d,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.14;

  group.add(beam, ring);
  return { group, beam, ring, beamMat, ringMat };
}

export function createMoveMarker(): MoveMarkerVisual {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 3;

  const outerGeo = new THREE.RingGeometry(0.46, 0.56, 32);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xe2b659,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outer = new THREE.Mesh(outerGeo, outerMat);

  const innerGeo = new THREE.RingGeometry(0.20, 0.27, 24);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x3caea3,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const inner = new THREE.Mesh(innerGeo, innerMat);

  const dotGeo = new THREE.CircleGeometry(0.075, 16);
  dotGeo.rotateX(-Math.PI / 2);
  const dotMat = new THREE.MeshBasicMaterial({
    color: 0xf7e3a8,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dot = new THREE.Mesh(dotGeo, dotMat);
  dot.position.y = 0.005;

  group.add(outer, inner, dot);
  return { group, outer, inner, dot, outerMat, innerMat, dotMat };
}
