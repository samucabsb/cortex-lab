import * as THREE from "three";

const LAMP_WRAP = 0.55;

export function patchSpriteMaterial(
  material: THREE.MeshLambertMaterial,
  feetWorld: THREE.Vector3
): void {
  const uFeet = { value: feetWorld };
  material.userData.noSeeThrough = true;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFeet = uFeet;

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uFeet;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vec4 feetClip = projectionMatrix * viewMatrix * vec4(uFeet, 1.0);
if (abs(feetClip.w) > 0.0001) {
  gl_Position.z = (feetClip.z / feetClip.w) * gl_Position.w;
}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <lights_lambert_pars_fragment>",
        `#include <lights_lambert_pars_fragment>
void RE_Direct_Around(
  const in IncidentLight directLight,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in LambertMaterial material,
  inout ReflectedLight reflectedLight
) {
  float dotNL = saturate((dot(geometryNormal, directLight.direction) + ${LAMP_WRAP.toFixed(2)}) / ${(1 + LAMP_WRAP).toFixed(2)});
  reflectedLight.directDiffuse += dotNL * directLight.color * BRDF_Lambert(material.diffuseColor);
}`
      )
      .replace(
        "#include <lights_fragment_begin>",
        THREE.ShaderChunk.lights_fragment_begin.replace(
          /(NUM_POINT_LIGHTS > 0[\s\S]*?)RE_Direct\(/,
          "$1RE_Direct_Around("
        )
      );
  };

  material.customProgramCacheKey = () => "cortex-sprite-lit-feet-v1";
  material.needsUpdate = true;
}

export function createSpriteDepthMaterials(map: THREE.Texture) {
  const depthMaterial = new THREE.MeshDepthMaterial({
    map,
    alphaTest: 0.5,
    depthPacking: THREE.RGBADepthPacking,
  });
  const distanceMaterial = new THREE.MeshDistanceMaterial({
    map,
    alphaTest: 0.5,
  });
  return { depthMaterial, distanceMaterial };
}

export class SeeThroughController {
  private enabled = true;
  private patchedRefs = new Set<THREE.Material>();
  private uniforms = {
    uSeeCenter: { value: new THREE.Vector2() },
    uSeeRadius: { value: 1 },
    uSeeZ: { value: 0 },
    uSeeFloor: { value: 0 },
    uSeeKeep: { value: 0.44 },
    uSeeOn: { value: 0 },
  };

  private readonly _mid = new THREE.Vector3();
  private readonly _edge = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _size = new THREE.Vector2();

  public registerRoot(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        this.patchMaterial(mat);
      }
    });
  }

  private patchMaterial(mat: THREE.Material): void {
    if (this.patchedRefs.has(mat) || mat.userData.noSeeThrough || mat.transparent) {
      return;
    }
    if (
      !(
        mat instanceof THREE.MeshLambertMaterial ||
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshPhongMaterial
      )
    ) {
      return;
    }

    this.patchedRefs.add(mat);
    const prevCompile = mat.onBeforeCompile;

    mat.onBeforeCompile = (shader, renderer) => {
      prevCompile?.call(mat, shader, renderer);
      if (!this.enabled) return;

      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSeeWorld;")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
{
  vec4 seeWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    seeWorld = instanceMatrix * seeWorld;
  #endif
  vSeeWorld = (modelMatrix * seeWorld).xyz;
}`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vSeeWorld;
uniform vec2 uSeeCenter;
uniform float uSeeRadius, uSeeZ, uSeeFloor, uSeeKeep, uSeeOn;
const float SEE_BAYER[16] = float[16](
  0.0, 8.0, 2.0, 10.0,
  12.0, 4.0, 14.0, 6.0,
  3.0, 11.0, 1.0, 9.0,
  15.0, 7.0, 13.0, 5.0
);`
        )
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
if (uSeeOn > 0.5 && vSeeWorld.z > uSeeZ && vSeeWorld.y > uSeeFloor) {
  float seeD = distance(gl_FragCoord.xy, uSeeCenter) / uSeeRadius;
  if (seeD < 1.0) {
    float seeKeep = mix(uSeeKeep, 1.0, smoothstep(0.32, 1.0, seeD));
    ivec2 seeP = ivec2(mod(floor(gl_FragCoord.xy), 4.0));
    if ((SEE_BAYER[seeP.x + seeP.y * 4] + 0.5) / 16.0 >= seeKeep) discard;
  }
}`
        );
    };

    mat.customProgramCacheKey = () => `cortex-seethrough:${this.enabled ? 1 : 0}`;
    mat.needsUpdate = true;
  }

  public setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    this.uniforms.uSeeOn.value = 0;
    for (const mat of this.patchedRefs) {
      mat.needsUpdate = true;
    }
  }

  public update(
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    playerFeetWorld: THREE.Vector3
  ): void {
    if (!this.enabled) {
      this.uniforms.uSeeOn.value = 0;
      return;
    }

    this.uniforms.uSeeOn.value = 1;
    renderer.getDrawingBufferSize(this._size);
    this._mid.set(playerFeetWorld.x, playerFeetWorld.y + 1.15, playerFeetWorld.z);
    this._right.setFromMatrixColumn(camera.matrixWorld, 0);
    this._edge.copy(this._mid).addScaledVector(this._right, 2.25).project(camera);
    this._mid.project(camera);

    const cx = (this._mid.x * 0.5 + 0.5) * this._size.x;
    const cy = (this._mid.y * 0.5 + 0.5) * this._size.y;
    const ex = (this._edge.x * 0.5 + 0.5) * this._size.x;
    const ey = (this._edge.y * 0.5 + 0.5) * this._size.y;

    this.uniforms.uSeeCenter.value.set(cx, cy);
    this.uniforms.uSeeRadius.value = Math.max(1, Math.hypot(ex - cx, ey - cy));
    this.uniforms.uSeeZ.value = playerFeetWorld.z + 0.35;
    this.uniforms.uSeeFloor.value = playerFeetWorld.y + 0.25;
  }

  public dispose(): void {
    this.patchedRefs.clear();
  }
}
