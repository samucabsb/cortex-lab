import * as THREE from "three";
import type { GraphicsQuality, LightingTheme, RoomId } from "../domain/contracts";
import { ROOM_ZONES } from "../domain/worldLayout";

export interface RoomLampHandle {
  room: RoomId;
  light: THREE.PointLight;
  halo: THREE.Sprite;
  bulbMat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
}

function createGlowTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.3, "rgba(255, 232, 170, 0.55)");
  grad.addColorStop(1, "rgba(255, 210, 120, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LightingRig {
  public readonly skyLight: THREE.HemisphereLight;
  public readonly dirLight: THREE.DirectionalLight;
  public readonly roomLamps = new Map<RoomId, RoomLampHandle>();
  private readonly glowTex: THREE.CanvasTexture;
  private readonly nightSkyColor = new THREE.Color("#0A0D14");
  private readonly daySkyColor = new THREE.Color("#EBE6DC");
  private readonly nightHemiTop = new THREE.Color("#5268B2");
  private readonly dayHemiTop = new THREE.Color("#FFFDF9");
  private readonly nightHemiGround = new THREE.Color("#0F131F");
  private readonly dayHemiGround = new THREE.Color("#A69E92");
  private readonly nightDirColor = new THREE.Color("#8EA6EB");
  private readonly dayDirColor = new THREE.Color("#FFF3DE");
  private readonly alertColor = new THREE.Color("#F59E0B");
  private readonly warmLampColor = new THREE.Color("#FFC95A");
  private readonly dayLampColor = new THREE.Color("#FFF4D8");

  private theme: LightingTheme = "daylight";
  private nightBlend = 0; // 0 = daylight, 1 = night
  private elapsed = 0;
  private quality: GraphicsQuality = "high";
  private readonly _bgScratch = new THREE.Color();
  private readonly _lampScratch = new THREE.Color();

  constructor(private readonly scene: THREE.Scene) {
    this.glowTex = createGlowTexture();

    this.skyLight = new THREE.HemisphereLight("#FFFDF9", "#A69E92", 1.35);
    scene.add(this.skyLight);

    this.dirLight = new THREE.DirectionalLight("#FFF3DE", 1.6);
    this.dirLight.position.set(16, 28, 18);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    Object.assign(this.dirLight.shadow.camera, {
      left: -22,
      right: 22,
      top: 14,
      bottom: -14,
      near: 2,
      far: 80,
    });
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.04;
    scene.add(this.dirLight);

    // Room pendant lights + fixtures
    const fixtureMat = new THREE.MeshLambertMaterial({ color: "#272C36" });
    for (const zone of ROOM_ZONES) {
      const group = new THREE.Group();
      group.position.set(zone.lampPosition.x, 4.1, zone.lampPosition.z);

      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.36, 8),
        fixtureMat
      );
      shade.castShadow = false;
      shade.receiveShadow = false;
      shade.position.y = 0.2;
      group.add(shade);

      const bulbMat = new THREE.MeshBasicMaterial({ color: "#FFF4D8" });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bulbMat);
      bulb.position.y = 0.02;
      group.add(bulb);

      const light = new THREE.PointLight("#FFC95A", 8, 14, 1.5);
      light.position.set(0, -0.25, 0);
      light.castShadow = false;
      group.add(light);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: "#FFD475",
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.scale.set(3.2, 3.2, 1);
      halo.position.y = -0.15;
      group.add(halo);

      scene.add(group);
      this.roomLamps.set(zone.id, {
        room: zone.id,
        light,
        halo,
        bulbMat,
        baseColor: new THREE.Color(zone.accentHex),
      });
    }
  }

  public setTheme(theme: LightingTheme): void {
    this.theme = theme;
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.dirLight.castShadow = quality === "high";
  }

  public update(
    dt: number,
    roomActivity: Record<RoomId, "idle" | "working" | "alert" | "done">
  ): void {
    this.elapsed += dt;
    const targetNight = this.theme === "night" ? 1 : 0;
    const rate = Math.min(1, dt * 6);
    this.nightBlend += (targetNight - this.nightBlend) * rate;

    this._bgScratch.copy(this.daySkyColor).lerp(this.nightSkyColor, this.nightBlend);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this._bgScratch);
    } else {
      this.scene.background = this._bgScratch.clone();
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this._bgScratch);
      this.scene.fog.near = THREE.MathUtils.lerp(42, 26, this.nightBlend);
      this.scene.fog.far = THREE.MathUtils.lerp(85, 64, this.nightBlend);
    }

    this.skyLight.color
      .copy(this.dayHemiTop)
      .lerp(this.nightHemiTop, this.nightBlend);
    this.skyLight.groundColor
      .copy(this.dayHemiGround)
      .lerp(this.nightHemiGround, this.nightBlend);
    this.skyLight.intensity = THREE.MathUtils.lerp(1.35, 0.58, this.nightBlend);

    this.dirLight.color
      .copy(this.dayDirColor)
      .lerp(this.nightDirColor, this.nightBlend);
    this.dirLight.intensity = THREE.MathUtils.lerp(1.62, 0.52, this.nightBlend);

    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 4.2);

    for (const [roomId, handle] of this.roomLamps) {
      const state = roomActivity[roomId] ?? "idle";
      const baseDay = state === "working" ? 16 : state === "alert" ? 22 : 5;
      const baseNight =
        state === "working"
          ? 44
          : state === "alert"
          ? 34 + pulse * 22
          : state === "done"
          ? 32
          : 22;

      const targetIntensity = THREE.MathUtils.lerp(baseDay, baseNight, this.nightBlend);
      handle.light.intensity += (targetIntensity - handle.light.intensity) * Math.min(1, dt * 8);

      if (state === "alert") {
        this._lampScratch.copy(this.alertColor);
      } else if (state === "working") {
        this._lampScratch.copy(this.warmLampColor).lerp(handle.baseColor, 0.25);
      } else {
        this._lampScratch.copy(this.dayLampColor).lerp(this.warmLampColor, this.nightBlend);
      }

      handle.light.color.copy(this._lampScratch);
      handle.bulbMat.color.copy(this._lampScratch);

      const haloTarget =
        this.quality === "eco"
          ? 0
          : THREE.MathUtils.lerp(
              state === "idle" ? 0.08 : 0.22,
              state === "alert" ? 0.42 + pulse * 0.16 : state === "working" ? 0.38 : 0.26,
              this.nightBlend
            );
      handle.halo.material.opacity = haloTarget;
      handle.halo.material.color.copy(this._lampScratch);
    }
  }

  public dispose(): void {
    this.glowTex.dispose();
  }
}
