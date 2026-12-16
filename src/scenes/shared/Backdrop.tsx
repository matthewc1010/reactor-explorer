import { useMemo } from 'react'
import { Color, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import { useFrame } from '@react-three/fiber'
import { patchMaterial } from './patchMaterial'
import { useDispose } from './useDispose'

function createSky() {
  const uniforms = { uSize: { value: new Vector2(1, 1) } }
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      ...uniforms,
      uEdge: { value: new Color('#04070d') },
      uMiddle: { value: new Color('#16243a') },
    },
    vertexShader: /* glsl */ `
      void main() { gl_Position = vec4(position.xy * 2.0, 1.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec2 uSize;
      uniform vec3 uEdge;
      uniform vec3 uMiddle;
      float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec2 p = gl_FragCoord.xy / uSize - vec2(0.5, 0.56);
        p.x *= min(1.0, uSize.x / uSize.y);
        float light = exp(-dot(p, p) * 5.5);
        vec3 colour = mix(uEdge, uMiddle, light);
        // A little noise hides the bands that slow dark gradients show.
        colour += (noise(gl_FragCoord.xy) - 0.5) / 400.0;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  return {
    material,
    resize(width: number, height: number) {
      uniforms.uSize.value.set(width, height)
    },
    dispose: () => material.dispose(),
  }
}

/** A deep navy wall with soft light behind the subject. Fixed to the screen. */
export function Backdrop() {
  const sky = useMemo(() => createSky(), [])
  const geometry = useMemo(() => new PlaneGeometry(1, 1), [])
  useDispose(sky, geometry)
  useFrame(({ gl }) => {
    const ratio = gl.getPixelRatio()
    sky.resize(gl.domElement.width || ratio, gl.domElement.height || ratio)
  })
  return (
    <mesh
      geometry={geometry}
      material={sky.material}
      frustumCulled={false}
      renderOrder={-100}
      raycast={() => null}
    />
  )
}

interface FloorProps {
  readonly y: number
  /** Radius of the object that stands on the floor. Rings and shade are sized from it. */
  readonly radius: number
}

/** A dark floor with fine survey rings. It fades into the background and takes shadows. */
export function Floor({ y, radius }: FloorProps) {
  const geometry = useMemo(() => new PlaneGeometry(2, 2), [])
  const material = useMemo(
    () =>
      patchMaterial(
        new MeshStandardMaterial({
          color: '#0a0f17',
          roughness: 1,
          metalness: 0,
          envMapIntensity: 0.22,
          transparent: true,
          depthWrite: false,
        }),
        'outside',
        {
          key: 'floor',
          fragmentHead: /* glsl */ `
            float ringLine(float value, float width) {
              float d = abs(fract(value - 0.5) - 0.5) / max(fwidth(value), 1e-4);
              return 1.0 - smoothstep(width - 0.5, width + 0.5, d);
            }`,
          colour: /* glsl */ `
            // In plan, 1 is the edge of the floor and the subject has radius 0.16.
            float r = length(vPart.xy);
            float fade = 1.0 - smoothstep(0.2, 0.95, r);
            float contact = smoothstep(0.1, 0.27, r);
            diffuseColor.rgb *= mix(0.12, 1.0, contact);
            diffuseColor.a = fade * fade;`,
          emissive: /* glsl */ `
            float r = length(vPart.xy);
            float fade = 1.0 - smoothstep(0.2, 0.9, r);
            float turn = atan(vPart.y, vPart.x) / 6.2831853;
            float rings = ringLine(r / 0.12, 0.6) * step(0.2, r);
            float ticks = ringLine(turn * 72.0, 0.6) * step(0.36, r) * step(r, 0.372);
            totalEmissiveRadiance += vec3(0.10, 0.22, 0.34) * (rings * 0.5 + ticks * 0.8) * fade;`,
        },
      ),
    [],
  )
  useDispose(geometry, material)
  return (
    <mesh
      geometry={geometry}
      material={material}
      position-y={y}
      rotation-x={-Math.PI / 2}
      scale={radius / 0.16}
      receiveShadow
      renderOrder={-50}
      raycast={() => null}
    />
  )
}
