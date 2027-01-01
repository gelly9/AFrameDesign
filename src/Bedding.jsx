import { useMemo } from 'react'
import * as THREE from 'three'
import { TrueColorMaterial } from './materials'
import { UP_BED as B } from './cabinData.js'

const LINEN = '#e3d8c6', WHITE = '#f6f3ed', TERRACOTTA = '#a9654a', SAGE = '#8d9780'
const HALF = B.w / 2, FOOT = B.gap + B.l
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

// Grid surface: at(u, v) → [x, y, z] for u, v in 0..1, facing up.
function surface(nu, nv, at) {
  const pos = [], idx = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...at(i / nu, j / nv))
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Height of the duvet: full in the middle, rounded down into the well at the
// sides and the foot, with a few soft creases.
function duvetY(x, z) {
  const edge = Math.min(HALF - Math.abs(x), FOOT - z)
  const r = Math.sqrt(1 - (1 - Math.min(1, Math.max(0, edge) / 0.11)) ** 2)
  const crease = 0.004 * Math.sin(x * 9 + z * 3.1) + 0.003 * Math.sin(z * 13 - x * 5) + 0.002 * Math.sin(x * 23 + z * 17)
  return B.h + 0.004 + r * (B.top - B.h + 0.055 + crease)
}

// A band of cloth over the duvet from z1 to z2, `lift` above it, rounded at both ends.
const band = (z1, z2, lift) => surface(90, 60, (u, v) => {
  const x = (u * 2 - 1) * (HALF - 0.002), z = z1 + (z2 - z1) * v
  const end = Math.min(z - z1, z2 - z)
  const r = Math.sqrt(1 - (1 - Math.min(1, end / lift)) ** 2)
  return [x, duvetY(x, z) - 0.012 + r * (lift + 0.012), z]
})

// Plump pillow standing in the x–y plane, corners slightly drawn in.
export function pillow(w, h, t) {
  const side = s => surface(36, 36, (u, v) => {
    const a = (u * 2 - 1) * s, b = 1 - v * 2
    const x = a * (1 - 0.07 * b * b), y = b * (1 - 0.07 * a * a)
    const puff = Math.sqrt(Math.max(0, (1 - a ** 4) * (1 - b ** 4)))
    return [x * w / 2, y * h / 2, s * puff * t / 2]
  })
  return [side(1), side(-1)]
}

function Pillow({ size, color, ...props }) {
  const faces = useMemo(() => pillow(...size), [])
  return (
    <group {...props}>
      {faces.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <TrueColorMaterial color={color} roughness={0.95} />
        </mesh>
      ))}
    </group>
  )
}

// The made bed: duvet, turned-down sheet, throw across the foot, two sleeping
// pillows and two cushions. Same coordinates as PlatformBed (z from the glazing).
export default function Bedding() {
  const cloth = useMemo(() => [
    [surface(90, 110, (u, v) => {
      const x = (u * 2 - 1) * HALF, z = 0.60 + (FOOT - 0.60) * v
      return [x, duvetY(x, z), z]
    }), LINEN],
    [band(0.56, 0.86, 0.022), WHITE],
    [band(1.42, 1.84, 0.016), TERRACOTTA],
  ], [])
  return (
    <group>
      {cloth.map(([g, c]) => (
        // casts no shadow: on such a thin layer it would only stripe itself
        <mesh key={c} geometry={g} receiveShadow>
          <TrueColorMaterial color={c} roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {[-1, 1].map(s => (
        <group key={s}>
          <Pillow size={[B.w * 0.45, 0.50, 0.17]} color={WHITE} position={[s * B.w * 0.24, B.top + 0.17, 0.37]} rotation={[-1.05, 0, 0]} />
          <Pillow size={[0.44, 0.44, 0.15]} color={s < 0 ? TERRACOTTA : SAGE} position={[s * B.w * 0.22, B.top + 0.27, 0.60]} rotation={[-0.72, 0, s * 0.05]} />
        </group>
      ))}
    </group>
  )
}
