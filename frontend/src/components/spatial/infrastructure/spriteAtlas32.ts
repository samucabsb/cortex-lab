import * as THREE from "three";
import type { ScientistId } from "@/types";
import type { SpriteAtlasPort } from "../application/ports";
import type { ActorKind, ActorPose, FacingDir, SpritePalette } from "../domain/contracts";
import { SCIENTISTS, SCIENTIST_ORDER } from "../domain/worldLayout";

export const FRAME_SIZE = 32;
export const FRAME_GAP = 2;
export const SHEET_ORIGIN = 1;
export const SHEET_COLS = 4;
export const SHEET_ROWS = 6; // 0:down, 1:up, 2:left, 3:right, 4:work, 5:carry
export const SHEET_WIDTH = SHEET_ORIGIN * 2 + SHEET_COLS * FRAME_SIZE + (SHEET_COLS - 1) * FRAME_GAP;
export const SHEET_HEIGHT = SHEET_ORIGIN * 2 + SHEET_ROWS * FRAME_SIZE + (SHEET_ROWS - 1) * FRAME_GAP;

const OUTLINE = "#1E191C";

export const RESEARCHER_PALETTE: SpritePalette = {
  skin: "#ECC19B",
  skinShade: "#D09B70",
  hair: "#6B442C",
  hairShade: "#4B2D1B",
  coat: "#1D4ED8",
  coatShade: "#1E3A8A",
  shirt: "#F8FAFC",
  tieOrAccent: "#F59E0B",
  pants: "#1E293B",
  shoes: "#0F172A",
  glasses: "#334155",
  labCoat: false,
};

function drawFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  palette: SpritePalette,
  dir: FacingDir,
  step: number,
  mode: "walk" | "work" | "carry"
): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + x, oy + y, w, h);
  };

  const bob = mode === "walk" ? (step % 2 === 1 ? -1 : 0) : mode === "work" ? (step % 2 === 1 ? 1 : 0) : 0;
  const stride = mode === "walk" || mode === "carry" ? (step === 1 ? 1 : step === 3 ? -1 : 0) : 0;
  const y = (v: number) => v + bob;

  // Ground contact cushion (handled separately in 3D, keep sprite feet crisp at row 29..30)
  // --- LEGS & SHOES ---
  const leftLegOff = stride > 0 ? -1 : stride < 0 ? 1 : 0;
  const rightLegOff = -leftLegOff;

  if (dir === "down" || dir === "up") {
    // Left leg
    px(11, y(22), 4, 5 + leftLegOff, OUTLINE);
    px(12, y(22), 2, 4 + leftLegOff, palette.pants);
    px(11, y(26 + leftLegOff), 4, 3, OUTLINE);
    px(12, y(26 + leftLegOff), 2, 2, palette.shoes);

    // Right leg
    px(17, y(22), 4, 5 + rightLegOff, OUTLINE);
    px(18, y(22), 2, 4 + rightLegOff, palette.pants);
    px(17, y(26 + rightLegOff), 4, 3, OUTLINE);
    px(18, y(26 + rightLegOff), 2, 2, palette.shoes);
  } else {
    // Side legs (overlapping stride)
    const swing = stride * 2;
    px(13 - Math.max(0, swing), y(22), 5, 5, OUTLINE);
    px(14 - Math.max(0, swing), y(22), 3, 4, palette.pants);
    px(13 - Math.max(0, swing), y(27), 5, 2, palette.shoes);

    px(14 + Math.max(0, -swing), y(22), 5, 5, OUTLINE);
    px(15 + Math.max(0, -swing), y(22), 3, 4, palette.pants);
    px(14 + Math.max(0, -swing), y(27), 5, 2, palette.shoes);
  }

  // --- TORSO / COAT / LAB COAT ---
  if (dir === "down" || dir === "up") {
    px(9, y(14), 14, 9, OUTLINE);
    px(10, y(15), 12, 7, palette.coat);
    px(10, y(20), 12, 2, palette.coatShade);

    if (dir === "down") {
      // Shirt V-neck / lapel + badge or tie
      px(14, y(15), 4, 4, palette.shirt);
      px(15, y(16), 2, 4, palette.tieOrAccent);
      if (palette.labCoat) {
        px(10, y(15), 4, 8, palette.coat);
        px(18, y(15), 4, 8, palette.coat);
        px(13, y(16), 1, 6, palette.coatShade);
        px(18, y(16), 1, 6, palette.coatShade);
      }
      // Pocket / ID badge
      px(19, y(17), 2, 2, palette.tieOrAccent);
    } else {
      // Back shoulder seam
      px(11, y(16), 10, 1, palette.coatShade);
    }
  } else {
    px(11, y(14), 10, 9, OUTLINE);
    px(12, y(15), 8, 7, palette.coat);
    px(12, y(20), 8, 2, palette.coatShade);
    const lapelX = dir === "left" ? 12 : 18;
    px(lapelX, y(15), 2, 3, palette.shirt);
  }

  // --- ARMS ---
  if (mode === "work") {
    // Typing / analyzing forward
    const armShift = step % 2 === 0 ? 1 : 0;
    px(7, y(15 + armShift), 3, 5, OUTLINE);
    px(8, y(16 + armShift), 1, 3, palette.coat);
    px(8, y(18 + armShift), 2, 2, palette.skin);

    px(22, y(16 - armShift), 3, 5, OUTLINE);
    px(23, y(17 - armShift), 1, 3, palette.coat);
    px(22, y(19 - armShift), 2, 2, palette.skin);
  } else if (dir === "down" || dir === "up") {
    const armL = stride > 0 ? -1 : 0;
    const armR = stride < 0 ? -1 : 0;
    px(7, y(15 + armL), 3, 6, OUTLINE);
    px(8, y(16 + armL), 1, 3, palette.coat);
    px(8, y(19 + armL), 1, 2, palette.skin);

    px(22, y(15 + armR), 3, 6, OUTLINE);
    px(23, y(16 + armR), 1, 3, palette.coat);
    px(23, y(19 + armR), 1, 2, palette.skin);
  } else {
    const armX = dir === "left" ? 14 : 15;
    px(armX, y(15), 3, 6, OUTLINE);
    px(armX + 1, y(16), 1, 3, palette.coatShade);
    px(armX + 1, y(19), 1, 2, palette.skin);
  }

  // --- HEAD & HAIR ---
  px(9, y(3), 14, 12, OUTLINE);
  px(10, y(4), 12, 10, dir === "up" ? palette.hair : palette.skin);

  if (dir === "down") {
    // Hair top + sideburns
    px(10, y(4), 12, 4, palette.hair);
    px(10, y(4), 12, 1, palette.hairShade);
    px(10, y(7), 2, 3, palette.hair);
    px(20, y(7), 2, 3, palette.hair);
    // Slight forehead skin shade
    px(12, y(8), 8, 1, palette.skinShade);

    // Eyes
    px(12, y(9), 2, 2, "#1A1820");
    px(18, y(9), 2, 2, "#1A1820");
    px(12, y(9), 1, 1, "#FFFFFF");
    px(18, y(9), 1, 1, "#FFFFFF");

    // Glasses if present
    if (palette.glasses) {
      px(11, y(9), 4, 1, palette.glasses);
      px(17, y(9), 4, 1, palette.glasses);
      px(15, y(9), 2, 1, palette.glasses);
      px(11, y(11), 4, 1, palette.glasses);
      px(17, y(11), 4, 1, palette.glasses);
    }

    // Subtle mouth / chin shadow
    px(15, y(12), 2, 1, palette.skinShade);
  } else if (dir === "up") {
    px(10, y(4), 12, 10, palette.hair);
    px(12, y(5), 8, 2, palette.hairShade);
    px(11, y(12), 10, 2, palette.hairShade);
    px(14, y(13), 4, 1, palette.skinShade);
    if (palette.longHair) {
      px(10, y(13), 12, 4, palette.hairShade);
    }
  } else if (dir === "left") {
    px(10, y(4), 12, 4, palette.hair);
    px(16, y(7), 6, 6, palette.hair);
    px(18, y(9), 4, 4, palette.hairShade);
    px(12, y(9), 2, 2, "#1A1820");
    px(12, y(9), 1, 1, "#FFFFFF");
    if (palette.glasses) {
      px(11, y(9), 4, 1, palette.glasses);
      px(11, y(11), 4, 1, palette.glasses);
    }
    if (palette.longHair) {
      px(17, y(13), 4, 4, palette.hairShade);
    }
  } else {
    px(10, y(4), 12, 4, palette.hair);
    px(10, y(7), 6, 6, palette.hair);
    px(10, y(9), 4, 4, palette.hairShade);
    px(18, y(9), 2, 2, "#1A1820");
    px(19, y(9), 1, 1, "#FFFFFF");
    if (palette.glasses) {
      px(17, y(9), 4, 1, palette.glasses);
      px(17, y(11), 4, 1, palette.glasses);
    }
    if (palette.longHair) {
      px(11, y(13), 4, 4, palette.hairShade);
    }
  }

  // Long hair shoulders on front view
  if (dir === "down" && palette.longHair) {
    px(9, y(9), 2, 7, palette.hairShade);
    px(21, y(9), 2, 7, palette.hairShade);
  }

  // --- CARRIED SCIENTIFIC DOSSIER ---
  if (mode === "carry") {
    if (dir === "down") {
      px(12, y(16), 8, 6, OUTLINE);
      px(13, y(17), 6, 4, "#FFFDF7");
      px(13, y(17), 6, 1, "#D97706");
      px(14, y(19), 4, 1, "#94A3B8");
    } else if (dir === "left") {
      px(8, y(16), 6, 6, OUTLINE);
      px(9, y(17), 4, 4, "#FFFDF7");
      px(9, y(17), 4, 1, "#D97706");
    } else if (dir === "right") {
      px(18, y(16), 6, 6, OUTLINE);
      px(19, y(17), 4, 4, "#FFFDF7");
      px(19, y(17), 4, 1, "#D97706");
    }
  }
}

export function buildProceduralSpriteCanvas(palette: SpritePalette): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET_WIDTH;
  canvas.height = SHEET_HEIGHT;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const dirs: FacingDir[] = ["down", "up", "left", "right"];

  // Rows 0..3: walk cycles
  dirs.forEach((dir, row) => {
    for (let step = 0; step < SHEET_COLS; step++) {
      const ox = SHEET_ORIGIN + step * (FRAME_SIZE + FRAME_GAP);
      const oy = SHEET_ORIGIN + row * (FRAME_SIZE + FRAME_GAP);
      drawFrame(ctx, ox, oy, palette, dir, step, "walk");
    }
  });

  // Row 4: typing / analyzing at bench (facing down)
  for (let step = 0; step < SHEET_COLS; step++) {
    const ox = SHEET_ORIGIN + step * (FRAME_SIZE + FRAME_GAP);
    const oy = SHEET_ORIGIN + 4 * (FRAME_SIZE + FRAME_GAP);
    drawFrame(ctx, ox, oy, palette, "down", step, "work");
  }

  // Row 5: carrying dossier in 4 directions
  dirs.forEach((dir, col) => {
    const ox = SHEET_ORIGIN + col * (FRAME_SIZE + FRAME_GAP);
    const oy = SHEET_ORIGIN + 5 * (FRAME_SIZE + FRAME_GAP);
    drawFrame(ctx, ox, oy, palette, dir, 1, "carry");
  });

  return canvas;
}

export function renderActorPortraitDataUrl(actorId: ActorKind): string {
  if (typeof document === "undefined") return "";
  const palette =
    actorId === "researcher" ? RESEARCHER_PALETTE : SCIENTISTS[actorId].palette;
  const cv = document.createElement("canvas");
  cv.width = FRAME_SIZE;
  cv.height = FRAME_SIZE;
  const ctx = cv.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  drawFrame(ctx, 0, 0, palette, "down", 0, "walk");
  return cv.toDataURL();
}

export class SpriteAtlas32Manager implements SpriteAtlasPort {
  private textures = new Map<ActorKind, THREE.Texture>();
  private externalSheets: Partial<Record<ActorKind, string>>;

  constructor(externalSheets: Partial<Record<ActorKind, string>> = {}) {
    this.externalSheets = externalSheets;
  }

  public async prepare(): Promise<void> {
    const allActors: ActorKind[] = [...SCIENTIST_ORDER, "researcher"];
    await Promise.all(allActors.map((id) => this.loadActorTexture(id)));
  }

  private async loadActorTexture(id: ActorKind): Promise<THREE.Texture> {
    const existing = this.textures.get(id);
    if (existing) return existing;

    const palette = id === "researcher" ? RESEARCHER_PALETTE : SCIENTISTS[id].palette;
    const canvas = buildProceduralSpriteCanvas(palette);
    const tex: THREE.Texture = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    this.setTextureFrame(tex, "down", "idle", 0);
    this.textures.set(id, tex);

    // Optional external PNG override hook (must follow 4x6 32px + 2px gap or compatible 4x4 grid)
    const externalUrl = this.externalSheets[id];
    if (externalUrl) {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.crossOrigin = "anonymous";
          i.onload = () => resolve(i);
          i.onerror = reject;
          i.src = externalUrl;
        });
        tex.image = img;
        tex.needsUpdate = true;
      } catch {
        // Keep crisp procedural fallback automatically
      }
    }
    return tex;
  }

  public getTexture(id: ActorKind): THREE.Texture {
    const found = this.textures.get(id);
    if (found) return found;
    const palette = id === "researcher" ? RESEARCHER_PALETTE : SCIENTISTS[id].palette;
    const tex: THREE.Texture = new THREE.CanvasTexture(buildProceduralSpriteCanvas(palette));
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    this.setTextureFrame(tex, "down", "idle", 0);
    this.textures.set(id, tex);
    return tex;
  }

  public setTextureFrame(
    tex: THREE.Texture,
    facing: FacingDir,
    pose: ActorPose,
    walkPhase: number
  ): void {
    const imgW = (tex.image as { width?: number })?.width || SHEET_WIDTH;
    const imgH = (tex.image as { height?: number })?.height || SHEET_HEIGHT;
    const dirCol: Record<FacingDir, number> = { down: 0, up: 1, left: 2, right: 3 };

    let row = dirCol[facing];
    let col = 0;

    if (pose === "work") {
      row = 4;
      col = Math.floor(walkPhase) % SHEET_COLS;
    } else if (pose === "carry") {
      row = 5;
      col = dirCol[facing];
    } else if (pose === "walk") {
      col = Math.floor(walkPhase) % SHEET_COLS;
    } else {
      col = 0;
    }

    const px = SHEET_ORIGIN + col * (FRAME_SIZE + FRAME_GAP);
    const py = SHEET_ORIGIN + row * (FRAME_SIZE + FRAME_GAP);

    tex.repeat.set(FRAME_SIZE / imgW, FRAME_SIZE / imgH);
    tex.offset.set(px / imgW, 1 - (py + FRAME_SIZE) / imgH);
  }

  public dispose(): void {
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();
  }
}

export function getScientistSpriteMeta(id: ScientistId) {
  return SCIENTISTS[id];
}
