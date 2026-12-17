import { type Color, DoubleSide, FrontSide, MeshStandardMaterial, Vector3, Vector4 } from 'three'
import { CUT_GLSL, cutFaces, type Cut } from './cut'
import { createHeatRamp } from './heat'
import { markCutForHits } from './hits'
import { patchMaterial } from './patchMaterial'

interface FuelLook {
  readonly glow: Color
  /** Radius of the whole core, so that the middle can be hotter than the edge. */
  readonly coreRadius: number
  readonly height: number
  readonly cut: Cut
  /** Opens the fuel this far behind the cut. */
  readonly openBehind: number
}

/**
 * One material for every part of a fuel assembly. It works out the heat at each point from the usual
 * shape of a core, hottest in the middle, and opens the assemblies that the cut goes through. Where a
 * pin is cut open, the pellets show inside their metal tube.
 */
export function createFuelMaterials({ glow, coreRadius, height, cut, openBehind }: FuelLook) {
  const ramp = createHeatRamp()
  const faces = cutFaces(cut)
  const uniforms = {
    uHeatRamp: { value: ramp },
    uGlow: { value: glow },
    uPower: { value: 1 },
    uHeat: { value: 0.5 },
    uCore: { value: new Vector3(coreRadius, height, 0) },
    uCutNormals: { value: new Vector4(...faces.fromNormal, ...faces.toNormal) },
    uCutMode: { value: faces.mode as number },
    uOpenBehind: { value: openBehind },
  }
  const make = (sliced: boolean) =>
    patchMaterial(
      new MeshStandardMaterial({
        color: '#ffffff',
        metalness: 0.75,
        roughness: 0.36,
        envMapIntensity: 0.3,
        side: sliced ? DoubleSide : FrontSide,
      }),
      'outside',
      {
        key: sliced ? 'fuel-sliced' : 'fuel-whole',
        uniforms,
        vertexHead: 'attribute float aKind; flat varying float vKind; varying vec3 vSide;',
        vertexMain: 'vKind = aKind; vSide = normal;',
        fragmentHead: /* glsl */ `
          flat varying float vKind;
          varying vec3 vSide;
          uniform sampler2D uHeatRamp;
          uniform vec3 uGlow;
          uniform vec3 uCore;
          uniform float uPower;
          uniform float uHeat;
          uniform float uOpenBehind;
          ${CUT_GLSL}
          float coreShape() {
            float up = clamp(vPart.y / uCore.y, 0.0, 1.0) - 0.5;
            float out_ = min(length(vPlace.xz) / uCore.x, 1.0);
            return cos(up * 2.55) * cos(out_ * 1.15);
          }
          float localHeat() { return uHeat * mix(0.35, 1.0, coreShape()); }
          vec3 heatScale(float heat) { return texture2D(uHeatRamp, vec2(clamp(heat, 0.004, 0.996), 0.5)).rgb; }
          bool isOpenPin() { return vKind < 0.5 && !gl_FrontFacing; }
          // Distance from the middle of a pin that is cut open: 0 in the middle, 1 at the edge.
          float acrossPin() {
            vec2 p = vPlace.xz;
            vec2 face = dot(uCutNormals.xy, p) > dot(uCutNormals.zw, p) ? uCutNormals.xy : uCutNormals.zw;
            vec2 side = normalize(vSide.xz);
            return sqrt(max(0.0, 1.0 - pow(dot(side, face), 2.0)));
          }`,
        fragmentStart: /* glsl */ `
          ${sliced ? 'if (cutDepth(vPlace.xz) > -uOpenBehind) discard;' : ''}
          // A flat side seen exactly edge-on has no reliable depth, and would show through the vessel.
          if (vKind > 0.5 && abs(dot(normalize(vNormal), normalize(vViewPosition))) < 0.006) discard;`,
        colour: /* glsl */ `
          vec3 heat = heatScale(localHeat());
          if (vKind < 0.5) diffuseColor.rgb = mix(vec3(0.16, 0.18, 0.20), heat * 0.6, 0.6);
          else if (vKind < 1.5) diffuseColor.rgb = vec3(0.22, 0.25, 0.28);
          else if (vKind < 2.5) diffuseColor.rgb = mix(vec3(0.30, 0.33, 0.37), heat, 0.2);
          else diffuseColor.rgb = vec3(0.0);
          if (isOpenPin()) diffuseColor.rgb = acrossPin() > 0.78 ? vec3(0.14) : vec3(0.02);
          else if (!gl_FrontFacing) diffuseColor.rgb *= vPart.y > 0.0 && vPart.y < uCore.y ? 0.45 : 1.3;`,
        // Cut pellets and the water in open tubes are not shiny.
        surface: 'if (!gl_FrontFacing) { metalnessFactor = 0.0; roughnessFactor = 1.0; }',
        emissive: /* glsl */ `
          float shape = coreShape();
          float deep = ${sliced ? 'smoothstep(0.004, 0.12, -uOpenBehind - cutDepth(vPlace.xz))' : '0.0'};
          float heat = localHeat();
          vec3 hot = heatScale(heat);
          vec3 light = uGlow * uPower * 3.4 * pow(shape, 1.7);
          float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
          float edge = pow(1.0 - facing, 2.0);
          if (vKind > 2.5) {
            totalEmissiveRadiance += light * 0.9 + hot * heat * heat * 0.25;
          } else if (isOpenPin()) {
            if (acrossPin() < 0.78) {
              float step_ = vPart.y / 0.075;
              float joint = smoothstep(0.0, 0.12, abs(fract(step_) - 0.5) * 2.0);
              // From far away the joints are thinner than a pixel, so fade them out.
              joint = mix(joint, 0.9, clamp(fwidth(step_) * 4.0, 0.0, 1.0));
              totalEmissiveRadiance += hot * (0.05 + 1.7 * pow(heat, 5.0)) * mix(0.35, 1.0, joint);
            }
          } else if (vKind < 0.5) {
            totalEmissiveRadiance += hot * pow(heat, 4.0) * 0.5 + light * (0.03 + edge * 0.8 + deep * 2.2);
          } else if (vKind > 1.5) {
            totalEmissiveRadiance += hot * pow(heat, 4.0) * 0.3 + light * (0.12 + edge * 0.6);
          } else {
            // Guide tubes are full of coolant, so they glow when the cut opens them. Fittings do not.
            bool isTube = !gl_FrontFacing && vPart.y > 0.0 && vPart.y < uCore.y;
            totalEmissiveRadiance += light * (edge * 0.35 + (isTube ? 1.1 : 0.0));
          }`,
      },
    )
  const whole = make(false)
  const sliced = markCutForHits(make(true), faces, -openBehind)
  return {
    whole,
    sliced,
    /** Power and heat are both 0 to 1 in normal use. Safe to call every frame. */
    update(power: number, heat: number) {
      uniforms.uPower.value = Math.max(0, power)
      uniforms.uHeat.value = heat
    },
    dispose() {
      ramp.dispose()
      whole.dispose()
      sliced.dispose()
    },
  }
}
