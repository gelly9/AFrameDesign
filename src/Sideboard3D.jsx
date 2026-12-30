import { SIDEBOARD } from './cabinData.js'

const WOOD  = '#c79a62'   // matches the TV cabinet
const FRONT = '#d0a56e'
const BLACK = '#1b1b1b'
const STEEL = '#b9bdc2'
const TOP_T = 0.02, GAP = 0.006

function Box({ at, size, color, rough = 0.7 }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
  )
}

function Cyl({ at, r, r2 = r, h, color, rough = 0.7, metal = 0 }) {
  return (
    <mesh position={at} castShadow>
      <cylinderGeometry args={[r, r2, h, 24]} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
    </mesh>
  )
}

const Mug = ({ at: [x, y, z], color }) => (
  <group position={[x, y, z]}>
    <Cyl at={[0, 0.045, 0]} r={0.04} r2={0.035} h={0.09} color={color} />
    <mesh position={[0.045, 0.047, 0]}>
      <torusGeometry args={[0.022, 0.006, 8, 16]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  </group>
)

const Jar = ({ at: [x, y, z], h }) => (
  <group position={[x, y, z]}>
    <Cyl at={[0, h / 2, 0]} r={0.045} h={h} color="#5a3d26" rough={0.25} />
    <Cyl at={[0, h + 0.01, 0]} r={0.047} h={0.02} color={WOOD} />
  </group>
)

const Plant = ({ at: [x, y, z], s }) => (
  <group position={[x, y, z]} scale={s}>
    <Cyl at={[0, 0.075, 0]} r={0.085} r2={0.065} h={0.15} color="#e8e4db" />
    {[[0, 0.24, 0, 0.11], [0.06, 0.2, 0.05, 0.08], [-0.04, 0.21, -0.06, 0.08]].map(([a, b, c, r], i) => (
      <mesh key={i} position={[a, b, c]} castShadow>
        <icosahedronGeometry args={[r, 1]} />
        <meshStandardMaterial color="#5d7a4a" roughness={0.95} flatShading />
      </mesh>
    ))}
  </group>
)

// Front (group head, drip tray) faces +x.
const EspressoMachine = ({ at: [x, y, z] }) => (
  <group position={[x, y, z]}>
    <Box at={[-0.08, 0.18, 0]} size={[0.18, 0.36, 0.30]} color={STEEL} rough={0.3} />
    <Box at={[0.06, 0.30, 0]} size={[0.14, 0.12, 0.30]} color={STEEL} rough={0.3} />
    <Box at={[0.06, 0.02, 0]} size={[0.16, 0.04, 0.28]} color={BLACK} rough={0.5} />
    <Cyl at={[0.07, 0.225, 0]} r={0.034} h={0.035} color={BLACK} rough={0.4} />
    <Box at={[0.15, 0.215, 0]} size={[0.13, 0.022, 0.026]} color={BLACK} rough={0.5} />
    <Cyl at={[0.07, 0.07, 0]} r={0.03} r2={0.024} h={0.055} color="#f4f1ea" />
    <Cyl at={[0.10, 0.17, 0.12]} r={0.005} h={0.17} color={STEEL} rough={0.25} metal={0.5} />
    {[-0.08, 0, 0.08].map(o => (
      <mesh key={o} position={[0.132, 0.32, o]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.014, 0.014, 0.008, 16]} />
        <meshStandardMaterial color={BLACK} roughness={0.4} />
      </mesh>
    ))}
  </group>
)

const Grinder = ({ at: [x, y, z] }) => (
  <group position={[x, y, z]}>
    <Box at={[0, 0.12, 0]} size={[0.16, 0.24, 0.13]} color={BLACK} rough={0.45} />
    <Cyl at={[0, 0.30, 0]} r={0.065} r2={0.04} h={0.12} color="#5a3d26" rough={0.2} />
    <Cyl at={[0, 0.368, 0]} r={0.067} h={0.015} color={BLACK} />
  </group>
)

const Basket = ({ at: [x, y, z], size: [w, h, d] }) => (
  <group position={[x, y + h / 2, z]}>
    <Box at={[0, 0, 0]} size={[w, h, d]} color="#b08a5a" rough={0.95} />
    {[-0.3, -0.1, 0.1, 0.3].map(f => (
      <Box key={f} at={[0, f * h, 0]} size={[w + 0.008, 0.012, d + 0.008]} color="#8f6c42" rough={0.95} />
    ))}
    <Box at={[0, h / 2, 0]} size={[w - 0.03, 0.02, d - 0.03]} color="#d3c7b2" rough={0.95} />
  </group>
)

// Standalone — render inside Cabin3D's centered group (plan coords = world).
// Drawers face +x, toward the room.
export default function Sideboard3D() {
  const { x1, y1, d, l, h, cols, drawerH, baskets, boardH, shelfH, shelfD, shelfFront } = SIDEBOARD
  const x2 = x1 + d, cx = x1 + d / 2, cy = y1 + l / 2
  const colL = l / cols, shelfX = shelfFront - shelfD / 2
  const boxTop = h - TOP_T, boxY = boxTop - drawerH / 2
  const LEG = 0.03, bay = (l - 2 * LEG) / baskets
  return (
    <group>
      <Box at={[cx, h - TOP_T / 2, cy]} size={[d, TOP_T, l]} color={WOOD} />
      <Box at={[cx - 0.01, boxY, cy]} size={[d - 0.02, drawerH, l - 0.004]} color={WOOD} />
      {Array.from({ length: cols }, (_, i) => (
        <group key={i}>
          <Box at={[x2 - 0.012, boxY, y1 + (i + 0.5) * colL]} size={[0.018, drawerH - GAP, colL - GAP]} color={FRONT} />
          <Box at={[x2 + 0.003, boxY + drawerH / 2 - 0.02, y1 + (i + 0.5) * colL]} size={[0.014, 0.016, 0.18]} color={BLACK} rough={0.5} />
        </group>
      ))}
      {/* black steel legs and the low board with baskets */}
      {[x1 + LEG / 2, x2 - 0.02 - LEG / 2].flatMap(x => [y1 + LEG / 2, y1 + l - LEG / 2].map(y => (
        <Box key={`${x}-${y}`} at={[x, (boxTop - drawerH) / 2, y]} size={[LEG, boxTop - drawerH, LEG]} color={BLACK} rough={0.5} />
      )))}
      <Box at={[cx - 0.01, boardH - 0.0125, cy]} size={[d - 0.03, 0.025, l - 0.01]} color={WOOD} />
      {Array.from({ length: baskets }, (_, i) => (
        <Basket key={i} at={[cx - 0.01, boardH, y1 + LEG + (i + 0.5) * bay]} size={[0.34, 0.28, bay - 0.08]} />
      ))}
      {/* mug shelf between the posts, on black steel angles, lit from below */}
      <Box at={[shelfX, shelfH - 0.0125, cy]} size={[shelfD, 0.025, l]} color={WOOD} />
      {[y1 + 0.015, y1 + l - 0.015].map(y => (
        <Box key={y} at={[shelfX, shelfH - 0.045, y]} size={[shelfD, 0.04, 0.012]} color={BLACK} rough={0.5} />
      ))}
      <mesh position={[shelfX - shelfD / 2 + 0.03, shelfH - 0.03, cy]}>
        <boxGeometry args={[0.012, 0.008, l - 0.08]} />
        <meshStandardMaterial color="#fff4dc" emissive="#ffd98a" emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <Mug key={i} at={[shelfX, shelfH, y1 + 0.16 + i * 0.12]} color={['#e8e4db', '#8a8f72', '#e8e4db', '#3d4a57', '#c98f5a'][i]} />
      ))}
      {[0, 1, 2].map(i => <Jar key={i} at={[shelfX, shelfH, y1 + 0.86 + i * 0.13]} h={0.17 - i * 0.025} />)}
      <Plant at={[shelfX, shelfH, y1 + l - 0.16]} s={0.75} />
      <EspressoMachine at={[x2 - 0.26, h, y1 + 0.58]} />
      <Grinder at={[x2 - 0.24, h, y1 + 0.89]} />
      {/* tray with two cups */}
      <Box at={[x2 - 0.2, h + 0.008, y1 + 1.22]} size={[0.24, 0.016, 0.34]} color="#6b4a26" />
      {[-0.08, 0.08].map(o => <Mug key={o} at={[x2 - 0.2, h + 0.016, y1 + 1.22 + o]} color="#e8e4db" />)}
    </group>
  )
}
