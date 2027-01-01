import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ShaderChunk, CustomToneMapping } from 'three'

// three looks up a lamp's shadow even on faces turned away from it, which get no light
// anyway. At night those lookups are the dearest part of the picture.
const LIT = 'directLight.visible && receiveShadow', CHUNK = 'lights_fragment_begin'
if (!ShaderChunk[CHUNK].includes(`${LIT} &&`))
  ShaderChunk[CHUNK] = ShaderChunk[CHUNK].replaceAll(LIT, `${LIT} && dot( geometryNormal, directLight.direction ) > 0.0`)

// Tone mapping that leaves colors as they were chosen and only rounds off what is too
// bright, which also turns paler there. The ones in three either yellow wood and grey
// white walls (ACES) or make dark colors gaudy (Neutral).
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  color *= min( 1.15, pow( max( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 ) / 0.3, 0.16 ) );      // some contrast
  const float from = 0.70, room = 1.0 - from;
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < from ) return color;
  float soft = 1.0 - room * room / ( peak + room - from );
  return mix( color * soft / peak, vec3( soft ), 1.0 - 1.0 / ( 0.18 * ( peak - soft ) + 1.0 ) );
}`)
export const TONES = { toneMapping: CustomToneMapping, toneMappingExposure: 1.05 }

// Leaves some kinds of lamp out of the sum: all of them for what lies beyond their reach
// (the land), the spots for the outside of the house. Those cast no shadows, so the
// kitchen's would shine through the wall onto the terrace.
const without = kinds => {
  const sum = ShaderChunk[CHUNK].replace(new RegExp(`#if \\( NUM_(${kinds})_LIGHTS > 0 \\)[^\\n]*`, 'g'), '#if 0')
  return {
    onBeforeCompile: shader => { shader.fragmentShader = shader.fragmentShader.replace(`#include <${CHUNK}>`, sum) },
    customProgramCacheKey: () => kinds,
  }
}
export const LAMPLESS = without('POINT|SPOT'), SPOTLESS = without('SPOT')

// Matte material whose color reads true. The sunset environment map tints
// surfaces (blue from above, pink from the sides), so its share is kept low and
// replaced by a neutral fill (emissive). envMapIntensity only applies to a
// material's own envMap, not to scene.environment, and that loads late, hence
// the useFrame. At night Surroundings turns both down with scene.userData.glow.
export function TrueColorMaterial({ map = null, color = '#ffffff', fill = 0.3, ...props }) {
  const ref = useRef()
  useFrame(({ scene }) => {
    const m = ref.current
    if (!m) return
    if (m.envMap !== scene.environment) { m.envMap = scene.environment; m.needsUpdate = true }
    const glow = scene.userData.glow ?? 1
    if (m.emissiveIntensity !== fill * glow) { m.emissiveIntensity = fill * glow; m.envMapIntensity = 0.12 * glow }
  })
  return (
    <meshStandardMaterial ref={ref} dithering map={map} color={color} roughness={0.85} envMapIntensity={0.12}
                          emissive={color} emissiveMap={map} emissiveIntensity={fill} {...props} />
  )
}

// White paint: every wall, the sloped lining and the ceiling.
export const WhitePaint = props => <TrueColorMaterial color="#ffffff" fill={0.42} roughness={0.95} {...props} />
