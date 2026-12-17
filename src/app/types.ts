import type * as THREE from "three";
import type { AmbientAudioManager } from "../audio/ambientAudio.ts";
import type { PostProcessPipeline } from "../environment/index.ts";
import type { AppCameraMode, ExperienceBarController } from "../ui/experienceBar.ts";
import type { LandmarkCardController } from "../ui/landmarkCard.ts";
import type { WalkControlsBar } from "../ui/walkControlsBar.ts";
import type { AmbientWildlifeManager } from "../world/ambientWildlife.ts";
import type { GuidedFlightController } from "./guidedFlight.ts";
import type { SatelliteController } from "./satelliteController.ts";

export interface SpawnTarget {
  id: string;
  name: string;
  x: number;
  z: number;
  facing: number;
  snapToRoad: boolean;
  isCuratedLandmark: boolean;
}

export interface PendingSnap {
  x: number;
  z: number;
  facing: number;
  snapToRoad: boolean;
  tries: number;
}

export interface BootQueryParams {
  landmark: string | null;
  time: string | null;
  weather: string | null;
  drive: boolean;
  satellite: boolean;
  autotest: boolean;
}

export interface AppDomRefs {
  canvas: HTMLCanvasElement;
  loadingEl: HTMLElement | null;
  loadStatusMsg: HTMLElement | null;
  loadProgressBar: HTMLElement | null;
  loadStage: HTMLElement | null;
  loadPct: HTMLElement | null;
  loadstats: HTMLElement | null;
  loadErrorActions: HTMLElement | null;
  btnRetryBoot: HTMLElement | null;
  errbox: HTMLElement | null;
  errMsgEl: HTMLElement | null;
  btnDismissErr: HTMLElement | null;
  btnRetryErr: HTMLElement | null;
  navLabelsEl: HTMLElement | null;
}

export interface AppRuntime {
  domRefs: AppDomRefs;
  query: BootQueryParams;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  ground: THREE.Mesh;
  geo: any;
  manifest: any;
  env: any;
  postProcess: PostProcessPipeline | null;
  world: any;
  maritime: any;
  player: any;
  traffic: any;
  vehicles: any;
  pedestrians: any;
  nav: any;
  hud: any;
  satellite: SatelliteController;
  flight: GuidedFlightController;
  experienceBar: ExperienceBarController | null;
  landmarkCard: LandmarkCardController | null;
  walkBar: WalkControlsBar | null;
  wildlife: AmbientWildlifeManager | null;
  ambientAudio: AmbientAudioManager | null;
  cameraMode: AppCameraMode;
  spawn: SpawnTarget;
  started: boolean;
  bootStartMs: number;
  initialDrivePending: boolean;
  pendingSnap: PendingSnap | null;
  lastLandmarkNight: number;
}
