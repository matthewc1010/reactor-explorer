import { MeshStandardMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three'
import { describe, expect, it } from 'vitest'
import { patchMaterial, type Place, type ShaderPatch } from './patchMaterial'

/** The patches edit three.js shader code by text, so an update to three.js could break them quietly. */
function compile(place: Place, patch?: ShaderPatch): string {
  const { vertexShader, fragmentShader } = ShaderLib.standard
  const shader = { uniforms: {}, vertexShader, fragmentShader }
  const material = patchMaterial(new MeshStandardMaterial(), place, patch)
  material.onBeforeCompile(shader as WebGLProgramParametersWithUniforms, undefined as never)
  return shader.vertexShader + shader.fragmentShader
}

describe('patchMaterial', () => {
  it('turns off the core light outside, and the rim lights inside', () => {
    expect(compile('outside')).toContain('#if ( 0 > 1 ) && defined( RE_Direct )')
    expect(compile('inside')).toContain('directLight.color = vec3( 0.0 )')
  })

  it('puts every piece of code into the shader', () => {
    const pieces = {
      vertexHead: '// one',
      vertexMain: '// two',
      fragmentHead: '// three',
      fragmentStart: '/* four */',
      colour: '/* five */',
      surface: '/* six */',
      emissive: '/* seven */',
    }
    const code = compile('inside', { key: 'test', ...pieces })
    for (const piece of Object.values(pieces)) expect(code).toContain(piece)
  })
})
