import { COUCH } from './cabinData.js'

const LEG_H  = 0.12
const BASE_H = 0.20         // seat frame, on the legs
const CUSHION_H = 0.12      // seat top at 0.44m
const ARM_H  = 0.58
const BACK_T = 0.18
const LEG       = '#a9773f'

// facing → rotation about Y of the canonical (faces-south, +z) couch
const ROT_Y = {
  south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2,
  southwest: -Math.PI / 4, southeast: Math.PI / 4,
  northwest: -3 * Math.PI / 4, northeast: 3 * Math.PI / 4,
}

// Standalone — render inside Cabin3D's centered group (plan coords = world).
// Drawn canonically at the origin facing SOUTH (+z): backrest on -z (north),
// then positioned at (cx, cy) and rotated to face `facing`.
export default function Couch3D({ data = COUCH }) {
  const { cx, cy, w, d, h, armW, seats, fabric, fabricDk, facing } = data
  const innerW = w - 2 * armW
  const backZ = -(d / 2 - BACK_T / 2)   // backrest on the north (-z) side
  const seatZ = BACK_T / 2
  return (
    <group position={[cx, 0, cy]} rotation={[0, ROT_Y[facing] ?? 0, 0]}>
      {/* legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={`leg${i}`} position={[sx * (w / 2 - 0.08), LEG_H / 2, sz * (d / 2 - 0.08)]} castShadow>
          <boxGeometry args={[0.05, LEG_H, 0.05]} />
          <meshStandardMaterial color={LEG} roughness={0.7} />
        </mesh>
      ))}
      {/* seat base */}
      <mesh position={[0, LEG_H + BASE_H / 2, seatZ]} castShadow receiveShadow>
        <boxGeometry args={[innerW, BASE_H, d - BACK_T]} />
        <meshStandardMaterial color={fabric} roughness={0.9} />
      </mesh>
      {/* backrest */}
      <mesh position={[0, (LEG_H + h) / 2, backZ]} castShadow>
        <boxGeometry args={[w, h - LEG_H, BACK_T]} />
        <meshStandardMaterial color={fabricDk} roughness={0.9} />
      </mesh>
      {/* armrests */}
      {[-1, 1].map(s => (
        <mesh key={s} position={[s * (w / 2 - armW / 2), (LEG_H + ARM_H) / 2, 0]} castShadow>
          <boxGeometry args={[armW, ARM_H - LEG_H, d]} />
          <meshStandardMaterial color={fabricDk} roughness={0.9} />
        </mesh>
      ))}
      {/* seat cushions */}
      {Array.from({ length: seats }, (_, i) => (
        <mesh key={i} position={[(i - (seats - 1) / 2) * (innerW / seats), LEG_H + BASE_H + CUSHION_H / 2, seatZ]} castShadow>
          <boxGeometry args={[innerW / seats - 0.03, CUSHION_H, d - BACK_T - 0.04]} />
          <meshStandardMaterial color={fabric} roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}
