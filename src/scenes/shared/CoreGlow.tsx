import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  type Color,
  CylinderGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
  type Group,
  type PointLight,
} from 'three'
import type { CoolantId } from '../../data/types'
import { CUT_GLSL, cutFaces, type Cut } from './cut'
import { createGlowColour } from './glowColour'
import { useStage } from './palette'
import type { Getter } from './types'
import { useDispose } from './useDispose'

interface CoreGlowProps {
  readonly coolant: CoolantId
  /** Radius and height of the fuel. */
  readonly radius: number
  readonly height: number
  /** Bottom of the fuel. */
  readonly y: number
  /** How far the light reaches: the inside radius of the vessel. */
  readonly reach: number
  readonly cut: Cut
  /** Fission rate, where 1 is rated power. */
  readonly getPower: Getter
  /** Brightness compared with other reactors. */
  readonly strength?: number
}

function createGlow(
  colour: Color,
  { radius, height, reach, cut }: Pick<CoreGlowProps, 'radius' | 'height' | 'reach' | 'cut'>,
  steps: number,
) {
  const faces = cutFaces(cut)
  const uniforms = {
    uColour: { value: colour },
    uPower: { value: 1 },
    uTime: { value: 0 },
    uSize: { value: new Vector3(radius, height, reach) },
    uCutNormals: { value: new Vector4(...faces.fromNormal, ...faces.toNormal) },
    uCutMode: { value: faces.mode as number },
    uEye: { value: new Vector3() },
  }
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vPoint;
      void main() {
        vPoint = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPoint;
      uniform vec3 uColour;
      uniform vec3 uSize;
      uniform vec3 uEye;
      uniform float uPower;
      uniform float uTime;
      ${CUT_GLSL}
      // Light in the open wedge. It is strongest next to the fuel and fades with distance from it.
      float lightAt(vec3 p) {
        float r = length(p.xz);
        float beyondSide = max(0.0, r - uSize.x);
        float beyondEnd = max(0.0, abs(p.y) - uSize.y * 0.5);
        float fromFace = max(0.0, cutDepth(p.xz));
        float away = length(vec3(beyondSide, beyondEnd, fromFace * 0.8));
        float middle = cos(clamp(p.y / uSize.y, -0.5, 0.5) * 2.4);
        float ripple = 1.0 + 0.12 * sin(p.y * 5.0 - uTime * 1.6 + r * 4.0) * sin(p.x * 6.0 + uTime * 0.7);
        // Brightest in the middle of the core, like the fuel itself.
        float centre = mix(0.25, 1.0, pow(max(0.0, 1.0 - r / uSize.z), 1.5));
        // Reach zero before the edge of the drawn cylinder, so that it has no outline.
        centre *= 1.0 - smoothstep(0.8, 0.98, r / uSize.z);
        centre *= 1.0 - smoothstep(0.62, 0.84, abs(p.y) / uSize.y);
        return exp(-away * 3.4 / uSize.x) * middle * centre * ripple;
      }
      void main() {
        vec3 ray = normalize(vPoint - uEye);
        // Leave the light's own cylinder on the far side.
        float a = dot(ray.xz, ray.xz);
        float b = dot(vPoint.xz, ray.xz);
        float c = dot(vPoint.xz, vPoint.xz) - uSize.z * uSize.z;
        float end = (-b + sqrt(max(0.0, b * b - a * c))) / max(a, 1e-4);
        // Stop at the cut faces, because the fuel behind them is solid.
        for (int i = 0; i < 2; i++) {
          vec2 n = i == 0 ? uCutNormals.xy : uCutNormals.zw;
          float towards = dot(n, ray.xz);
          if (uCutMode == 1 && towards < 0.0) end = min(end, max(0.0, -dot(n, vPoint.xz) / towards));
        }
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float stride = end / float(STEPS);
        float total = 0.0;
        for (int i = 0; i < STEPS; i++) {
          vec3 p = vPoint + ray * stride * (float(i) + jitter);
          if (cutDepth(p.xz) > 0.0) total += lightAt(p);
        }
        total *= stride / uSize.x;
        gl_FragColor = vec4(uColour * total * uPower * 0.65, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    defines: { STEPS: steps },
  })
  return {
    material,
    update(power: number, time: number, eye: Vector3) {
      uniforms.uPower.value = power
      uniforms.uTime.value = time
      uniforms.uEye.value.copy(eye)
    },
    dispose: () => material.dispose(),
  }
}

/**
 * The light that comes from the core: a soft glow in the open wedge, and a real light that shines on
 * the vessel around it. Both follow the power.
 */
export function CoreGlow({
  coolant,
  radius,
  height,
  y,
  reach,
  cut,
  getPower,
  strength = 1,
}: CoreGlowProps) {
  const { lowGraphics, reducedMotion } = useStage()
  const colour = useMemo(() => createGlowColour(coolant), [coolant])
  const glow = useMemo(
    () => createGlow(colour, { radius, height, reach, cut }, lowGraphics ? 6 : 14),
    [colour, radius, height, reach, cut, lowGraphics],
  )
  const geometry = useMemo(
    () => new CylinderGeometry(reach * 0.995, reach * 0.995, height * 1.7, 48, 1),
    [reach, height],
  )
  useDispose(glow, geometry)

  const group = useRef<Group>(null)
  const inner = useRef<PointLight>(null)
  const eye = useMemo(() => new Vector3(), [])
  useFrame(({ camera, clock }) => {
    const power = Math.max(0, getPower()) * strength
    if (group.current) group.current.worldToLocal(eye.copy(camera.position))
    glow.update(power, reducedMotion ? 0 : clock.elapsedTime, eye)
    if (inner.current) inner.current.intensity = 3.8 * power
  })

  return (
    <group ref={group} position-y={y + height / 2}>
      {cut.sweep > 0 && (
        <mesh geometry={geometry} material={glow.material} renderOrder={10} raycast={() => null} />
      )}
      {/* No fall-off near the light, because it stands inside the fuel and would burn out one spot. */}
      <pointLight ref={inner} color={colour} distance={reach * 2.6} decay={0} />
    </group>
  )
}
