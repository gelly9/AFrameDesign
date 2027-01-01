import { useMemo } from 'react'
import * as THREE from 'three'
import { pillow } from './Bedding'
import { weaveTexture } from './floorTiles'
import { COUCH as C } from './cabinData.js'
import { TrueColorMaterial } from './materials'

const LEG_H = 0.12
const SEAT  = 0.32           // top of the seat frame
const CUSHION_H = 0.12       // seat top at 0.44m
const ARM_H = 0.58
const LEG   = '#a9773f'

const Cloth = ({ color }) => (
  <TrueColorMaterial map={weaveTexture()} bumpMap={weaveTexture()} bumpScale={1.2} color={bright(color)} roughness={0.95} />
)
const bright = c => new THREE.Color(c).multiplyScalar(1.5)        // the weave takes as much away again

// Texture in meters on every side of a shape, seen square on.
function cover(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs)
    uv.set(y >= x && y >= z ? [p.getX(i), p.getZ(i)] : x >= z ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)], i * 2)
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

// Upholstered block: rounded by r, its top arched by `crown`.
function padded(w, h, d, r, crown) {
  const g = new THREE.BoxGeometry(2, 2, 2, 20, 8, 20), p = g.attributes.position, n = g.attributes.normal
  const v = new THREE.Vector3(), inner = new THREE.Vector3(), half = [w / 2, h / 2, d / 2]
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const [a, b] = [Math.sin(v.x * Math.PI / 2), Math.sin(v.z * Math.PI / 2)]            // denser towards the edges
    v.set(a, Math.sin(v.y * Math.PI / 2), b)
    for (let k = 0; k < 3; k++) {
      const q = v.getComponent(k) * half[k]
      v.setComponent(k, q); inner.setComponent(k, Math.max(r - half[k], Math.min(half[k] - r, q)))
    }
    v.sub(inner).normalize()
    const up = Math.max(0, v.y) * crown, nx = v.x + up * 4 * a ** 3 * (1 - b ** 4) / half[0], nz = v.z + up * 4 * b ** 3 * (1 - a ** 4) / half[2]
    p.setXYZ(i, inner.x + v.x * r, inner.y + v.y * r + up * (1 - a ** 4) * (1 - b ** 4), inner.z + v.z * r)
    inner.set(nx, v.y, nz).normalize()
    n.setXYZ(i, inner.x, inner.y, inner.z)
  }
  return cover(g)
}

// Box between two plan corners, from height h1 to h2.
function Part({ x1, y1, x2, y2, h1, h2, color, r = 0, crown = 0 }) {
  const size = [x2 - x1, h2 - h1, y2 - y1]
  const g = useMemo(() => r ? padded(...size, r, crown) : cover(new THREE.BoxGeometry(...size)), [...size, r, crown])
  return <mesh geometry={g} position={[(x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2]} castShadow receiveShadow><Cloth color={color} /></mesh>
}

function Pillow({ position, rotation, color }) {
  const sides = useMemo(() => pillow(0.44, 0.44, 0.17).map(cover), [])
  return (
    <group position={position} rotation={rotation}>
      {sides.map((g, i) => <mesh key={i} geometry={g} castShadow receiveShadow><Cloth color={color} /></mesh>)}
    </group>
  )
}

// L-shaped couch in plan coords; render inside Cabin3D's centered group.
export default function Couch3D() {
  const { x1, x2, y1, y2, d, h, backT, armW, longSeats, shortSeats, fabric, fabricDk } = C
  const xi = x2 - d, yi = y1 + d                      // the inner corner
  const G = 0.012                                     // half the gap between cushions
  const longW = (xi - x1 - armW) / longSeats, shortW = (y2 - armW - yi) / shortSeats
  const cushion = { h1: SEAT, h2: SEAT + CUSHION_H, color: fabric, r: 0.035, crown: 0.022 }
  return (
    <group>
      {[[x1, y1], [x1, yi], [x2, y1], [x2, y2], [xi, y2]].map(([x, y], i) => (
        <mesh key={i} position={[x + (x < x2 ? 0.08 : -0.08), LEG_H / 2, y + (y === y1 ? 0.08 : -0.08)]} castShadow>
          <boxGeometry args={[0.05, LEG_H, 0.05]} />
          <meshStandardMaterial color={LEG} roughness={0.7} />
        </mesh>
      ))}
      {/* seat frame */}
      <Part x1={x1 + armW} y1={y1 + backT} x2={x2 - backT} y2={yi} h1={LEG_H} h2={SEAT} color={fabric} />
      <Part x1={xi} y1={yi} x2={x2 - backT} y2={y2 - armW} h1={LEG_H} h2={SEAT} color={fabric} />
      {/* backs */}
      <Part x1={x1} y1={y1} x2={x2} y2={y1 + backT} h1={LEG_H} h2={h} color={fabricDk} r={0.03} />
      <Part x1={x2 - backT} y1={y1 + backT - 0.03} x2={x2} y2={y2} h1={LEG_H} h2={h} color={fabricDk} r={0.03} />
      {/* arms */}
      <Part x1={x1} y1={y1 + backT - 0.03} x2={x1 + armW} y2={yi} h1={LEG_H} h2={ARM_H} color={fabricDk} r={0.03} />
      <Part x1={xi} y1={y2 - armW} x2={x2 - backT + 0.03} y2={y2} h1={LEG_H} h2={ARM_H} color={fabricDk} r={0.03} />
      {/* seat cushions */}
      {Array.from({ length: longSeats }, (_, i) => (
        <Part key={`l${i}`} x1={x1 + armW + i * longW + G} x2={x1 + armW + (i + 1) * longW - G} y1={y1 + backT} y2={yi} {...cushion} />
      ))}
      <Part x1={xi + G} x2={x2 - backT} y1={y1 + backT} y2={yi - G} {...cushion} />
      {Array.from({ length: shortSeats }, (_, i) => (
        <Part key={`s${i}`} x1={xi} x2={x2 - backT} y1={yi + i * shortW + G} y2={yi + (i + 1) * shortW - G} {...cushion} />
      ))}
      {/* throw pillows: one in the corner, one at the far arm */}
      <Pillow position={[x2 - backT - 0.17, 0.63, y1 + backT + 0.17]} rotation={[-0.25, -Math.PI / 4, 0, 'YXZ']} color="#8a8f72" />
      <Pillow position={[x1 + armW + 0.25, 0.63, y1 + backT + 0.11]} rotation={[-0.25, 0.15, 0, 'YXZ']} color="#7d3f28" />
    </group>
  )
}
