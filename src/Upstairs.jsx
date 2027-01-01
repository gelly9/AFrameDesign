import { useMemo, useState } from 'react'
import Merged from './Merged'
import { Timber } from './Wood'
import { GLASS } from './Glass'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { UPSTAIRS as U, UP_FLOOR, UP_CEILING, UP_RADIATOR as RAD, UP_AC as AC, UP_PARQUET, UP_BED as BED, UP_DOOR as DOOR, UP_SOCKET as SOCK, UP_SWITCH as SWITCH, UP_LIGHT as LIGHT, JOIST_BOTTOM, STUD_HEIGHT, WALL_HEIGHT, BEAMS, TREAD, STAIR, STAIR_X1, STAIR_Y2, STAIR_RAIL } from './cabinData.js'
import { WhitePaint, TrueColorMaterial } from './materials'
import PlatformBed from './PlatformBed'
import { SocketPlate, SwitchPlate } from './WallPlates'
import Lamp from './Lamp'
import { UpSkirting } from './Skirting'
import { parquetTexture } from './floorTiles'
import { useShadowsOf } from './redraw'

const GABLE_GLASS = GLASS.clone()            // a single sheet, seen from both sides
GABLE_GLASS.side = THREE.DoubleSide
GABLE_GLASS.uniforms = GLASS.uniforms
const FONT = "'Helvetica Neue', Arial, sans-serif"
const Y1 = U.back.y1, Y2 = U.front.y2            // room faces of the back and front glazing
const LEN = Y2 - Y1, MID = (Y1 + Y2) / 2
const HALL_X2 = U.x1 + U.hall.length            // the stairs arrive here
const DOOR_X1 = U.x1 + U.doorFrom
const RIDGE_X = (U.x1 + U.x2) / 2                 // center line
const TAN = Math.tan(U.pitchDeg * Math.PI / 180)
const CEIL_X1 = RIDGE_X - U.ceilingW / 2, CEIL_X2 = RIDGE_X + U.ceilingW / 2
const pts = list => list.map(p => new THREE.Vector2(...p))
const PROFILE = [[U.x1, 0], [U.x2, 0], [CEIL_X2, UP_CEILING], [CEIL_X1, UP_CEILING]]   // room cross-section
const STAND = 1.80 / TAN   // strip with less than 1.80m headroom
const area = r => (U.width * (r.y2 - r.y1)).toFixed(1)

// ── 2D plan ───────────────────────────────────────────────────────
const S = 82, ML = 120, MT = 40
const px = x => ML + (x - U.x1) * S
const py = y => MT + (y - Y1) * S
const INK = '#1e1e1e', GRAY = '#374151', BLUE = '#3a7ca5', RED = '#dc2626'

function Dim({ a, b, at, vertical, label, color = GRAY }) {
  const p = vertical ? [at, py(a), at, py(b)] : [px(a), at, px(b), at]
  const mx = (p[0] + p[2]) / 2, my = (p[1] + p[3]) / 2, w = label.length * 6.6 + 8
  const t = vertical ? [5, 0] : [0, 5]
  return (
    <g stroke={color} strokeWidth={1.1}>
      <line x1={p[0]} y1={p[1]} x2={p[2]} y2={p[3]} />
      <line x1={p[0] - t[0]} y1={p[1] - t[1]} x2={p[0] + t[0]} y2={p[1] + t[1]} />
      <line x1={p[2] - t[0]} y1={p[3] - t[1]} x2={p[2] + t[0]} y2={p[3] + t[1]} />
      <rect x={mx - w / 2} y={my - 8} width={w} height={16} fill="#fff" stroke="none" rx={2} />
      <text x={mx} y={my + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={color} stroke="none">{label}</text>
    </g>
  )
}

function Partition({ y, doorW, wall }) {
  return (
    <g fill={INK}>
      <rect x={px(U.x1)} y={py(y)} width={U.doorFrom * S} height={wall * S} />
      <rect x={px(DOOR_X1 + doorW)} y={py(y)} width={(U.x2 - DOOR_X1 - doorW) * S} height={wall * S} />
      <rect x={px(DOOR_X1)} y={py(y)} width={doorW * S} height={wall * S} fill="#cfe3ef" stroke={BLUE} />
    </g>
  )
}

function Plan() {
  const W = U.width * S, H = LEN * S
  const treads = []
  for (let x = HALL_X2 + 0.2; x < U.x2; x += 0.2)
    treads.push(<line key={x} x1={px(x)} y1={py(U.hall.y1)} x2={px(x)} y2={py(STAIR_Y2)} stroke="#8b7a63" />)
  const cx = px(RIDGE_X)
  const Room = ({ r, name, dy }) => (          // dy keeps the name clear of the light symbol
    <text x={cx} y={py((r.y1 + r.y2) / 2) + dy} textAnchor="middle" fontSize={15} fontWeight={700} fill="#1a1a2e">
      {name}<tspan x={cx} dy={18} fontSize={12} fontWeight={500} fill="#6b7280">{area(r)} m² at floor level</tspan>
    </text>
  )
  const pieces = (r, y) => <>
    <Dim a={U.x1} b={DOOR_X1} at={y} label={U.doorFrom.toFixed(2)} />
    <Dim a={DOOR_X1} b={DOOR_X1 + r.doorW} at={y} label={r.doorW.toFixed(2)} color={BLUE} />
    <Dim a={DOOR_X1 + r.doorW} b={U.x2} at={y} label={(U.x2 - DOOR_X1 - r.doorW).toFixed(2)} />
  </>
  return (
    <svg viewBox={`0 0 ${W + 190} ${H + 130}`} width="100%" style={{ display: 'block' }} fontFamily={FONT}>
      <rect x={px(U.x1)} y={py(Y1)} width={W} height={H} fill="#efebe0" />
      {/* room doors: leaf at its drawn opening, and the swing */}
      {[[U.back.y2, -1, U.back.doorW], [U.front.y1, 1, U.front.doorW]].map(([y, d, w]) => {
        const a = DOOR.open * Math.PI / 180, hx = DOOR_X1
        const tx = px(hx + w * Math.cos(a)), ty = py(y + d * w * Math.sin(a))
        return (
          <g key={y} stroke={BLUE} fill="none">
            <path d={`M ${px(DOOR_X1 + w)} ${py(y)} A ${w * S} ${w * S} 0 0 ${d > 0 ? 1 : 0} ${tx} ${ty}`} strokeDasharray="4 3" />
            <line x1={px(hx)} y1={py(y)} x2={tx} y2={ty} strokeWidth={3} />
          </g>
        )
      })}
      {/* platform beds: platform, mattress, pillows */}
      {[[Y1, 1, BED.depth.back, BED.drawer.len.back], [Y2, -1, BED.depth.front, BED.drawer.len.front]].map(([y, d, depth, len]) => {
        const box = (x, w, a, b, props) => (
          <rect x={px(x)} y={py(Math.min(y + d * a, y + d * b))} width={w * S} height={(b - a) * S} {...props} />
        )
        return (
          <g key={y}>
            {box(U.x1 + BED.h / TAN, U.width - 2 * BED.h / TAN, BED.gap, depth, { fill: '#d9bb92', stroke: '#8a6a45' })}
            {box(RIDGE_X - BED.w / 2, BED.w, BED.gap, BED.gap + BED.l, { fill: '#f6f2ea', stroke: '#8b7a63', rx: 4 })}
            {[-BED.drawer.x2, BED.drawer.x1].map(o => (
              <g key={o}>
                {box(RIDGE_X + o, BED.drawer.x2 - BED.drawer.x1, depth - len, depth, { fill: 'none', stroke: '#4a3322', strokeDasharray: '5 3' })}
                <text x={px(RIDGE_X + o + (BED.drawer.x2 - BED.drawer.x1) / 2)} y={py(y + d * (depth - len / 2)) + 4} textAnchor="middle" fontSize={9} fontWeight={600} fill="#4a3322">DRAWER</text>
              </g>
            ))}
            {[-1, 1].map(k => (
              <circle key={k} cx={px(RIDGE_X + k * BED.lamp.x)} cy={py(y + d * BED.lamp.y)} r={5.5} fill="#ffd98a" stroke={INK} strokeWidth={1.4} />
            ))}
            {[0.05 - BED.w / 2, 0.05].map(o => <g key={o}>{box(RIDGE_X + o, BED.w / 2 - 0.10, BED.gap + 0.06, BED.gap + 0.46, { fill: '#fff', stroke: '#b9ad98', rx: 5 })}</g>)}
            <text x={cx} y={py(y + d * 0.75) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#8b7a63">BED {BED.w.toFixed(2)} × {BED.l.toFixed(2)}</text>
          </g>
        )
      })}
      {/* under 1.80m headroom */}
      {[U.x1, U.x2 - STAND].map(x => (
        <rect key={x} x={px(x)} y={py(Y1)} width={STAND * S} height={H} fill="#c9a26a" opacity={0.2} />
      ))}
      {[U.x1 + STAND, U.x2 - STAND].map(x => (
        <line key={x} x1={px(x)} y1={py(Y1)} x2={px(x)} y2={py(Y2)} stroke="#b58a52" strokeDasharray="6 4" />
      ))}
      {/* stairwell */}
      <rect x={px(HALL_X2)} y={py(U.hall.y1)} width={(U.x2 - HALL_X2) * S} height={(STAIR_Y2 - U.hall.y1) * S} fill="#ddd3c1" stroke="#8b7a63" />
      {treads}
      <text x={(px(HALL_X2) + px(U.x2)) / 2} y={py((U.hall.y1 + U.hall.y2) / 2) + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#6b5a43">← STAIRS</text>
      <text x={px(U.x1 + 0.55)} y={py((U.hall.y1 + U.hall.y2) / 2) + 14} textAnchor="middle" fontSize={13} fontWeight={700} fill="#1a1a2e">HALL</text>
      <Partition {...U.back} y={U.back.y2} />
      <Partition {...U.front} y={U.hall.y2} />
      <rect x={px(U.x1)} y={py(Y1)} width={W} height={H} fill="none" stroke={INK} strokeWidth={5} />
      {/* glazed end walls, with the post in the middle */}
      {[Y1, Y2].map(y => (
        <g key={y}>
          <rect x={px(U.x1)} y={py(y) - 4} width={W} height={8} fill="#cfe3ef" stroke={BLUE} />
          <rect x={cx - 0.075 * S} y={py(y) - 6} width={0.15 * S} height={12} fill="#8b6f47" stroke="#3d2f1f" />
        </g>
      ))}
      {[U.back.y2 - RAD.d, U.front.y1].map(y => (
        <rect key={y} x={px(RAD_X - RAD.w / 2)} y={py(y)} width={RAD.w * S} height={RAD.d * S} fill="#2b2e31" />
      ))}
      {/* air-conditioners, above head height */}
      {[U.back.y2 - AC.d, U.front.y1].map(y => (
        <g key={y}>
          <rect x={px(RIDGE_X - AC.w / 2)} y={py(y)} width={AC.w * S} height={AC.d * S} fill="#1f2021" stroke={INK} />
          <text x={px(RIDGE_X)} y={py(y + AC.d / 2) + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff">AC</text>
        </g>
      ))}
      {/* ceiling lights */}
      {LIGHTS.map(({ id, y }) => (
        <g key={id} stroke="#c0392b" strokeWidth={1.4}>
          <circle cx={px(RIDGE_X)} cy={py(y)} r={7} fill="#fff3c9" />
          <path d={`M ${px(RIDGE_X) - 5} ${py(y) - 5} l 10 10 m 0 -10 l -10 10`} />
        </g>
      ))}
      {/* hall light switch */}
      <rect x={px(DOOR_X1 + U.back.doorW + SOCK.fromDoor) - 4} y={py(U.hall.y1) + 2} width={8} height={8} fill="#fff" stroke="#c0392b" strokeWidth={1.5} />
      <text x={px(DOOR_X1 + U.back.doorW + SOCK.fromDoor) + 9} y={py(U.hall.y1) + 10} fontSize={8.5} fontWeight={600} fill="#c0392b">hall switch h={SWITCH.fromFloor.toFixed(2)}</text>
      {/* double wall sockets, drawn over the AC above them */}
      {[[U.back.y2, -1, U.back.doorW], [U.front.y1, 1, U.front.doorW]].map(([y, d, w]) => {
        const x = px(DOOR_X1 + w + SOCK.fromDoor)
        return (
          <g key={y}>
            {[-5, 5].map(o => <circle key={o} cx={x + o} cy={py(y) + d * 6} r={4} fill="#fff" stroke="#c0392b" strokeWidth={1.5} />)}
            <text x={x + 14} y={py(y) + d * 6 + 3} fontSize={8.5} fontWeight={600} fill="#c0392b">2× h={SOCK.fromFloor.toFixed(2)} · switch h={SWITCH.fromFloor.toFixed(2)}</text>
          </g>
        )
      })}
      <Room r={U.back} name="BACK ROOM" dy={-30} />
      <Room r={U.front} name="FRONT ROOM" dy={24} />
      <Dim a={U.x1} b={U.x2} at={py(Y1) - 20} label={`${U.width.toFixed(2)} m`} />
      {pieces(U.back, py(U.back.y2) - 30)}
      {pieces(U.front, py(U.front.y1) + 30)}
      <Dim a={U.x1} b={HALL_X2} at={py(U.hall.y1) + 16} label={U.hall.length.toFixed(2)} />
      {[U.back, U.hall, U.front].map(r => (
        <Dim key={r.y1} vertical a={r.y1} b={r.y2} at={px(U.x1) - 34} label={`${(r.y2 - r.y1).toFixed(2)} m`} />
      ))}
      {[[U.back.y2, U.back.wall], [U.hall.y2, U.front.wall]].map(([y, t]) => (
        <text key={y} x={px(U.x2) + 10} y={py(y + t / 2) + 4} fontSize={12} fontWeight={600} fill={GRAY}>{t.toFixed(2)} m</text>
      ))}
      <text x={cx} y={py(Y2) + 24} textAnchor="middle" fontSize={12} fontWeight={700} fill={BLUE}>ENTRANCE SIDE</text>
      <text x={cx} y={py(Y2) + 46} textAnchor="middle" fontSize={11} fill="#8a6a3a">Shaded: less than 1.80 m headroom (estimated slope)</text>
      <text x={cx} y={py(Y2) + 64} textAnchor="middle" fontSize={11} fontWeight={600} fill={RED}>? From photos, not measured: ceiling height, window bars, slope, door side</text>
    </svg>
  )
}

// ── 3D ────────────────────────────────────────────────────────────
// Partition filling the room cross-section, with a door cut out.
function Partition3D({ y, thick, doorW, opacity }) {
  const geo = useMemo(() => {
    // the door is a notch in the outline, so no sill is left on the floor
    const [a, b, ...top] = PROFILE
    const x2 = DOOR_X1 + doorW
    const s = new THREE.Shape(pts([a, [DOOR_X1, 0], [DOOR_X1, U.doorH], [x2, U.doorH], [x2, 0], b, ...top]))
    return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
  }, [thick, doorW])
  return (
    <mesh geometry={geo} position={[0, 0, y]} castShadow receiveShadow>
      <WhitePaint side={THREE.DoubleSide}
                            transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
    </mesh>
  )
}

const BEAM_TOP = STUD_HEIGHT + BEAMS[1].height
// The stairs are narrower than the hall: the floor runs on beside them as a ledge, out
// to the slats, but behind the top tread, which lies level with it.
const LEDGE = { x: STAIR_X1 + STAIR.treadDepth + TREAD.overhang / 2, y: STAIR_RAIL.y - STAIR_RAIL.slat / 2 - 0.01 }
const TRIM = 0.02   // thickness of the stairwell lining, set into the floor edge

function UpFloor() {
  const geo = useMemo(() => {
    const rect = (C, x1, y1, x2, y2) => new C([[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(p => new THREE.Vector2(...p)))
    const s = [                                  // open at the stairwell, right to the slope
      rect(THREE.Shape, U.x1, Y1, U.x2, U.hall.y1 - TRIM), rect(THREE.Shape, U.x1, U.hall.y2 + TRIM, U.x2, Y2),
      rect(THREE.Shape, U.x1, U.hall.y1 - TRIM, HALL_X2 - TRIM, U.hall.y2 + TRIM),
      // the doorways reach a little past the top step: floor up to the hall walls there
      rect(THREE.Shape, HALL_X2 - TRIM, U.hall.y1 - TRIM, DOOR_X1 + U.back.doorW, U.hall.y1),
      rect(THREE.Shape, HALL_X2 - TRIM, U.hall.y2, DOOR_X1 + U.front.doorW, U.hall.y2 + TRIM),
      // the ledge beside the stairs
      new THREE.Shape([[HALL_X2 - TRIM, U.hall.y2], [HALL_X2 - TRIM, STAIR_Y2], [LEDGE.x, STAIR_Y2], [LEDGE.x, LEDGE.y],
        [U.x2, LEDGE.y], [U.x2, U.hall.y2]].map(p => new THREE.Vector2(...p))),
    ]
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false })
    g.rotateX(Math.PI / 2)                       // plan y → world z, thickness downward
    return g
  }, [])
  return <mesh geometry={geo} castShadow receiveShadow><TrueColorMaterial map={parquetTexture(UP_PARQUET)} roughness={0.65} side={THREE.DoubleSide} /></mesh>
}

function Slope({ side, opacity }) {
  const run = (U.width - U.ceilingW) / 2, len = Math.hypot(run, UP_CEILING)
  const foot = side < 0 ? U.x1 : U.x2, top = side < 0 ? CEIL_X1 : CEIL_X2
  return (
    <mesh position={[(foot + top) / 2, UP_CEILING / 2, MID]} rotation={[0, 0, -side * Math.atan2(UP_CEILING, run)]} receiveShadow>
      <boxGeometry args={[len, 0.02, LEN]} />
      <WhitePaint transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} side={THREE.DoubleSide} />
    </mesh>
  )
}

function FlatCeiling({ opacity }) {
  return (
    <mesh position={[RIDGE_X, UP_CEILING + 0.01, MID]} receiveShadow>
      <boxGeometry args={[U.ceilingW, 0.02, LEN]} />
      <WhitePaint transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
    </mesh>
  )
}

// Glazed end wall: black frame with three panes on each side of a timber post.
// `y` is the room face; `out` points outside.
function GlassGable({ y, out }) {
  const g = U.glazing
  const geo = useMemo(() => {
    const s = new THREE.Shape(pts(PROFILE))
    const side = g.frame / Math.sin(U.pitchDeg * Math.PI / 180)      // sloped frame, measured level
    const inner = U.width / 2 - g.post / 2 - 0.08                    // slope foot → pane edge by the post
    const tiers = [
      [g.frame, g.bars[0] - g.barH / 2],
      [g.bars[0] + g.barH / 2, g.bars[1] - g.barH / 2],
      [g.bars[1] + g.barH / 2, Math.min(UP_CEILING - 0.05, (inner - side) * TAN)],
    ]
    for (const [a, b] of tiers) {
      const p = [[side + a / TAN, a], [inner, a], [inner, b], [side + b / TAN, b]]
      s.holes.push(new THREE.Path(pts(p.map(([d, h]) => [U.x1 + d, h]))))
      s.holes.push(new THREE.Path(pts(p.map(([d, h]) => [U.x2 - d, h]))))
    }
    // sashes of the opening panes (middle tier), standing 1.5cm proud on the room side
    const [a, b] = tiers[1], w = g.sash, slant = w / Math.sin(U.pitchDeg * Math.PI / 180)
    const ring = (lo, hi, foot, post) => [[foot + lo / TAN, lo], [post, lo], [post, hi], [foot + hi / TAN, hi]]
    const sashes = [d => U.x1 + d, d => U.x2 - d].map(X => {
      const at = p => pts(p.map(([d, h]) => [X(d), h]))
      const sh = new THREE.Shape(at(ring(a, b, side, inner)))
      sh.holes.push(new THREE.Path(at(ring(a + w, b - w, side + slant, inner - w))))
      return { geo: new THREE.ExtrudeGeometry(sh, { depth: g.thick, bevelEnabled: false }), handle: [X(side + slant / 2 + (a + b) / 2 / TAN), (a + b) / 2] }
    })
    return { frame: new THREE.ExtrudeGeometry(s, { depth: g.thick, bevelEnabled: false }), sashes }
  }, [g])
  const glass = useMemo(() => new THREE.ShapeGeometry(new THREE.Shape(pts(PROFILE))), [])
  return (
    <group>
      <mesh geometry={geo.frame} position={[0, 0, out < 0 ? y - g.thick : y]} castShadow>
        <meshStandardMaterial color="#16181a" roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {geo.sashes.map(({ geo: sash, handle: [hx, hy] }, i) => (
        <group key={i}>
          <mesh geometry={sash} position={[0, 0, (out < 0 ? y - g.thick : y) - out * 0.015]}>
            <meshStandardMaterial color="#26292c" roughness={0.5} side={THREE.DoubleSide} />
          </mesh>
          {/* handle, in line with the sloped side */}
          <group position={[hx, hy, y]} rotation={[0, 0, (i ? 1 : -1) * (90 - U.pitchDeg) * Math.PI / 180]}>
            <mesh position={[0, 0, -out * 0.025]}><boxGeometry args={[0.03, 0.07, 0.02]} /><meshStandardMaterial color="#8d9092" roughness={0.4} /></mesh>
            <mesh position={[0, -0.05, -out * 0.045]}><boxGeometry args={[0.02, 0.13, 0.02]} /><meshStandardMaterial color="#8d9092" roughness={0.4} /></mesh>
          </group>
        </group>
      ))}
      <mesh geometry={glass} position={[0, 0, y + out * g.thick / 2]}>
        <primitive object={GABLE_GLASS} attach="material" />
      </mesh>
      {/* timber post on the room side of the frame */}
      <Timber position={[RIDGE_X, UP_CEILING / 2, y - out * 0.03]} size={[g.post, UP_CEILING - 0.002, 0.08]} cut={y > MID ? 40 : 41} />
    </group>
  )
}

// Upright column radiator on a partition; `y` is the wall face, `out` points
// into the room.
const RAD_X = DOOR_X1 - RAD.fromDoor - RAD.w / 2
function Radiator({ y, out }) {
  const n = 7, pitch = RAD.w / n, z = y + out * (RAD.d - 0.025)
  const mat = <meshStandardMaterial color="#2b2e31" roughness={0.45} metalness={0.3} />
  const mid = RAD.fromFloor + RAD.h / 2
  return (
    <group position={[RAD_X, 0, z]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[(i - (n - 1) / 2) * pitch, mid, 0]} castShadow>
          <boxGeometry args={[pitch - 0.016, RAD.h, 0.05]} />{mat}
        </mesh>
      ))}
      {/* headers, wall brackets, pipes to the floor */}
      {[0.06, RAD.h - 0.06].map(h => (
        <mesh key={h} position={[0, RAD.fromFloor + h, -out * 0.03]}>
          <boxGeometry args={[RAD.w - 0.02, 0.05, 0.05]} />{mat}
        </mesh>
      ))}
      {[-1, 1].map(k => (
        <mesh key={k} position={[k * (RAD.w / 2 - 0.04), RAD.fromFloor / 2, 0]}>
          <cylinderGeometry args={[0.009, 0.009, RAD.fromFloor, 12]} />
          <meshStandardMaterial color="#b9bdc2" roughness={0.35} metalness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

// Wall-mounted air-conditioner; `y` is the wall face, `out` points into the room.
function AirCon({ y, out }) {
  return (
    <group position={[RIDGE_X, AC.bottom + AC.h / 2, y + out * AC.d / 2]}>
      <mesh castShadow>
        <boxGeometry args={[AC.w, AC.h, AC.d]} />
        <meshStandardMaterial color="#1f2021" roughness={0.6} />
      </mesh>
      {/* outlet flap along the lower front edge, seam above it, status light */}
      <mesh position={[0, -AC.h / 2 + 0.03, out * (AC.d / 2 - 0.012)]} rotation={[-out * 0.5, 0, 0]}>
        <boxGeometry args={[AC.w - 0.08, 0.05, 0.03]} />
        <meshStandardMaterial color="#0c0d0e" roughness={0.5} />
      </mesh>
      <mesh position={[0, -AC.h / 2 + 0.075, out * AC.d / 2]}>
        <boxGeometry args={[AC.w - 0.02, 0.004, 0.004]} />
        <meshStandardMaterial color="#55595d" />
      </mesh>
      <mesh position={[AC.w / 2 - 0.08, -0.01, out * AC.d / 2]}>
        <boxGeometry args={[0.02, 0.006, 0.004]} />
        <meshStandardMaterial color="#7fd6a0" emissive="#7fd6a0" emissiveIntensity={0.8} />
      </mesh>
    </group>
  )
}

// White lining of the floor build-up around the stairwell, its faces flush with
// the hall walls above (and, on the back side, the step wall below). At the foot of
// the stairs the roof slope carries on down to the top of beam B2.
function StairwellTrim() {
  const b2 = BEAMS.find(b => b.id === 'B2')
  const xb = b2.x - b2.width / 2 + 0.005
  const slope = useMemo(() => {
    const hb = BEAM_TOP - UP_FLOOR
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts([[U.x2, 0], [xb, hb], [xb + 0.02, hb], [U.x2 + 0.02, 0]])),
      { depth: U.hall.y2 - U.hall.y1, bevelEnabled: false })
    return g.translate(0, 0, U.hall.y1)
  }, [])
  // white edge of the ledge under its parquet, down to the board over the slats
  const ledge = useMemo(() => {
    const hb = BEAM_TOP - UP_FLOOR, low = JOIST_BOTTOM + STAIR_RAIL.header - UP_FLOOR
    const at = h => U.x2 + (xb - U.x2) * h / hb                  // the slope at height h
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts([[LEDGE.x, -0.05], [at(-0.05), -0.05], [at(low), low], [LEDGE.x, low]])),
      { depth: U.hall.y2 - LEDGE.y, bevelEnabled: false })
    return g.translate(0, 0, LEDGE.y)
  }, [])
  const full = UP_FLOOR - JOIST_BOTTOM - 0.004, t = TRIM      // ends just above the joists' undersides
  const nx = DOOR_X1 + U.back.doorW, sx = DOOR_X1 + U.front.doorW
  const box = (x1, x2, y1, y2, key, h = full, top = 0) => (
    <mesh key={key} receiveShadow position={[(x1 + x2) / 2, top - h / 2, (y1 + y2) / 2]}>
      <boxGeometry args={[x2 - x1, h, y2 - y1]} />
      <WhitePaint />
    </mesh>
  )
  return [
    box(HALL_X2, nx, U.hall.y1 - t, U.hall.y1, 'n0', UP_FLOOR - WALL_HEIGHT - 0.05, -0.05),   // under the doorway floors
    box(HALL_X2, sx, U.hall.y2, U.hall.y2 + t, 's0', full - 0.05, -0.05),
    box(nx, xb, U.hall.y1 - t, U.hall.y1, 'n', UP_FLOOR - WALL_HEIGHT),     // down to the top of the step wall
    box(sx, xb, U.hall.y2, U.hall.y2 + t, 's'),
    box(HALL_X2 - t, HALL_X2, U.hall.y1, U.hall.y2, 'w', full - TREAD.thick, -TREAD.thick),   // under the top tread, which meets the parquet
    box(HALL_X2, LEDGE.x, STAIR_Y2, U.hall.y2, 'l0', full - 0.05 - STAIR_RAIL.header, -0.05),
    <mesh key="ledge" receiveShadow geometry={ledge}><WhitePaint /></mesh>,
    <mesh key="slope" receiveShadow geometry={slope}><WhitePaint side={THREE.DoubleSide} /></mesh>,
  ]
}

// Pine frame lining a doorway in a partition that starts at plan y.
// The three ceiling lights, each with the wall face its switch is on.
const LIGHTS = [
  { id: 'back',  y: (U.back.y1 + U.back.y2) / 2,   sw: { y: U.back.y2, out: -1, doorW: U.back.doorW } },
  { id: 'hall',  y: (U.hall.y1 + U.hall.y2) / 2,   sw: { y: U.hall.y1, out: 1, doorW: U.back.doorW } },
  { id: 'front', y: (U.front.y1 + U.front.y2) / 2, sw: { y: U.front.y1, out: 1, doorW: U.front.doorW } },
]

// Flat black ceiling light with an opal disc.
export function CeilingLight({ position, on, name }) {
  const r = LIGHT.d / 2
  return (
    <group position={position}>
      <mesh position={[0, -LIGHT.h / 2, 0]}>
        <cylinderGeometry args={[r, r, LIGHT.h, 56]} />
        <TrueColorMaterial color="#1c1c1c" roughness={0.5} />
      </mesh>
      <mesh position={[0, -LIGHT.h - 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r - 0.012, 56]} />
        <meshStandardMaterial color="#fff6e6" emissive="#ffe3b8" emissiveIntensity={on ? 1.3 : 0} toneMapped={!on} />
      </mesh>
      <Lamp on={on} name={name} position={[0, -0.25, 0]} intensity={6} distance={5} color="#ffeed2" />
    </group>
  )
}

// Vertical double wall socket, black. `y` is the room face of the partition, `out` points into the room.
function WallSocket({ y, out, doorW }) {
  return (
    <SocketPlate count={2} vertical position={[DOOR_X1 + doorW + SOCK.fromDoor, SOCK.fromFloor, y]}
                 rotation={[0, out > 0 ? 0 : Math.PI, 0]} />
  )
}

// Black light switch, by default above the socket; same coordinates as WallSocket.
export function WallSwitch({ y, out, doorW, x = DOOR_X1 + doorW + SOCK.fromDoor }) {
  return (
    <SwitchPlate position={[x, SWITCH.fromFloor, y]}
                 rotation={[0, out > 0 ? 0 : Math.PI, 0]} />
  )
}

// Room door, hinged on the radiator side. `y` is the room face of the
// partition, `out` points into the room (±1). Click to open or close.
function DoorLeaf({ y, out, doorW }) {
  const [open, setOpen] = useState(true)
  useShadowsOf(open)
  const w = doorW - 2 * DOOR.frame - 0.006, h = U.doorH - DOOR.frame - 0.01
  const toggle = e => { if (e.delta < 5) { e.stopPropagation(); setOpen(o => !o) } }
  return (
    <group position={[DOOR_X1 + DOOR.frame, 0, y + out * 0.015]}
           rotation={[0, open ? -out * DOOR.open * Math.PI / 180 : 0, 0]} onClick={toggle}>
      <mesh position={[w / 2, h / 2 + 0.006, -out * DOOR.t / 2]} castShadow receiveShadow>
        <boxGeometry args={[w, h, DOOR.t]} />
        <TrueColorMaterial color="#c08a52" roughness={0.7} />
      </mesh>
      {[0.03, -DOOR.t - 0.03].map(z => (
        <mesh key={z} position={[w - 0.11, 1.02, out * z]}>
          <boxGeometry args={[0.13, 0.016, 0.016]} />
          <meshStandardMaterial color="#1a1a1a" roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function DoorFrame({ y, doorW, wall }) {
  const t = 0.03, d = wall + 0.03, z = y + wall / 2, x2 = DOOR_X1 + doorW
  const box = (x, h, w, hh) => (
    <mesh key={`${x}-${h}`} position={[x, h, z]} castShadow>
      <boxGeometry args={[w, hh, d]} />
      <meshStandardMaterial color="#b5793f" roughness={0.75} />
    </mesh>
  )
  return [
    box(DOOR_X1 + t / 2, U.doorH / 2, t, U.doorH),
    box(x2 - t / 2, U.doorH / 2, t, U.doorH),
    box((DOOR_X1 + x2) / 2, U.doorH - t / 2, doorW - 2 * t, t),
  ]
}

// The upper floor in plan coords, standing on y = 0.
export function UpstairsModel({ solid = false, slopes = true, lampsOn = false }) {
  const o = solid ? 1 : 0.35
  return (
    <group>
      <UpFloor />
      <UpSkirting />
      <Merged>
        <StairwellTrim />
        <GlassGable y={Y1} out={-1} />
        <GlassGable y={Y2} out={1} />
        <PlatformBed y={Y1} dir={1} depth={BED.depth.back} drawerLen={BED.drawer.len.back} lampsOn={lampsOn} />
        <PlatformBed y={Y2} dir={-1} depth={BED.depth.front} drawerLen={BED.drawer.len.front} lampsOn={lampsOn} />
        <AirCon y={U.back.y2} out={-1} />
        <AirCon y={U.front.y1} out={1} />
        <Radiator y={U.back.y2} out={-1} />
        <Radiator y={U.front.y1} out={1} />
        <WallSocket y={U.back.y2} out={-1} doorW={U.back.doorW} />
        <WallSocket y={U.front.y1} out={1} doorW={U.front.doorW} />
        <DoorFrame y={U.back.y2} doorW={U.back.doorW} wall={U.back.wall} />
        <DoorFrame y={U.hall.y2} doorW={U.front.doorW} wall={U.front.wall} />
      </Merged>
      <Partition3D y={U.back.y2} thick={U.back.wall} doorW={U.back.doorW} opacity={solid ? 1 : 0.9} />
      <Partition3D y={U.hall.y2} thick={U.front.wall} doorW={U.front.doorW} opacity={solid ? 1 : 0.9} />
      {LIGHTS.map(({ id, y, sw }) => (
        <group key={id}>
          <CeilingLight name={id} position={[RIDGE_X, UP_CEILING, y]} on={lampsOn} />
          <WallSwitch {...sw} />
        </group>
      ))}
      <DoorLeaf y={U.back.y2} out={-1} doorW={U.back.doorW} />
      <DoorLeaf y={U.front.y1} out={1} doorW={U.front.doorW} />
      {slopes && <><Slope side={-1} opacity={o} /><Slope side={1} opacity={o} /><FlatCeiling opacity={o} /></>}
    </group>
  )
}

function Scene({ roof }) {
  const zMid = (U.hall.y1 + U.hall.y2) / 2, hallW = U.hall.y2 - U.hall.y1
  return (
    <group position={[-RIDGE_X, 0, -MID]}>
      <UpstairsModel slopes={roof} />
      {/* top of the stairs, schematic */}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[HALL_X2 + 0.1 + i * 0.2, -0.27 * (i + 1), zMid]} castShadow>
          <boxGeometry args={[0.25, 0.05, hallW - 0.16]} />
          <meshStandardMaterial color={TREAD.color} roughness={0.6} />
        </mesh>
      ))}
      {/* 1.80m figure in the front room */}
      <group position={[RIDGE_X, 0, 5.4]}>
        <mesh position={[0, 0.77, 0]} castShadow><capsuleGeometry args={[0.17, 1.2, 6, 16]} /><meshStandardMaterial color="#3f5d73" /></mesh>
        <mesh position={[0, 1.68, 0]} castShadow><sphereGeometry args={[0.12, 20, 20]} /><meshStandardMaterial color="#caa07a" /></mesh>
      </group>
    </group>
  )
}

export default function Upstairs() {
  const [roof, setRoof] = useState(true)
  return (
    <div style={{ padding: 24, fontFamily: FONT }}>
      <h1 style={{ margin: '0 0 4px', fontSize: 24, color: '#1a1a2e' }}>Upstairs</h1>
      <p style={{ margin: '0 0 18px', color: '#6b7280', fontSize: 14 }}>Hall at the top of the stairs, larger room over the entrance, smaller room at the back. Click a door or drawer to open it, or a reading lamp to turn it (book, wall).</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 20, alignItems: 'start' }}>
        <div style={{ background: '#fff', borderRadius: 12, padding: 12 }}><Plan /></div>
        <div style={{ height: '80vh', background: '#1a1f2a', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
          <Canvas shadows frameloop="demand" camera={{ position: [8.5, 7.5, 9.5], fov: 42 }}>
            <ambientLight intensity={0.9} />
            <directionalLight position={[6, 12, 5]} intensity={1.3} castShadow shadow-normalBias={0.04} shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
            <Scene roof={roof} />
            <OrbitControls target={[0, 0.8, 0]} minDistance={2.5} maxDistance={20} />
          </Canvas>
          <button onClick={() => setRoof(r => !r)} style={{
            position: 'absolute', top: 16, right: 16, padding: '7px 14px', borderRadius: 6, cursor: 'pointer',
            border: '1px solid rgba(255,255,255,0.15)', background: roof ? '#9ec8e0' : 'rgba(0,0,0,0.45)',
            color: roof ? '#1a1f2a' : '#cbd5e1', fontSize: 12, fontWeight: 600,
          }}>{roof ? 'Hide slopes' : 'Show slopes'}</button>
        </div>
      </div>
    </div>
  )
}
