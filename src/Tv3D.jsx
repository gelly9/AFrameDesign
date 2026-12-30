import { TV } from './cabinData.js'

const WOOD   = '#7a6652'
const SCREEN = '#0d1013'
const FRAME  = '#1a1a1a'

// facing → rotation about Y of the canonical (faces-south, +z) unit
const ROT_Y = {
  south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2,
  southwest: -Math.PI / 4, southeast: Math.PI / 4,
  northwest: -3 * Math.PI / 4, northeast: 3 * Math.PI / 4,
}

// Standalone — render inside Cabin3D's centered group (plan coords = world).
// Drawn canonically facing SOUTH (+z): console with the screen on top,
// shifted by panelZ (+z) and panelShift (-x); positioned at (cx, cy) and rotated to face `facing`.
export default function Tv3D() {
  const { cx, cy, consoleW, consoleD, consoleH, panelW, panelH, panelSill, panelZ, panelShift, facing } = TV
  return (
    <group position={[cx, 0, cy]} rotation={[0, ROT_Y[facing] ?? 0, 0]}>
      {/* media console */}
      <mesh position={[0, consoleH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[consoleW, consoleH, consoleD]} />
        <meshStandardMaterial color={WOOD} roughness={0.8} />
      </mesh>
      {/* TV frame */}
      <mesh position={[-panelShift, panelSill + panelH / 2, panelZ]} castShadow>
        <boxGeometry args={[panelW + 0.04, panelH + 0.04, 0.05]} />
        <meshStandardMaterial color={FRAME} roughness={0.5} />
      </mesh>
      {/* screen (faces +z in canonical) */}
      <mesh position={[-panelShift, panelSill + panelH / 2, panelZ + 0.03]}>
        <boxGeometry args={[panelW, panelH, 0.02]} />
        <meshStandardMaterial color={SCREEN} roughness={0.15} metalness={0.3} />
      </mesh>
    </group>
  )
}
