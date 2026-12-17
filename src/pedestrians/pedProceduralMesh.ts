import * as THREE from "three";
import { getSharedAssets, type PedSharedAssets } from "./pedCatalog.ts";
import { hash01, type PedVisual } from "./pedConstants.ts";
import {
  makeColoredPart,
  mergeLimbParts,
  resolveOutfitPalette,
  type OutfitPalette,
  type PedAppearanceOverride,
} from "./pedOutfitStyle.ts";

function appendTorsoAccessories(
  A: PedSharedAssets,
  G: Record<string, THREE.BufferGeometry>,
  torsoParts: THREE.BufferGeometry[],
  seed: number,
  isVendor: boolean,
  p: OutfitPalette
): void {
  if (p.app && p.isMoto && p.app.hasVest) {
    torsoParts.push(makeColoredPart(G.vest, p.app.vestHex, 0, 0.29, 0));
  }
  if (p.specialRole === "amet") {
    torsoParts.push(makeColoredPart(G.vest, 0xb8e61e, 0, 0.29, 0));
    torsoParts.push(makeColoredPart(G.stripe, 0xf2f6fa, 0, 0.22, 0));
    torsoParts.push(makeColoredPart(G.stripe, 0xf2f6fa, 0, 0.35, 0));
  } else if (p.outfitStyle === "worker" && !p.isSeated) {
    const vestHex = hash01(seed + 223) < 0.5 ? 0xe67a1e : 0xbbe622;
    torsoParts.push(makeColoredPart(G.vest, vestHex, 0, 0.29, 0));
    torsoParts.push(makeColoredPart(G.stripe, 0xe8eef4, 0, 0.22, 0));
  } else if (p.outfitStyle === "business" && !p.isFemale) {
    const tieHex = hash01(seed + 229) < 0.5 ? 0x8c242b : 0x1b3b66;
    torsoParts.push(makeColoredPart(G.tie, tieHex, 0, 0.33, 0.105));
    if (!p.isSeated && hash01(seed + 233) < 0.55) {
      torsoParts.push(makeColoredPart(G.briefcase, 0x3b2a1e, 0.24, -0.04, 0.02));
    }
  } else if (p.specialRole === "politur" || p.specialRole === "policia_nacional") {
    torsoParts.push(makeColoredPart(G.belt, 0x171a20, 0, 0.09, 0));
    torsoParts.push(
      makeColoredPart(G.badge, p.specialRole === "politur" ? 0xd8b138 : 0xd0d8e0, 0.09, 0.36, 0.11)
    );
  }
  if (p.wearsDress) torsoParts.push(makeColoredPart(G.skirt, p.topHex, 0, -0.14, 0));
  if (isVendor) torsoParts.push(makeColoredPart(G.apron, A.apronColor, 0, 0.14, 0.11));

  const bagRoll = hash01(seed + 191);
  if (
    !p.app &&
    !isVendor &&
    !p.isPoliceOrAmet &&
    !p.isSeated &&
    (p.outfitStyle === "student" || (p.outfitStyle === "tourist" ? bagRoll < 0.65 : bagRoll < 0.22))
  ) {
    const packHex = A.packColors[Math.floor(p.r4 * A.packColors.length) % A.packColors.length];
    torsoParts.push(makeColoredPart(G.backpack, packHex, 0, 0.29, -0.155));
  } else if (!isVendor && p.isFemale && !p.isSeated && p.outfitStyle !== "student" && bagRoll < 0.48) {
    const toteHex = A.packColors[Math.floor(p.r5 * A.packColors.length) % A.packColors.length];
    torsoParts.push(makeColoredPart(G.tote, toteHex, 0.21, 0.08, 0.02));
  }
}

function appendHeadgearOrHair(
  A: PedSharedAssets,
  G: Record<string, THREE.BufferGeometry>,
  headParts: THREE.BufferGeometry[],
  seed: number,
  isVendor: boolean,
  p: OutfitPalette
): void {
  const hatRoll = hash01(seed + 131);
  if (p.specialRole === "amet") {
    headParts.push(makeColoredPart(G.capCrown, 0xf2f4f0, 0, 0.155, 0));
    headParts.push(makeColoredPart(G.capBrim, 0x1b4728, 0, 0.165, 0.12));
  } else if (p.specialRole === "politur") {
    headParts.push(makeColoredPart(G.capCrown, 0xf2f5f8, 0, 0.155, 0));
    headParts.push(makeColoredPart(G.capBrim, 0x16243d, 0, 0.165, 0.12));
    headParts.push(makeColoredPart(G.badge, 0xd8b138, 0, 0.21, 0.122, 0, 0, 0, 0.65, 0.65, 0.65));
  } else if (p.specialRole === "policia_nacional") {
    headParts.push(makeColoredPart(G.capCrown, 0x252c36, 0, 0.155, 0));
    headParts.push(makeColoredPart(G.capBrim, 0x171c24, 0, 0.165, 0.12));
    headParts.push(makeColoredPart(G.badge, 0xd0d8e0, 0, 0.21, 0.122, 0, 0, 0, 0.65, 0.65, 0.65));
  } else if (p.app && p.isMoto && p.app.hasHelmet) {
    headParts.push(makeColoredPart(G.helmet, p.app.helmetHex, 0, 0.145, 0, 0, 0, 0, 1.0, 0.96, 1.08));
  } else if (p.outfitStyle === "worker" && !p.isSeated && hatRoll < 0.78) {
    const hhHex =
      A.hardHatColors[Math.floor(hash01(seed + 241) * A.hardHatColors.length) % A.hardHatColors.length];
    headParts.push(makeColoredPart(G.hardHatCrown, hhHex, 0, 0.165, 0));
    headParts.push(makeColoredPart(G.hardHatBrim, hhHex, 0, 0.165, 0.01));
  } else if (!p.app && (isVendor || p.outfitStyle === "tourist" ? hatRoll < 0.72 : hatRoll < 0.20)) {
    const hatHex = A.hatColors[Math.floor(hash01(seed + 149) * A.hatColors.length) % A.hatColors.length];
    if (hatRoll < 0.10 || (p.outfitStyle === "tourist" && hatRoll < 0.42)) {
      headParts.push(makeColoredPart(G.sunHatBrim, A.hatColors[0], 0, 0.22, 0));
      headParts.push(makeColoredPart(G.sunHatCrown, A.hatColors[0], 0, 0.265, 0));
    } else {
      headParts.push(makeColoredPart(G.capCrown, hatHex, 0, 0.155, 0));
      headParts.push(makeColoredPart(G.capBrim, hatHex, 0, 0.165, 0.12));
    }
  } else {
    const hairStyleRoll = hash01(seed + 163);
    const hairGeo =
      !p.app && hairStyleRoll < 0.24
        ? G.hairAfro
        : !p.app && hairStyleRoll < 0.56
          ? G.hairCurly
          : G.hairShort;
    headParts.push(makeColoredPart(hairGeo, p.hairHex, 0, 0.145, -0.01));
    if (p.isFemale && hash01(seed + 173) < 0.42) {
      headParts.push(makeColoredPart(G.hairBun, p.hairHex, 0, 0.17, -0.13));
    } else if (p.isFemale && hash01(seed + 179) < 0.55) {
      headParts.push(makeColoredPart(G.hairBraid, p.hairHex, 0.07, 0.04, -0.12, 0.12, 0, 0));
      headParts.push(makeColoredPart(G.hairBraid, p.hairHex, -0.07, 0.04, -0.12, 0.12, 0, 0));
    }
  }
}

export function buildProceduralPed(
  seed: number,
  isVendor = false,
  appearanceOverride: PedAppearanceOverride | null = null
): PedVisual {
  const A = getSharedAssets();
  const G = A.geo;
  const p = resolveOutfitPalette(A, seed, isVendor, appearanceOverride);

  const root = new THREE.Group();
  const scale = p.isFemale ? 0.90 + p.r1 * 0.08 : 0.96 + p.r1 * 0.10;
  root.scale.setScalar(scale);

  const torsoParts = [
    makeColoredPart(G.pelvis, p.bottomHex, 0, 0.02, 0),
    makeColoredPart(p.isFemale ? G.torsoF : G.torsoM, p.topHex, 0, 0.29, 0),
    makeColoredPart(G.collar, p.skinHex, 0, 0.52, 0),
  ];
  appendTorsoAccessories(A, G, torsoParts, seed, isVendor, p);
  const torso = mergeLimbParts(torsoParts, A.pedMat, "torso", true);
  torso.position.y = p.isSeated ? 0.50 : 0.90;
  root.add(torso);

  const headParts = [makeColoredPart(G.head, p.skinHex, 0, 0.125, 0, 0, 0, 0, 0.94, 1.06, 0.98)];
  appendHeadgearOrHair(A, G, headParts, seed, isVendor, p);
  const head = mergeLimbParts(headParts, A.pedMat, "head", true);
  head.position.y = 0.55;
  torso.add(head);

  const handHex = p.specialRole === "amet" ? 0xf0f4ee : p.skinHex;
  const makeArm = (side: number, name: string): THREE.Mesh => {
    const parts = [
      makeColoredPart(G.sleeve, p.topHex, 0, -0.10, 0),
      makeColoredPart(G.forearm, p.skinHex, 0, -0.32, 0),
      makeColoredPart(G.hand, handHex, 0, -0.46, 0),
    ];
    if (p.specialRole === "tourist" && side === -1) {
      parts.push(makeColoredPart(G.cameraBody, 0x1d2026, 0, -0.46, 0.06));
      parts.push(makeColoredPart(G.cameraLens, 0x9aa4b0, 0, -0.46, 0.10));
    }
    const arm = mergeLimbParts(parts, A.pedMat, name, false);
    arm.position.set(side * (p.isFemale ? 0.205 : 0.23), 0.46, 0);
    torso.add(arm);
    return arm;
  };
  const armL = makeArm(1, "armL");
  const armR = makeArm(-1, "armR");

  const legHex = p.wearsDress ? p.skinHex : p.bottomHex;
  const makeLeg = (side: number, name: string): THREE.Mesh => {
    const parts = p.isSeated
      ? [
          makeColoredPart(G.thigh, p.wearsDress ? p.topHex : p.bottomHex, 0, 0.0, 0.19, -Math.PI * 0.5, 0, 0),
          makeColoredPart(G.shin, legHex, 0, -0.21, 0.37),
          makeColoredPart(G.shoe, p.shoeHex, 0, -0.44, 0.41),
        ]
      : [
          makeColoredPart(G.thigh, p.wearsDress ? p.topHex : p.bottomHex, 0, -0.20, 0),
          makeColoredPart(G.shin, legHex, 0, -0.58, 0),
          makeColoredPart(G.shoe, p.shoeHex, 0, -0.82, 0.04),
        ];
    const leg = mergeLimbParts(parts, A.pedMat, name, true);
    leg.position.set(side * 0.092, p.isSeated ? 0.50 : 0.88, 0);
    root.add(leg);
    return leg;
  };
  const legL = makeLeg(1, "legL");
  const legR = makeLeg(-1, "legR");

  return {
    root,
    rig: { torso, head, armL, armR, legL, legR },
    isGLB: false,
    mixer: null,
    actions: null,
    meshCount: 6,
  };
}
