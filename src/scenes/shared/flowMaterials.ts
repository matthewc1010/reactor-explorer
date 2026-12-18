import {
  BufferGeometry,
  ClampToEdgeWrapping,
  ConeGeometry,
  DataTexture,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MeshStandardMaterial,
  NearestFilter,
  OctahedronGeometry,
  RGBAFormat,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three'
import type { CoolantLook, Phase } from './coolantLook'
import { advance } from './motion'
import type { Palette } from './palette'
import { patchMaterial } from './patchMaterial'
import { pipeFrames, type FlowPath, type Point3 } from './pipePath'
import { join, pin } from './solids'

/** Inside and outside radius of the space that the flow fills, in metres. */
export type FlowRadius = readonly [inner: number, outer: number]

/** Distance after which the pattern in the body repeats. Both layers of noise fit it exactly. */
const BODY_PERIOD_M = 20
/** Particles run at 6/8 to 10/8 of the flow speed, so they all line up again after 8 lengths. */
const PARTICLE_STEPS = 8

/** Values that change every frame, shared by the body and the particles of one flow. */
export function createFlowState(palette: Palette, look: CoolantLook, length: number) {
  const uniforms = {
    uHeatRamp: { value: palette.heatRamp },
    uFlowNoise: { value: palette.flowNoise },
    uColour: { value: look.colour },
    uHeatIn: { value: 0.5 },
    uHeatOut: { value: 0.5 },
    uLength: { value: length },
    uBodyTravel: { value: 0 },
    uParticleTravel: { value: 0 },
    /** 1 at rated flow. Changes brightness and the length of particles, never their place. */
    uRate: { value: 0 },
  }
  return {
    uniforms,
    /** Safe to call every frame. `speed` is in m/s. */
    update(rate: number, speed: number, deltaS: number, heatIn: number, heatOut: number) {
      const period = length * PARTICLE_STEPS
      uniforms.uRate.value = Math.min(1.5, rate)
      uniforms.uHeatIn.value = heatIn
      uniforms.uHeatOut.value = heatOut
      uniforms.uBodyTravel.value = advance(uniforms.uBodyTravel.value, speed, deltaS, BODY_PERIOD_M)
      uniforms.uParticleTravel.value = advance(
        uniforms.uParticleTravel.value,
        speed,
        deltaS,
        period,
      )
    },
  }
}

export type FlowState = ReturnType<typeof createFlowState>

/** Moving streaks in a liquid, faint lines in a gas, and rolling clouds in steam. */
const BODY_COLOUR: Record<Phase, string> = {
  liquid: /* glsl */ `
    diffuseColor.rgb = mix(uColour * 0.55, uColour, streak);
    diffuseColor.rgb = mix(diffuseColor.rgb, flowHeat(), uHeatShow * line);
    diffuseColor.a = min(1.0, opacity + 0.35 * rim + 0.25 * line);`,
  gas: /* glsl */ `
    diffuseColor.rgb = mix(uColour, flowHeat(), uHeatShow);
    diffuseColor.a = opacity + 0.22 * line + 0.25 * rim;`,
  steam: /* glsl */ `
    diffuseColor.rgb = mix(uColour * vec3(0.46, 0.56, 0.72), uColour, cloud);
    diffuseColor.rgb = mix(diffuseColor.rgb, flowHeat(), uHeatShow);
    diffuseColor.a = mix(0.5, 0.97, cloud) + 0.12 * rim;`,
}

const BODY_LIGHT: Record<Phase, string> = {
  liquid:
    'diffuseColor.rgb * uLight + mix(uColour, flowHeat(), min(1.0, uHeatShow * 1.6)) * line * 0.3 + uColour * rim * 0.22',
  gas: 'diffuseColor.rgb * (uLight + line * 0.4 + rim * 0.12)',
  steam: 'diffuseColor.rgb * uLight * (0.3 + 1.4 * cloud)',
}

export function createBodyMaterial({ uniforms }: FlowState, look: CoolantLook, phase: Phase) {
  return patchMaterial(
    new MeshStandardMaterial({
      transparent: true,
      depthWrite: look.cover > 0.9,
      roughness: look.roughness,
      metalness: look.metalness,
      envMapIntensity: phase === 'liquid' ? 1 : 0.3,
    }),
    'outside',
    {
      key: `flow-${phase}`,
      uniforms: {
        ...uniforms,
        uCover: { value: look.cover },
        uLight: { value: look.light },
        uHeatShow: { value: look.heat },
      },
      vertexHead: 'varying vec2 vFlow;',
      vertexMain: 'vFlow = uv;',
      fragmentHead: /* glsl */ `
        varying vec2 vFlow;
        uniform sampler2D uHeatRamp;
        uniform sampler2D uFlowNoise;
        uniform vec3 uColour;
        uniform float uHeatIn;
        uniform float uHeatOut;
        uniform float uLength;
        uniform float uBodyTravel;
        uniform float uRate;
        uniform float uCover;
        uniform float uLight;
        uniform float uHeatShow;
        float streak;
        float line;
        float cloud;
        float rim;
        vec3 flowHeat() {
          float heat = mix(uHeatIn, uHeatOut, clamp(vFlow.y / uLength, 0.0, 1.0));
          return texture2D(uHeatRamp, vec2(clamp(heat, 0.004, 0.996), 0.5)).rgb;
        }`,
      fragmentStart: /* glsl */ `
        float slow = texture2D(uFlowNoise, vec2(vFlow.x * 3.0, (vFlow.y - uBodyTravel) * 0.25)).g;
        float fast = texture2D(uFlowNoise, vec2(vFlow.x * 5.0 + 0.37, (vFlow.y - uBodyTravel * 1.5) * 0.4)).g;
        float moving = smoothstep(0.0, 0.25, uRate);
        streak = smoothstep(0.25, 0.8, slow);
        line = smoothstep(0.54, 0.70, slow * 0.45 + fast * 0.55) * mix(0.25, 1.0, moving);
        // The same noise squeezed along the pipe, so that it makes round puffs instead of streaks.
        float puff = texture2D(uFlowNoise, vec2(vFlow.x * 2.0 + 0.21, (vFlow.y - uBodyTravel) * 1.4)).g;
        float puffs = texture2D(uFlowNoise, vec2(vFlow.x * 3.0, (vFlow.y - uBodyTravel * 1.5) * 2.2)).g;
        cloud = smoothstep(0.26, 0.84, puff * 0.6 + puffs * 0.4) * mix(0.75, 1.0, moving);
        rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);`,
      colour: `float opacity = uCover; ${BODY_COLOUR[phase]}`,
      emissive: `totalEmissiveRadiance += ${BODY_LIGHT[phase]};`,
    },
  )
}

/** Samples of a path for the graphics card: place and radius, then direction, then facing. */
function createPathTexture(
  path: FlowPath,
  towards: Point3,
  radiusAt: (share: number) => FlowRadius,
  samples = 96,
): DataTexture {
  const data = new Float32Array(samples * 3 * 4)
  const distances = Array.from({ length: samples }, (_, i) => (path.length * i) / (samples - 1))
  pipeFrames(path, distances, towards).forEach(({ place, direction, facing }, i) => {
    const [inner, outer] = radiusAt(i / (samples - 1))
    data.set([...place.toArray(), outer], i * 4)
    data.set([...direction.toArray(), inner], (samples + i) * 4)
    data.set([...facing.toArray(), 0], (samples * 2 + i) * 4)
  })
  const texture = new DataTexture(data, samples, 3, RGBAFormat, FloatType)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.wrapS = ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}

/** A sphere around the whole path, so that the graphics card can skip flow that is off screen. */
function boundsOf(path: FlowPath, radius: number): Sphere {
  const places: Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const place = new Vector3()
    path.at((path.length * i) / 24, place, new Vector3())
    places.push(place)
  }
  const sphere = new Sphere().setFromPoints(places)
  sphere.radius += radius
  return sphere
}

interface ParticleOptions {
  readonly path: FlowPath
  readonly towards: Point3
  readonly radiusAt: (share: number) => FlowRadius
  readonly largestRadius: number
  /** Particle sizes are a share of this length, in metres. */
  readonly grain: number
  /** Whole turns around the path from start to end, for flow that swirls. */
  readonly turns: number
  readonly look: CoolantLook
  readonly phase: Phase
  /** Where each particle starts, as a share of the path. */
  readonly starts: readonly number[]
  /**
   * `moving` is a stream of small particles. `still` is a row of arrows that do not move: they grow with
   * the flow and vanish without it, for visitors who asked for less motion.
   */
  readonly kind: 'moving' | 'still'
}

/** An arrow that points along +y, 1 long. */
function arrowGeometry(): BufferGeometry {
  const head = new ConeGeometry(0.3, 0.48, 10)
  head.deleteAttribute('uv')
  head.translate(0, 0.26, 0)
  return join([head, pin([0, 0], 0.11, -0.5, 0.04, 8)])
}

/**
 * Particles that the graphics card moves along the path by itself. Each frame only sets one number for
 * the whole stream.
 */
export function createParticles({ uniforms }: FlowState, options: ParticleOptions) {
  const { path, towards, radiusAt, largestRadius, grain, turns, look, phase, starts, kind } =
    options
  const count = starts.length
  const still = kind === 'still'
  const shape = still ? arrowGeometry() : new OctahedronGeometry(1, 0)
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', shape.getAttribute('position'))
  geometry.setAttribute('normal', shape.getAttribute('normal'))
  geometry.setIndex(shape.getIndex())
  geometry.instanceCount = count
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    // Steps of the golden ratio spread particles evenly without visible rows.
    const a = (i * 0.618034) % 1
    const b = (i * 0.754878) % 1
    const c = (i * 0.569841) % 1
    seeds.set(still ? [starts[i]!, 0, 0, 0.5] : [starts[i]!, Math.sqrt(a), b, c], i * 4)
  }
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4))
  geometry.boundingSphere = boundsOf(path, largestRadius)
  shape.dispose()

  const pathTexture = createPathTexture(path, towards, radiusAt)
  const size = grain * (still ? 1.15 : look.size)
  const material = new ShaderMaterial({
    uniforms: {
      ...uniforms,
      uPath: { value: pathTexture },
      uSize: { value: size },
      uStretch: { value: look.stretch },
      uTurns: { value: turns },
    },
    defines: still ? { STILL: '' } : {},
    // Arrows must show through the coolant in front of them.
    transparent: still,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform sampler2D uPath;
      uniform float uSize;
      uniform float uStretch;
      uniform float uTurns;
      uniform float uLength;
      uniform float uParticleTravel;
      uniform float uRate;
      varying float vShare;
      varying float vLit;
      vec4 pathAt(float share, int row) {
        float x = clamp(share, 0.0, 1.0) * float(textureSize(uPath, 0).x - 1);
        int i = int(min(floor(x), float(textureSize(uPath, 0).x - 2)));
        return mix(texelFetch(uPath, ivec2(i, row), 0), texelFetch(uPath, ivec2(i + 1, row), 0), x - float(i));
      }
      void main() {
        #ifdef STILL
          float share = aSeed.x;
          float scale = uRate < 0.01 ? 0.0 : mix(0.45, 1.0, min(uRate, 1.0));
        #else
          // Faster in the middle than at the wall. Whole steps, so that the stream repeats without a jump.
          float pace = floor(10.5 - 4.0 * aSeed.y * aSeed.y) / 8.0;
          float share = fract(aSeed.x + uParticleTravel / uLength * pace);
          float scale = mix(0.6, 1.3, aSeed.w) * smoothstep(0.0, 0.03, share) * smoothstep(1.0, 0.97, share);
        #endif
        vec4 place = pathAt(share, 0);
        vec4 along = pathAt(share, 1);
        vec3 direction = normalize(along.xyz);
        vec3 facing = normalize(pathAt(share, 2).xyz);
        vec3 side = cross(direction, facing);
        float angle = (aSeed.z + uTurns * share) * 6.2831853;
        float out_ = mix(along.w, place.w * 0.9, aSeed.y);
        vec3 centre = place.xyz + (facing * cos(angle) + side * sin(angle)) * out_;
        #ifdef STILL
          float long_ = scale * uSize * 1.5;
          // On the surface, because some coolants hide what is inside them.
          centre += facing * place.w;
        #else
          float long_ = scale * uSize * (1.0 + uStretch * min(uRate, 1.2));
        #endif
        // Minus side, or the shape would be a mirror image and turn inside out.
        vec3 local = facing * position.x * scale * uSize - side * position.z * scale * uSize
          + direction * position.y * long_;
        vec3 n = normalize(facing * normal.x - side * normal.z + direction * normal.y * 0.3);
        vShare = share;
        vLit = 0.65 + 0.35 * dot(normalize(normalMatrix * n), normalize(vec3(-0.4, 0.7, 0.6)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(centre + local, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uHeatRamp;
      uniform vec3 uColour;
      uniform float uHeatIn;
      uniform float uHeatOut;
      uniform float uRate;
      varying float vShare;
      varying float vLit;
      void main() {
        float heat = clamp(mix(uHeatIn, uHeatOut, vShare), 0.004, 0.996);
        vec3 colour = mix(uColour, texture2D(uHeatRamp, vec2(heat, 0.5)).rgb, HEAT_SHARE);
        #ifdef STILL
          colour = ARROW_COLOUR;
        #else
          colour = mix(colour, vec3(1.0), 0.18) * mix(0.55, 1.25, min(uRate, 1.0));
        #endif
        gl_FragColor = vec4(colour * vLit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  // Gas keeps its pale colour. Liquids show more of the temperature.
  material.defines.HEAT_SHARE = phase === 'liquid' ? '0.55' : '0.2'
  // Light arrows on clear liquids, and dark ones on gas, steam and shiny metal.
  material.defines.ARROW_COLOUR =
    phase === 'liquid' && look.cover < 0.9 ? 'vec3(0.85)' : 'vec3(0.02, 0.06, 0.13)'
  return {
    geometry,
    material,
    dispose() {
      geometry.dispose()
      material.dispose()
      pathTexture.dispose()
    },
  }
}
