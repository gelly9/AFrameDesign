import { RoundedBox } from '@react-three/drei'
import { COUCH as C } from './cabinData.js'
import { TrueColorMaterial } from './materials'

const LEG_H = 0.12
const SEAT  = 0.32           // top of the seat frame
const CUSHION_H = 0.12       // seat top at 0.44m
const ARM_H = 0.58
const LEG   = '#a9773f'

// Box between two plan corners, from height h1 to h2.
function Part({ x1, y1, x2, y2, h1, h2, color, r = 0 }) {
  const args = [x2 - x1, h2 - h1, y2 - y1], position = [(x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2]
  const paint = <TrueColorMaterial color={color} roughness={0.9} />
  return r
    ? <RoundedBox args={args} radius={r} smoothness={3} position={position} castShadow receiveShadow>{paint}</RoundedBox>
    : <mesh position={position} castShadow receiveShadow><boxGeometry args={args} />{paint}</mesh>
}

function Pillow({ position, rotation, color }) {
  return (
    <RoundedBox args={[0.42, 0.42, 0.12]} radius={0.055} smoothness={3} position={position} rotation={rotation} castShadow>
      <meshStandardMaterial color={color} roughness={0.95} />
    </RoundedBox>
  )
}

// L-shaped couch in plan coords; render inside Cabin3D's centered group.
export default function Couch3D() {
  const { x1, x2, y1, y2, d, h, backT, armW, longSeats, shortSeats, fabric, fabricDk } = C
  const xi = x2 - d, yi = y1 + d                      // the inner corner
  const G = 0.012                                     // half the gap between cushions
  const longW = (xi - x1 - armW) / longSeats, shortW = (y2 - armW - yi) / shortSeats
  const cushion = { h1: SEAT, h2: SEAT + CUSHION_H, color: fabric, r: 0.03 }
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
