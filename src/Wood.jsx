import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { pineTexture } from './floorTiles'

// Lays a wood texture on a shape in meters, its grain along `axis` (0 x, 1 y, 2 z). Each
// `cut` is another piece of the board, so that neighboring parts do not look alike.
export function grain(g, axis, cut = 0) {
  const p = g.attributes.position, n = g.attributes.normal
  const [a, b] = [0, 1, 2].filter(k => k !== axis)
  for (let i = 0; i < p.count; i++) {
    const facesA = Math.abs(n.getComponent(i, a)) > Math.abs(n.getComponent(i, b))
    g.attributes.uv.setXY(i, p.getComponent(i, facesA ? b : a) + cut * 0.137 + (facesA ? 0.21 : 0), p.getComponent(i, axis) + cut * 0.31)
  }
  return g
}

// A board or post, grain along its longest side; `round` is the radius of its edges.
export function Wood({ size, cut = 0, map, round = 0, roughness = 0.75, ...props }) {
  const g = useMemo(() => {
    const box = round ? new RoundedBoxGeometry(...size, 2, round) : new THREE.BoxGeometry(...size)
    return grain(box, size.indexOf(Math.max(...size)), cut)
  }, [...size, cut, round])
  return (
    <mesh geometry={g} castShadow receiveShadow {...props}>
      <meshStandardMaterial map={map} roughness={roughness} />
    </mesh>
  )
}

// Structural timber: posts, beams and joists.
export const TIMBER = '#b5793f'   // honey-stained pine, matched to a site photo
export const Timber = props => <Wood map={pineTexture(TIMBER)} {...props} />
