import { FrontSide, type Side } from 'three'
import { boreShader, type Bore } from './openings'
import type { Palette } from './palette'
import { patchMaterial } from './patchMaterial'

interface MachineLook {
  readonly bores?: readonly Bore[]
  /** Set this to read the temperature from the height of each point, for machines this tall. */
  readonly height?: number
  readonly side?: Side
}

/**
 * One material for everything in `FACE`, so that the whole fixed part of a machine is one draw call.
 * Temperature runs from the inlet to the outlet.
 */
export function createMachineMaterial(palette: Palette, look: MachineLook = {}) {
  const holes = boreShader(look.bores ?? [])
  const heat = { value: [0.5, 0.5] }
  const material = patchMaterial(
    palette.create('shell', { side: look.side ?? FrontSide }),
    'outside',
    {
      key: 'machine',
      uniforms: {
        ...holes.uniforms,
        uHeatRamp: { value: palette.heatRamp },
        uHeatEnds: heat,
        uHeight: { value: look.height ?? 0 },
      },
      vertexHead: /* glsl */ `
      attribute float aFace;
      attribute float aAlong;
      uniform float uHeight;
      flat varying float vFace;
      varying float vAlong;`,
      vertexMain: /* glsl */ `
      vFace = aFace;
      vAlong = uHeight > 0.0 ? clamp(vPlace.y / uHeight, 0.0, 1.0) : aAlong;`,
      fragmentHead: /* glsl */ `
      flat varying float vFace;
      varying float vAlong;
      uniform sampler2D uHeatRamp;
      uniform float uHeatEnds[2];
      ${holes.fragmentHead}
      vec3 machineHeat() {
        float heat = mix(uHeatEnds[0], uHeatEnds[1], vAlong);
        return texture2D(uHeatRamp, vec2(clamp(heat, 0.004, 0.996), 0.5)).rgb;
      }
      bool isFace(float face) { return abs(vFace - face) < 0.5; }`,
      fragmentStart: holes.fragmentStart,
      colour: /* glsl */ `
      if (isFace(1.0)) diffuseColor.rgb = vec3(0.55, 0.60, 0.65);
      else if (isFace(2.0)) diffuseColor.rgb = mix(vec3(0.16, 0.19, 0.23), machineHeat(), 0.10);
      else if (isFace(3.0)) diffuseColor.rgb = mix(vec3(0.40), machineHeat(), 0.9) * 0.6;
      else if (isFace(4.0)) diffuseColor.rgb = vec3(0.030, 0.037, 0.048);
      else if (isFace(5.0)) diffuseColor.rgb = vec3(0.48, 0.53, 0.58);
      else if (isFace(6.0)) diffuseColor.rgb = vec3(0.17, 0.22, 0.28);
      else if (isFace(7.0)) diffuseColor.rgb = mix(vec3(0.50, 0.54, 0.58), machineHeat(), 0.18);
      else if (isFace(8.0)) diffuseColor.rgb = vec3(0.62, 0.36, 0.15);`,
      surface: /* glsl */ `
      if (isFace(1.0) || isFace(3.0)) { roughnessFactor *= 0.85; metalnessFactor = 0.45; }
      else if (isFace(2.0)) { roughnessFactor *= 1.1; metalnessFactor = 0.6; }
      else if (isFace(4.0)) { roughnessFactor = 0.45; metalnessFactor = 0.6; }
      else if (isFace(5.0)) { roughnessFactor = 0.26; metalnessFactor = 0.9; }
      else if (isFace(7.0)) { roughnessFactor = 0.42; metalnessFactor = 0.7; }
      else if (isFace(8.0)) { roughnessFactor = 0.38; metalnessFactor = 0.65; }`,
      emissive: /* glsl */ `
      if (isFace(3.0)) totalEmissiveRadiance += machineHeat() * 0.16;
      else if (isFace(7.0)) totalEmissiveRadiance += machineHeat() * 0.05;`,
    },
  )
  return {
    material,
    /** Positions on the heat scale, 0 to 1, where the coolant goes in and comes out. */
    update(inlet: number, outlet: number) {
      heat.value[0] = inlet
      heat.value[1] = outlet
    },
    dispose: () => material.dispose(),
  }
}
