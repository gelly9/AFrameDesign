import { useMemo } from 'react'
import * as THREE from 'three'
import { TV, ROUTER } from './cabinData.js'

const WOOD   = '#c79a62'   // honey-oiled birch ply
const BLACK  = '#1b1b1b'
const SCREEN = '#0d1013'
const FRAME  = '#1a1a1a'

// facing → rotation about Y of the canonical (faces-south, +z) unit
const ROT_Y = {
  south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2,
  southwest: -Math.PI / 4, southeast: Math.PI / 4,
  northwest: -3 * Math.PI / 4, northeast: 3 * Math.PI / 4,
}

const TOP_T = 0.015, PLINTH_H = 0.06, DOORS = 2, GAP = 0.004

// Plan polygon extruded from height y0 to y1 (+PI/2 about X maps the shape's
// (x, y_plan) to world (x, z) and extrudes downward from y1).
function Prism({ points, y0, y1, color }) {
  const geom = useMemo(() => {
    const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false })
  }, [points, y0, y1])
  return (
    <mesh geometry={geom} rotation={[Math.PI / 2, 0, 0]} position={[0, y1, 0]} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.7} side={THREE.DoubleSide} />
    </mesh>
  )
}

// Front edge moved back toward the corner by `d`; the other sides stay put.
const { footprint: F } = TV
const insetFront = d => {
  const s = d * Math.SQRT2
  return [F[0], F[1], [F[2][0], F[2][1] + s], [F[3][0] - s, F[3][1]], F[4]]
}
const BODY = insetFront(0.02), PLINTH = insetFront(0.07)

// Wi-Fi router lying on the cabinet, antennas along its back edge.
function Router() {
  const { cx, cy, w, d, h, antennaH, facing } = ROUTER
  return (
    <group position={[cx, TV.cabinetH, cy]} rotation={[0, ROT_Y[facing] ?? 0, 0]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#f4f4f2" roughness={0.6} />
      </mesh>
      {[-1, 0, 1].map(i => (
        <mesh key={i} position={[i * (w / 2 - 0.02), h + antennaH / 2, -d / 2 + 0.01]} castShadow>
          <boxGeometry args={[0.014, antennaH, 0.01]} />
          <meshStandardMaterial color="#e2e2df" roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

// Standalone — render inside Cabin3D's centered group (plan coords = world).
// Corner cabinet with the screen on a short pedestal. Doors and screen are
// drawn canonically facing SOUTH (+z), then rotated to face `facing`.
export default function Tv3D() {
  const { cx, cy, panelW, panelH, panelSill, cabinetH, facing } = TV
  const rotation = [0, ROT_Y[facing] ?? 0, 0]
  const [a, b] = [F[2], F[3]]
  const frontW = Math.hypot(b[0] - a[0], b[1] - a[1])
  const doorW = frontW / DOORS, doorH = cabinetH - TOP_T - PLINTH_H - GAP
  const doorY = PLINTH_H + doorH / 2
  return (
    <group>
      <Prism points={PLINTH} y0={0} y1={PLINTH_H} color={BLACK} />
      <Prism points={BODY} y0={PLINTH_H} y1={cabinetH - TOP_T} color={WOOD} />
      <Prism points={F} y0={cabinetH - TOP_T} y1={cabinetH} color={WOOD} />
      {/* doors with black edge pulls */}
      <group position={[(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]} rotation={rotation}>
        {Array.from({ length: DOORS }, (_, i) => (
          <group key={i} position={[(i - (DOORS - 1) / 2) * doorW, doorY, -0.01]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[doorW - GAP, doorH, 0.018]} />
              <meshStandardMaterial color={WOOD} roughness={0.7} />
            </mesh>
            <mesh position={[0, doorH / 2 - 0.008, 0.014]}>
              <boxGeometry args={[0.14, 0.016, 0.014]} />
              <meshStandardMaterial color={BLACK} roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>
      <Router />
      <group position={[cx, 0, cy]} rotation={rotation}>
        {/* pedestal, bolted through the cabinet top */}
        <mesh position={[0, cabinetH + 0.006, -0.06]}>
          <boxGeometry args={[0.40, 0.012, 0.20]} />
          <meshStandardMaterial color={BLACK} roughness={0.5} />
        </mesh>
        <mesh position={[0, (cabinetH + panelSill) / 2, 0]}>
          <boxGeometry args={[0.08, panelSill - cabinetH, 0.03]} />
          <meshStandardMaterial color={BLACK} roughness={0.5} />
        </mesh>
        {/* TV frame */}
        <mesh position={[0, panelSill + panelH / 2, 0]} castShadow>
          <boxGeometry args={[panelW + 0.02, panelH + 0.02, 0.05]} />
          <meshStandardMaterial color={FRAME} roughness={0.5} />
        </mesh>
        {/* screen (faces +z in canonical) */}
        <mesh position={[0, panelSill + panelH / 2, 0.017]}>
          <boxGeometry args={[panelW, panelH, 0.02]} />
          <meshStandardMaterial color={SCREEN} roughness={0.15} metalness={0.3} />
        </mesh>
      </group>
    </group>
  )
}
