import type { ScientistCardInfo, ScientistId } from "@/types";

export type RoomId =
  | "pico_coord"
  | "mining_crossref"
  | "hitl_hub"
  | "bias_audit"
  | "prisma_library";

export type ActorKind = ScientistId | "researcher";
export type FacingDir = "down" | "up" | "left" | "right";
export type ActorPose = "idle" | "walk" | "work" | "carry" | "wait";
export type LightingTheme = "daylight" | "night";
export type GraphicsQuality = "high" | "eco";
export type CameraMode = "follow" | "overview";
export type EmoteKind = "none" | "working" | "done" | "alert" | "error";

export interface Vec2 {
  x: number;
  z: number;
}

export interface RectBounds {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomZone {
  id: RoomId;
  shortLabel: string;
  title: string;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  lampPosition: Vec2;
  accentHex: string;
  floorHexDay: string;
  floorHexNight: string;
}

export interface SpritePalette {
  skin: string;
  skinShade: string;
  hair: string;
  hairShade: string;
  coat: string;
  coatShade: string;
  shirt: string;
  tieOrAccent: string;
  pants: string;
  shoes: string;
  glasses?: string;
  hat?: string;
  hatShade?: string;
  longHair?: boolean;
  labCoat?: boolean;
}

export interface ScientistDescriptor {
  id: ScientistId;
  name: string;
  fullTitle: string;
  role: string;
  explanation: string;
  accentColor: string;
  room: RoomId;
  homePosition: Vec2;
  workFacing: FacingDir;
  deskPosition: Vec2;
  deskSize: { w: number; d: number };
  palette: SpritePalette;
}

export interface InteractionStation {
  id: string;
  room: RoomId;
  scientistId?: ScientistId;
  label: string;
  subtitle: string;
  actionHint: string;
  position: Vec2;
  radius: number;
  targetWizardStep?: 1 | 2 | 3 | 4;
}

export interface ActorRuntimeState {
  id: ActorKind;
  position: Vec2;
  facing: FacingDir;
  pose: ActorPose;
  walkPhase: number;
  carryingDossier: boolean;
  status: ScientistCardInfo["status"];
  room: RoomId;
  emote: EmoteKind;
  speech?: string;
}

export interface WorldVisualState {
  actors: Record<ActorKind, ActorRuntimeState>;
  roomActivity: Record<RoomId, "idle" | "working" | "alert" | "done">;
  prismaCompleted: boolean;
  nearbyStation: InteractionStation | null;
  clickTarget: Vec2 | null;
}

export interface MappedAgentIntent {
  scientistStatuses: Record<ScientistId, ScientistCardInfo["status"]>;
  checkpoint: "screening" | "bias_arbitration" | null;
  prismaCompleted: boolean;
  overallStatusLabel: string;
  overallTone: "idle" | "working" | "alert" | "done" | "error";
}
