import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

// Matte material whose color reads true. The sunset environment map tints
// surfaces (blue from above, pink from the sides), so its share is kept low and
// replaced by a neutral fill (emissive). envMapIntensity only applies to a
// material's own envMap, not to scene.environment, and that loads late, hence
// the useFrame.
export function TrueColorMaterial({ map = null, color = '#ffffff', fill = 0.3, ...props }) {
  const ref = useRef()
  useFrame(({ scene }) => {
    const m = ref.current
    if (m && m.envMap !== scene.environment) { m.envMap = scene.environment; m.needsUpdate = true }
  })
  return (
    <meshStandardMaterial ref={ref} dithering map={map} color={color} roughness={0.85} envMapIntensity={0.12}
                          emissive={color} emissiveMap={map} emissiveIntensity={fill} {...props} />
  )
}

// White paint: every wall, the sloped lining and the ceiling.
export const WhitePaint = props => <TrueColorMaterial color="#ffffff" fill={0.42} roughness={0.95} {...props} />
