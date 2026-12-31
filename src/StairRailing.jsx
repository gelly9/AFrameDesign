import * as THREE from 'three'
import { TrueColorMaterial } from './materials'
import { STAIR, STAIR_X1, STAIR_X2, STAIR_Y1, UP_FLOOR, JOIST_BOTTOM, JOIST, JOIST_YS, STAIR_Y2, STAIR_RAIL as R, TREAD } from './cabinData.js'

const N = Math.round(STAIR.run / STAIR.treadDepth), RISE = UP_FLOOR / N
const UP = new THREE.Vector3(0, 1, 0)

// Height of the line over the treads' front edges, at plan x.
const nosing = x => RISE + (STAIR_X2 - x) / STAIR.treadDepth * RISE
const railY = x => nosing(x) + R.h
const treadTop = x => RISE * Math.min(N, Math.floor((STAIR_X2 - x) / STAIR.treadDepth + 1e-6) + 1)

function Bar({ from, to, r, color, ...mat }) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a)
  return (
    <mesh position={a.clone().add(b).multiplyScalar(0.5)} castShadow
          quaternion={new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())}>
      <cylinderGeometry args={[r, r, d.length(), 20]} />
      <meshStandardMaterial color={color} roughness={0.55} {...mat} />
    </mesh>
  )
}

const BLACK = '#1a1a1a', OAK = TREAD.color

// Painted slats on the open side (`color`, one of SLAT_OPTIONS), from the third tread up to a board at ceiling level. The
// board also closes the gap between the stairs and the bedroom wall. On the other
// side a plain oak handrail runs along the wall up to the hall.
export default function StairRailing({ color }) {
  const step = STAIR.treadDepth / 2                     // two slats per tread
  const top = JOIST_BOTTOM                              // underside of the board
  const xs = Array.from({ length: 2 * N }, (_, i) => STAIR_X2 - (i + 0.5) * step)
    .filter(x => x < R.startX && top - treadTop(x) > 0.1)
  const wallY = STAIR_Y1 + R.wallGap + R.r
  const [w0, w1] = [STAIR_X2 - 0.06, STAIR_X1 + 0.16]   // clear of the switch below and the door above
  const [b0, b1] = [STAIR_X1, R.startX], [d0, d1] = [R.y - R.slat / 2 - 0.01, JOIST_YS.map(y => y - JOIST.width / 2).find(y => y >= STAIR_Y2)]   // up to the joist
  return (
    <group>
      {xs.map(x => (
        <mesh key={x} position={[x, (treadTop(x) + top) / 2, R.y]} castShadow receiveShadow>
          <boxGeometry args={[R.slat, top - treadTop(x), R.slat]} />
          <TrueColorMaterial color={color} roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[(b0 + b1) / 2, top + R.header / 2, (d0 + d1) / 2]} castShadow receiveShadow>
        <boxGeometry args={[b1 - b0, R.header, d1 - d0]} />
        <TrueColorMaterial color={color} roughness={0.7} />
      </mesh>
      <Bar from={[w0, railY(w0), wallY]} to={[w1, railY(w1), wallY]} r={R.r} color={OAK} />
      {[0.08, 0.36, 0.64, 0.92].map(t => {
        const x = w0 + (w1 - w0) * t, y = railY(x) - R.r
        return (
          <group key={t}>
            <Bar from={[x, y, wallY]} to={[x, y - 0.05, wallY]} r={0.006} color={BLACK} />
            <Bar from={[x, y - 0.05, wallY + 0.005]} to={[x, y - 0.05, STAIR_Y1]} r={0.006} color={BLACK} />
          </group>
        )
      })}
    </group>
  )
}
