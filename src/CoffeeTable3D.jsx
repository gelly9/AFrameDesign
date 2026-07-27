import { COFFEE } from './cabinData.js'

const WOOD    = '#7a6652'   // matches the TV media console
const LEG     = '#5f5040'
const TOP_T   = 0.05        // table-top thickness
const LEG_S   = 0.05        // square leg section
const INSET   = 0.07        // legs inset from the edges

// facing → rotation about Y of the canonical (long axis along +x) table
const ROT_Y = {
  south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2,
  southwest: -Math.PI / 4, southeast: Math.PI / 4,
  northwest: -3 * Math.PI / 4, northeast: 3 * Math.PI / 4,
}

// Standalone — render inside Cabin3D's centered group (plan coords = world).
// Canonical: long axis (w) along x, short axis (d) along z; positioned at
// (cx, cy) and rotated to align with the 45° sightline.
export default function CoffeeTable3D({ data = COFFEE }) {
  const { cx, cy, w, d, h, facing } = data
  const legH = h - TOP_T
  const lx = w / 2 - INSET - LEG_S / 2
  const lz = d / 2 - INSET - LEG_S / 2
  return (
    <group position={[cx, 0, cy]} rotation={[0, ROT_Y[facing] ?? 0, 0]}>
      {/* table top */}
      <mesh position={[0, h - TOP_T / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, TOP_T, d]} />
        <meshStandardMaterial color={WOOD} roughness={0.75} />
      </mesh>
      {/* four legs */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * lx, legH / 2, sz * lz]} castShadow>
          <boxGeometry args={[LEG_S, legH, LEG_S]} />
          <meshStandardMaterial color={LEG} roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}
