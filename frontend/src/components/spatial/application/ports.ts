import type {
  CameraMode,
  GraphicsQuality,
  LightingTheme,
  WorldVisualState,
} from "../domain/contracts";

export interface SpriteAtlasPort {
  /** Ensures procedural or external 32x32 sprite atlases are ready for rendering. */
  prepare(): Promise<void>;
}

export interface SceneRendererPort {
  mount(container: HTMLElement): void;
  render(state: WorldVisualState, dtSeconds: number): void;
  setTheme(theme: LightingTheme): void;
  setQuality(quality: GraphicsQuality): void;
  setCameraMode(mode: CameraMode): void;
  zoomBy(factor: number): void;
  pickFloorPoint(clientX: number, clientY: number): { x: number; z: number } | null;
  pickScientistAt(clientX: number, clientY: number): string | null;
  resize(): void;
  dispose(): void;
}
