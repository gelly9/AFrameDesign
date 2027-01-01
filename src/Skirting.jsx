import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SKIRTING as K, WALL_SEGMENTS, W_BOTTOM, H_LEFT, KITCHEN, KITCHEN_RUN,
         BATH, BATH_DOOR_Y, BATH_FIT, UPSTAIRS as U, UP_BED, UP_PARQUET } from './cabinData.js'
import { TrueColorMaterial } from './materials'

// Skirting boards at the foot of the walls, in the color of the floor. A run goes along a wall face from a to b:
// { x | y: the face, into: ±1 toward the room, a, b }.
const WHOLE = 0.02            // shorter scraps are left out

function board({ x, y, into, a, b }) {
  const long = b - a, mid = (a + b) / 2, off = into * K.t / 2
  return x === undefined
    ? new THREE.BoxGeometry(long, K.h, K.t).translate(mid, K.h / 2, y + off)
    : new THREE.BoxGeometry(K.t, K.h, long).translate(x + off, K.h / 2, mid)
}

function Boards({ runs, extra = [], children }) {
  const g = useMemo(() => mergeGeometries([...runs.filter(r => r.b - r.a > WHOLE).map(board), ...extra.map(f => f())]), [])
  return <mesh geometry={g} castShadow receiveShadow>{children}</mesh>
}

// What is left of a–b beside the gaps [from, to].
const beside = (a, b, gaps) => {
  const out = []
  for (const [p, q] of [...gaps].sort((m, n) => m[0] - n[0])) { out.push([a, Math.min(b, p)]); a = Math.max(a, q) }
  return [...out, [a, b]]
}

// Ground floor: along every wall, but not across doors and floor-length windows nor behind the kitchen.
export function GroundSkirting({ openings, tile }) {
  const runs = WALL_SEGMENTS.flatMap(({ id, from, to, out }) => {
    const k = out[0] ? 1 : 0, face = from[1 - k]
    let a = Math.min(from[k], to[k]), b = Math.max(from[k], to[k])
    if (id === 'innerVert') b += K.t                                   // round the outer corner
    if (id === 'right') b = H_LEFT - KITCHEN_RUN
    if (id === 'bottom') b = W_BOTTOM - KITCHEN.depth
    const gaps = openings.filter(o => o.wall === id && o.sill < K.h).map(o => [Math.min(o.p[k], o.q[k]), Math.max(o.p[k], o.q[k])])
    return beside(a, b, gaps).map(([a, b]) => ({ [k ? 'x' : 'y']: face, into: -(out[0] || out[1]), a, b }))
  })
  runs.push({ x: 0, into: 1, a: 0, b: H_LEFT })                        // foot of the slope
  return <Boards runs={runs}><TrueColorMaterial color={tile.color} /></Boards>
}

// Bathroom, outside the shower.
export function BathSkirting({ tile }) {
  const S = BATH_FIT.shower
  return (
    <Boards runs={[
      { x: BATH.x1, into: 1, a: S.y2, b: BATH_DOOR_Y[0] }, { x: BATH.x1, into: 1, a: BATH_DOOR_Y[1], b: BATH.y2 },
      { y: BATH.y2, into: -1, a: BATH.x1, b: BATH.x2 }, { x: BATH.x2, into: -1, a: BATH.y1, b: BATH.y2 },
      { y: BATH.y1, into: 1, a: S.x2, b: BATH.x2 },
    ]}><TrueColorMaterial color={tile.color} /></Boards>
  )
}

// Upstairs, in the floor's own heights: along the partitions, and leaning on the slopes
// where no platform bed stands.
export function UpSkirting() {
  const door = U.x1 + U.doorFrom, landing = U.x1 + U.hall.length
  const along = (y, into, doorW, end) => [
    { y, into, a: U.x1, b: door }, { y, into, a: door + doorW, b: end },
  ]
  const lean = (side, a, b) => () => {
    const pitch = U.pitchDeg * Math.PI / 180
    return new THREE.BoxGeometry(K.h, K.t, b - a).translate(K.h / 2, -K.t / 2, 0)
      .rotateZ(pitch).applyMatrix4(side < 0 ? new THREE.Matrix4() : new THREE.Matrix4().makeRotationY(Math.PI))
      .translate(side < 0 ? U.x1 : U.x2, 0, (a + b) / 2)
  }
  const back = [U.back.y1 + UP_BED.depth.back, U.back.y2], front = [U.front.y1, U.front.y2 - UP_BED.depth.front]
  return (
    <Boards runs={[
      ...along(U.back.y2, -1, U.back.doorW, U.x2), ...along(U.hall.y1, 1, U.back.doorW, landing),
      ...along(U.hall.y2, -1, U.front.doorW, landing), ...along(U.front.y1, 1, U.front.doorW, U.x2),
    ]} extra={[lean(-1, ...back), lean(1, ...back), lean(-1, ...front), lean(1, ...front), lean(-1, U.hall.y1, U.hall.y2)]}>
      <TrueColorMaterial color={UP_PARQUET.color} roughness={0.65} />
    </Boards>
  )
}
