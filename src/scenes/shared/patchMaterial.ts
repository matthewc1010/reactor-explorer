import { ShaderChunk, type IUniform, type Material } from 'three'

/**
 * Adds our own steps to a built-in three.js material, so that parts keep the full lighting model.
 * Every patched shader can read `vPart` (position inside one part) and `vPlace` (position inside the
 * whole group, with instances in their places), both in metres.
 */
export interface ShaderPatch {
  /** Two patches with the same key must have the same code. */
  readonly key: string
  readonly uniforms?: Readonly<Record<string, IUniform>>
  readonly vertexHead?: string
  readonly vertexMain?: string
  readonly fragmentHead?: string
  /** Runs first. Use it to `discard`. */
  readonly fragmentStart?: string
  /** May change `diffuseColor`. */
  readonly colour?: string
  /** May change `roughnessFactor` and `metalnessFactor`. */
  readonly surface?: string
  /** May change `totalEmissiveRadiance`. */
  readonly emissive?: string
}

/**
 * Only the main light casts shadows, to keep the scene fast. So each metal says where it is, and
 * ignores the lights that a wall would block: the core light outside, and the rim lights inside.
 */
export type Place = 'inside' | 'outside'

const LIGHTS: Record<Place, string> = {
  outside: ShaderChunk.lights_fragment_begin.replace(
    '( NUM_POINT_LIGHTS > 0 ) && defined',
    '( 0 > 1 ) && defined',
  ),
  inside: ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    #if UNROLLED_LOOP_INDEX > 0
      directLight.color = vec3( 0.0 );
    #endif`,
  ),
}

export function patchMaterial<M extends Material>(
  material: M,
  place: Place,
  patch: ShaderPatch = { key: 'plain' },
): M {
  material.customProgramCacheKey = () => `${place}-${patch.key}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, patch.uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPart;
        varying vec3 vPlace;
        ${patch.vertexHead ?? ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPart = position;
        vPlace = position;
        #ifdef USE_INSTANCING
          vPlace = (instanceMatrix * vec4(position, 1.0)).xyz;
        #endif
        ${patch.vertexMain ?? ''}`,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      LIGHTS[place],
    )
    const after = (chunk: string, code: string | undefined) => {
      if (!code) return
      shader.fragmentShader = shader.fragmentShader.replace(
        `#include <${chunk}>`,
        `#include <${chunk}>\n{ ${code} }`,
      )
    }
    after('clipping_planes_fragment', patch.fragmentStart)
    after('color_fragment', patch.colour)
    after('metalnessmap_fragment', patch.surface)
    after('emissivemap_fragment', patch.emissive)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPart;
      varying vec3 vPlace;
      ${patch.fragmentHead ?? ''}`,
    )
  }
  return material
}
