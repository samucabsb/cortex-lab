import * as THREE from "three";
import type { ScientistId } from "@/types";
import type { SceneRendererPort } from "../application/ports";
import type {
  ActorKind,
  CameraMode,
  EmoteKind,
  GraphicsQuality,
  LightingTheme,
  WorldVisualState,
} from "../domain/contracts";
import { LAB_OBSTACLES, SCIENTIST_ORDER } from "../domain/worldLayout";
import { buildLabWorld, type BuiltLabWorld } from "./labWorldBuilder";
import { LightingRig } from "./lightingRig";
import { SpriteAtlas32Manager } from "./spriteAtlas32";
import {
  SeeThroughController,
  createSpriteDepthMaterials,
  patchSpriteMaterial,
} from "./threeShaders";

interface ActorVisualHandle {
  id: ActorKind;
  mesh: THREE.Mesh;
  material: THREE.MeshLambertMaterial;
  texture: THREE.Texture;
  contactShadow: THREE.Mesh;
  feetWorld: THREE.Vector3;
  emoteSprite: THREE.Sprite;
  emoteMat: THREE.SpriteMaterial;
  lastEmote: EmoteKind;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 32;
  cv.height = 32;
  const ctx = cv.getContext("2d")!;
  const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  grad.addColorStop(0, "rgba(15, 23, 42, 0.42)");
  grad.addColorStop(0.65, "rgba(15, 23, 42, 0.16)");
  grad.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmoteTextures(): Record<Exclude<EmoteKind, "none"> | "player", THREE.CanvasTexture> {
  const makeBadge = (
    draw: (ctx: CanvasRenderingContext2D) => void
  ): THREE.CanvasTexture => {
    const cv = document.createElement("canvas");
    cv.width = 48;
    cv.height = 32;
    const ctx = cv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const pill = (ctx: CanvasRenderingContext2D, bg: string, border: string) => {
    ctx.fillStyle = border;
    ctx.fillRect(8, 2, 32, 22);
    ctx.fillStyle = bg;
    ctx.fillRect(10, 4, 28, 18);
    // Speech pointer
    ctx.fillStyle = border;
    ctx.fillRect(21, 24, 6, 3);
    ctx.fillStyle = bg;
    ctx.fillRect(22, 22, 4, 3);
  };

  return {
    working: makeBadge((ctx) => {
      pill(ctx, "#FFFDF8", "#1E293B");
      ctx.fillStyle = "#2563EB";
      ctx.fillRect(15, 11, 4, 4);
      ctx.fillRect(22, 11, 4, 4);
      ctx.fillRect(29, 11, 4, 4);
    }),
    done: makeBadge((ctx) => {
      pill(ctx, "#ECFDF5", "#047857");
      ctx.fillStyle = "#059669";
      ctx.fillRect(17, 13, 3, 3);
      ctx.fillRect(20, 15, 3, 3);
      ctx.fillRect(23, 12, 3, 3);
      ctx.fillRect(26, 9, 3, 3);
    }),
    alert: makeBadge((ctx) => {
      pill(ctx, "#FFFBEB", "#B45309");
      ctx.fillStyle = "#D97706";
      ctx.fillRect(22, 6, 4, 9);
      ctx.fillRect(22, 17, 4, 3);
    }),
    error: makeBadge((ctx) => {
      pill(ctx, "#FEF2F2", "#B91C1C");
      ctx.fillStyle = "#DC2626";
      ctx.fillRect(18, 7, 3, 3);
      ctx.fillRect(27, 7, 3, 3);
      ctx.fillRect(21, 10, 6, 5);
      ctx.fillRect(18, 15, 3, 3);
      ctx.fillRect(27, 15, 3, 3);
    }),
    player: makeBadge((ctx) => {
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(10, 8, 28, 14);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("VOCÊ", 24, 15);
    }),
  };
}

export class ThreeLabRenderer implements SceneRendererPort {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: BuiltLabWorld;
  private lighting: LightingRig;
  private seeThrough: SeeThroughController;
  private atlasManager: SpriteAtlas32Manager;

  private actorGeo: THREE.PlaneGeometry;
  private shadowGeo: THREE.CircleGeometry;
  private contactShadowTex: THREE.CanvasTexture;
  private emoteTextures: Record<Exclude<EmoteKind, "none"> | "player", THREE.CanvasTexture>;
  private actorHandles = new Map<ActorKind, ActorVisualHandle>();
  private obstacleBoxes: THREE.Box3[];

  private quality: GraphicsQuality = "high";
  private cameraMode: CameraMode = "overview";
  private zoom = 1.0;
  private elapsed = 0;
  private camFocus = new THREE.Vector3(0, 0.5, -0.4);
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _toCam = new THREE.Vector3();
  private readonly _occRay = new THREE.Ray();
  private readonly _occHit = new THREE.Vector3();
  private readonly _camOffset = new THREE.Vector3(0, 20.5, 23.0);

  constructor(externalSheets: Partial<Record<ActorKind, string>> = {}) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#EBE6DC");
    this.scene.fog = new THREE.Fog("#EBE6DC", 42, 85);

    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 200);

    this.world = buildLabWorld();
    this.scene.add(this.world.root);

    this.lighting = new LightingRig(this.scene);
    this.seeThrough = new SeeThroughController();
    this.seeThrough.registerRoot(this.world.seeThroughTargets);

    this.atlasManager = new SpriteAtlas32Manager(externalSheets);
    this.actorGeo = new THREE.PlaneGeometry(2.45, 2.45);
    this.actorGeo.translate(0, 1.12, 0);
    this.shadowGeo = new THREE.CircleGeometry(0.58, 16);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.contactShadowTex = createContactShadowTexture();
    this.emoteTextures = createEmoteTextures();

    this.obstacleBoxes = LAB_OBSTACLES.map(
      (b) =>
        new THREE.Box3(
          new THREE.Vector3(b.minX, 0, b.minZ),
          new THREE.Vector3(b.maxX, 3.2, b.maxZ)
        )
    );

    void this.atlasManager.prepare().then(() => {
      this.buildActors();
    });
    this.buildActors();
  }

  private buildActors(): void {
    const allActors: ActorKind[] = [...SCIENTIST_ORDER, "researcher"];
    for (const id of allActors) {
      if (this.actorHandles.has(id)) continue;

      const tex = this.atlasManager.getTexture(id);
      const feetWorld = new THREE.Vector3();
      const mat = new THREE.MeshLambertMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      patchSpriteMaterial(mat, feetWorld);

      const mesh = new THREE.Mesh(this.actorGeo, mat);
      const depthMats = createSpriteDepthMaterials(tex);
      mesh.customDepthMaterial = depthMats.depthMaterial;
      mesh.customDistanceMaterial = depthMats.distanceMaterial;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.renderOrder = 10;
      mesh.userData.actorId = id;
      this.scene.add(mesh);

      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(this.shadowGeo, shadowMat);
      contactShadow.position.y = 0.016;
      contactShadow.renderOrder = 2;
      this.scene.add(contactShadow);

      const emoteMat = new THREE.SpriteMaterial({
        map: id === "researcher" ? this.emoteTextures.player : this.emoteTextures.working,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const emoteSprite = new THREE.Sprite(emoteMat);
      emoteSprite.scale.set(1.25, 0.84, 1);
      emoteSprite.position.set(0, 2.55, 0);
      emoteSprite.renderOrder = 30;
      emoteSprite.visible = id === "researcher";
      this.scene.add(emoteSprite);

      this.actorHandles.set(id, {
        id,
        mesh,
        material: mat,
        texture: tex,
        contactShadow,
        feetWorld,
        emoteSprite,
        emoteMat,
        lastEmote: "none",
      });
    }
  }

  public mount(container: HTMLElement): void {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.shadowMap.enabled = this.quality === "high";
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.outline = "none";

    container.appendChild(this.renderer.domElement);
    this.resize();
  }

  public resize(): void {
    if (!this.container || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const dpr =
      this.quality === "high" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public setTheme(theme: LightingTheme): void {
    this.lighting.setTheme(theme);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.lighting.setQuality(quality);
    this.seeThrough.setEnabled(quality === "high");
    if (this.renderer) {
      this.renderer.shadowMap.enabled = quality === "high";
      this.resize();
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public zoomBy(factor: number): void {
    this.zoom = THREE.MathUtils.clamp(this.zoom * factor, 0.72, 1.55);
  }

  public pickFloorPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    if (!this.renderer) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);

    const hits = this._raycaster.intersectObject(this.world.floorMesh, false);
    if (hits.length === 0) return null;
    return { x: hits[0].point.x, z: hits[0].point.z };
  }

  public pickScientistAt(clientX: number, clientY: number): ScientistId | null {
    if (!this.renderer) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);

    const meshes = SCIENTIST_ORDER.map((id) => this.actorHandles.get(id)?.mesh).filter(
      (m): m is THREE.Mesh => Boolean(m)
    );
    const hits = this._raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.actorId as ScientistId) ?? null;
  }

  private updateCamera(state: WorldVisualState, dt: number): void {
    const baseDist = this._camOffset.length();
    const halfWidth =
      baseDist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;

    const targetWidth = this.cameraMode === "overview" ? 37.5 : 22.0;
    const fitScale = Math.max(1.0, targetWidth / (2 * Math.max(0.1, halfWidth)));
    const modeScale = this.cameraMode === "overview" ? 1.0 : 0.72;
    const totalScale = fitScale * modeScale * this.zoom;

    const player = state.actors.researcher.position;
    const goalX = this.cameraMode === "follow" ? THREE.MathUtils.clamp(player.x * 0.75, -10, 10) : 0;
    const goalZ = this.cameraMode === "follow" ? THREE.MathUtils.clamp(player.z * 0.65 - 0.5, -4, 3.5) : -0.4;

    const lerpRate = Math.min(1, dt * 6);
    this.camFocus.x += (goalX - this.camFocus.x) * lerpRate;
    this.camFocus.y = 0.5;
    this.camFocus.z += (goalZ - this.camFocus.z) * lerpRate;

    this.camera.position
      .copy(this.camFocus)
      .addScaledVector(this._camOffset, totalScale);
    this.camera.lookAt(this.camFocus);
  }

  private updateActorFeetDepth(handle: ActorVisualHandle, x: number, z: number): void {
    handle.feetWorld.set(x, 0.14, z);
    this._toCam.copy(this.camera.position).sub(handle.feetWorld).normalize();
    let margin = 1.45;
    this._occRay.set(handle.feetWorld, this._toCam);
    for (const box of this.obstacleBoxes) {
      if (box.containsPoint(handle.feetWorld)) continue;
      if (this._occRay.intersectBox(box, this._occHit)) {
        margin = Math.min(margin, Math.max(0, handle.feetWorld.distanceTo(this._occHit) - 0.08));
      }
    }
    handle.feetWorld.addScaledVector(this._toCam, margin);
  }

  public render(state: WorldVisualState, dtSeconds: number): void {
    if (!this.renderer) return;
    const dt = Math.min(Math.max(dtSeconds, 0), 0.1);
    this.elapsed += dt;

    this.updateCamera(state, dt);

    const allActors: ActorKind[] = [...SCIENTIST_ORDER, "researcher"];
    for (const id of allActors) {
      const actorState = state.actors[id];
      const handle = this.actorHandles.get(id);
      if (!actorState || !handle) continue;

      const bobOffset =
        actorState.pose === "carry"
          ? Math.abs(Math.sin(this.elapsed * 9)) * 0.07
          : 0;

      handle.mesh.position.set(actorState.position.x, bobOffset, actorState.position.z);
      handle.contactShadow.position.set(actorState.position.x, 0.016, actorState.position.z);

      this.atlasManager.setTextureFrame(
        handle.texture,
        actorState.facing,
        actorState.pose,
        actorState.walkPhase
      );
      this.updateActorFeetDepth(handle, actorState.position.x, actorState.position.z);

      if (id === "researcher") {
        handle.emoteSprite.position.set(
          actorState.position.x,
          2.65 + Math.sin(this.elapsed * 2.5) * 0.04,
          actorState.position.z
        );
      } else {
        if (actorState.emote !== handle.lastEmote) {
          handle.lastEmote = actorState.emote;
          if (actorState.emote === "none") {
            handle.emoteSprite.visible = false;
          } else {
            handle.emoteMat.map = this.emoteTextures[actorState.emote];
            handle.emoteMat.needsUpdate = true;
            handle.emoteSprite.visible = true;
          }
        }
        if (handle.emoteSprite.visible) {
          const floatY = Math.sin(this.elapsed * 3.8 + actorState.position.x) * 0.07;
          handle.emoteSprite.position.set(
            actorState.position.x,
            2.65 + floatY,
            actorState.position.z
          );
        }
      }
    }

    // Update click target & station indicator rings
    if (state.clickTarget) {
      this.world.clickMarker.visible = true;
      this.world.clickMarker.position.set(state.clickTarget.x, 0.025, state.clickTarget.z);
    } else {
      this.world.clickMarker.visible = false;
    }

    if (state.nearbyStation) {
      this.world.stationMarker.visible = true;
      this.world.stationMarker.position.set(
        state.nearbyStation.position.x,
        0.022,
        state.nearbyStation.position.z
      );
    } else {
      this.world.stationMarker.visible = false;
    }

    const hitlAlert = state.roomActivity.hitl_hub === "alert";
    this.world.animate(dt, this.elapsed, state.prismaCompleted, hitlAlert);
    this.lighting.update(dt, state.roomActivity);

    const playerHandle = this.actorHandles.get("researcher");
    if (playerHandle) {
      this.seeThrough.update(
        this.camera,
        this.renderer,
        playerHandle.mesh.position
      );
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.world.dispose();
    this.lighting.dispose();
    this.seeThrough.dispose();
    this.atlasManager.dispose();
    this.actorGeo.dispose();
    this.shadowGeo.dispose();
    this.contactShadowTex.dispose();
    for (const t of Object.values(this.emoteTextures)) t.dispose();

    for (const handle of this.actorHandles.values()) {
      handle.material.dispose();
      (handle.mesh.customDepthMaterial as THREE.Material | undefined)?.dispose();
      (handle.mesh.customDistanceMaterial as THREE.Material | undefined)?.dispose();
      (handle.contactShadow.material as THREE.Material).dispose();
      handle.emoteMat.dispose();
    }
    this.actorHandles.clear();

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.container = null;
  }
}
