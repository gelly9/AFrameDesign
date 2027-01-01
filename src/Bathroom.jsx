import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import {
  W_TOP, WALL_THICK, WALL_HEIGHT, JOIST_BOTTOM, KNEE_WALL_HEIGHT, ROOF_PITCH_DEG,
  BATH as B, BATH_FIT as F, BATH_WINDOW as BW, BATH_STUCCO, BATH_DOOR_Y, BATHROOM_DOOR, FLOOR_OPTIONS,
} from './cabinData.js'
import { floorTexture, stuccoTexture } from './floorTiles'
import { TrueColorMaterial, WhitePaint } from './materials'
import Merged from './Merged'
import { Mirror } from './Glass'
import { BathSkirting } from './Skirting'
import { useShadowsOf } from './redraw'

const TAN = Math.tan(ROOF_PITCH_DEG * Math.PI / 180)
const MID = (B.y1 + B.y2) / 2, LEN = B.y2 - B.y1
const FLAT_X2 = B.x2 - (JOIST_BOTTOM - KNEE_WALL_HEIGHT) / TAN       // where the slope meets the ceiling
const WHITE = '#f4f3f0', BLACK = '#1a1a1a', OAK = '#c9a26a'
const TILE = FLOOR_OPTIONS.find(o => o.id === 'greige')

const rect = (x1, y1, x2, y2) =>
  new THREE.Shape([[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(p => new THREE.Vector2(...p)))

// Turns a flat shape's front to -z. A face seen from behind would lie in its own shadow.
function facingBack(g) {
  const n = g.attributes.normal, a = g.index.array
  for (let i = 0; i < n.count; i++) n.setZ(i, -1)
  for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]
  return g
}

// Box between two plan corners, from height h1 to h2.
function Box({ x1, y1, x2, y2, h1 = 0, h2, r = 0, children }) {
  const args = [x2 - x1, h2 - h1, y2 - y1], position = [(x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2]
  return r
    ? <RoundedBox args={args} radius={r} smoothness={4} position={position} castShadow receiveShadow>{children}</RoundedBox>
    : <mesh position={position} castShadow receiveShadow><boxGeometry args={args} />{children}</mesh>
}

const Glass = props => (
  <Box {...props}>
    <meshStandardMaterial color="#cfe3e6" transparent opacity={0.22} roughness={0.05} depthWrite={false} />
  </Box>
)

// Floor, outer back wall, low vertical wall, slope and ceiling.
function Shell({ tile, opacity, onPick }) {
  const floor = useMemo(() => {
    const s = rect(W_TOP, BATH_DOOR_Y[0], B.x1, BATH_DOOR_Y[1])      // through the doorway
    return new THREE.ExtrudeGeometry([rect(B.x1, B.y1, B.x2, B.y2), s], { depth: 0.10, bevelEnabled: false })
  }, [])
  const back = useMemo(() => {                                       // top follows the roof
    const xo = B.x2 + WALL_THICK, eave = B.x2 + 0.40
    const s = new THREE.Shape([[B.x1, 0], [xo, 0], [xo, (eave - xo) * TAN - 0.25], [eave - (WALL_HEIGHT + 0.25) / TAN, WALL_HEIGHT], [B.x1, WALL_HEIGHT]]
      .map(p => new THREE.Vector2(...p)))
    const wl = BW.cx - BW.width / 2, wr = BW.cx + BW.width / 2, top = BW.sillHeight + BW.height
    s.holes.push(new THREE.Path([[wl, BW.sillHeight], [wr, BW.sillHeight], [wr, top], [wl, top]].map(p => new THREE.Vector2(...p))))
    return new THREE.ExtrudeGeometry(s, { depth: WALL_THICK, bevelEnabled: false })
  }, [])
  const vanityWall = useMemo(() => facingBack(new THREE.ShapeGeometry(new THREE.Shape(         // under the slope
    [[B.x1, 0], [B.x2, 0], [B.x2, KNEE_WALL_HEIGHT], [FLAT_X2, JOIST_BOTTOM], [B.x1, JOIST_BOTTOM]].map(p => new THREE.Vector2(...p))))), [])
  const paint = <WhitePaint transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} side={THREE.DoubleSide} />
  const T = 0.025, run = B.x2 - FLAT_X2, rise = JOIST_BOTTOM - KNEE_WALL_HEIGHT, ang = Math.atan2(rise, run)
  return (
    <group>
      <mesh geometry={floor} rotation={[Math.PI / 2, 0, 0]} receiveShadow
            onClick={e => { e.stopPropagation(); onPick(e.point) }}>
        <TrueColorMaterial map={floorTexture(tile)} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={vanityWall} position={[0, 0, B.y2 - 0.004]} receiveShadow>
        <TrueColorMaterial map={stuccoTexture(BATH_STUCCO)} fill={0.3} roughness={0.45} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={back} position={[0, 0, B.y1 - WALL_THICK]} castShadow receiveShadow>{paint}</mesh>
      <mesh position={[B.x2 + T / 2, KNEE_WALL_HEIGHT / 2 - 0.05, MID]} castShadow receiveShadow>
        <boxGeometry args={[T, KNEE_WALL_HEIGHT + 0.10, LEN]} />{paint}
      </mesh>
      <mesh position={[(B.x2 + FLAT_X2) / 2 + Math.sin(ang) * T / 2, (KNEE_WALL_HEIGHT + JOIST_BOTTOM) / 2 + Math.cos(ang) * T / 2, MID]}
            rotation={[0, 0, -ang]} castShadow receiveShadow>
        <boxGeometry args={[Math.hypot(run, rise), T, LEN]} />{paint}
      </mesh>
      <mesh position={[(B.x1 + FLAT_X2) / 2, JOIST_BOTTOM + T / 2, MID]} castShadow receiveShadow>
        <boxGeometry args={[FLAT_X2 - B.x1, T, LEN]} />{paint}
      </mesh>
    </group>
  )
}

// Opens into the bathroom, hinged on the jamb nearer the stairs. Click to open or close.
function Door() {
  const [open, setOpen] = useState(true)
  useShadowsOf(open)
  const [y1, y2] = BATH_DOOR_Y, h = BATHROOM_DOOR.height, J = 0.04, w = y2 - y1 - 2 * J
  const wood = <TrueColorMaterial color="#4a3925" />
  const frame = <TrueColorMaterial color="#241a10" />
  const [fx1, fx2] = [W_TOP - 0.01, B.x1 + 0.01]
  return (
    <group>
      <Box x1={fx1} x2={fx2} y1={y1} y2={y1 + J} h2={h}>{frame}</Box>
      <Box x1={fx1} x2={fx2} y1={y2 - J} y2={y2} h2={h}>{frame}</Box>
      <Box x1={fx1} x2={fx2} y1={y1} y2={y2} h1={h - J} h2={h}>{frame}</Box>
      <group position={[B.x1, 0, y2 - J]} rotation={[0, open ? -Math.PI / 2 : 0, 0]}
             onClick={e => { e.stopPropagation(); setOpen(o => !o) }}>
        <mesh position={[-0.02, h / 2 - 0.015, -w / 2]} castShadow receiveShadow>
          <boxGeometry args={[0.04, h - J - 0.02, w]} />{wood}
        </mesh>
        {[-1, 1].map(s => (
          <mesh key={s} position={[-0.02 + s * 0.045, 1.05, -w + 0.11]}>
            <boxGeometry args={[0.02, 0.022, 0.13]} />
            <meshStandardMaterial color="#c9ccd0" roughness={0.35} metalness={0.7} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Shower() {
  const S = F.shower, H = JOIST_BOTTOM
  const wall = useMemo(() => ({
    back: new THREE.ShapeGeometry(rect(0, 0, S.x2 - S.x1, H)),
    side: facingBack(new THREE.ShapeGeometry(rect(0, 0, S.y2 - S.y1, H))),
  }), [])
  const tiles = <TrueColorMaterial map={floorTexture(TILE)} side={THREE.DoubleSide} />
  const black = <TrueColorMaterial color={BLACK} />
  const hx = S.x1 + S.head
  return (
    <group>
      <mesh geometry={wall.back} position={[S.x1, 0, S.y1 + 0.006]} receiveShadow>{tiles}</mesh>
      <mesh geometry={wall.side} position={[S.x1 + 0.006, 0, S.y1]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>{tiles}</mesh>
      {/* flush tray with a channel drain */}
      <Box x1={S.x1} x2={S.x2} y1={S.y1} y2={S.y2} h1={0} h2={0.006}><TrueColorMaterial map={null} color="#9c8f7e" /></Box>
      <Box x1={S.x1 + 0.1} x2={S.x2 - 0.1} y1={S.y1 + 0.10} y2={S.y1 + 0.17} h1={0.006} h2={0.009}>{black}</Box>
      {/* glass: beside the toilet, and the wet half of the front */}
      <Glass x1={S.x2 - 0.01} x2={S.x2} y1={S.y1} y2={S.y2} h2={2.05} />
      <Glass x1={S.x1} x2={S.x1 + S.glass} y1={S.y2 - 0.01} y2={S.y2} h2={2.05} />
      <Box x1={S.x2 - 0.016} x2={S.x2 + 0.006} y1={S.y1} y2={S.y2} h1={2.05} h2={2.075}>{black}</Box>
      <Box x1={S.x1} x2={S.x1 + S.glass} y1={S.y2 - 0.016} y2={S.y2 + 0.006} h1={2.05} h2={2.075}>{black}</Box>
      <Box x1={S.x1 + S.glass - 0.02} x2={S.x1 + S.glass} y1={S.y2 - 0.016} y2={S.y2 + 0.006} h2={2.05}>{black}</Box>
      {/* rain shower, on the window wall */}
      <Box x1={hx - 0.01} x2={hx + 0.01} y1={S.y1 + 0.03} y2={S.y1 + 0.05} h1={1.05} h2={2.16}>{black}</Box>
      <Box x1={hx - 0.01} x2={hx + 0.01} y1={S.y1 + 0.03} y2={S.y1 + 0.42} h1={2.14} h2={2.16}>{black}</Box>
      <mesh position={[hx, 2.115, S.y1 + 0.40]}><cylinderGeometry args={[0.125, 0.125, 0.015, 32]} />{black}</mesh>
      <Box x1={hx - 0.14} x2={hx + 0.14} y1={S.y1 + 0.01} y2={S.y1 + 0.07} h1={1.03} h2={1.07} r={0.015}>{black}</Box>
    </group>
  )
}

function Toilet() {
  const { cx, box, boxH, boxW, w, l } = F.wc
  const white = <TrueColorMaterial color={WHITE} roughness={0.35} />
  const y0 = B.y1 + box
  const bowl = useMemo(() => {                              // straight at the wall, round in front
    const s = new THREE.Shape(), r = w / 2
    s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, l - r)
    s.absarc(0, l - r, r, 0, Math.PI, false); s.closePath()
    const slab = d => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 24 })
    return { body: slab(0.26), lid: slab(0.02) }
  }, [])
  return (
    <group>
      <Box x1={cx - boxW / 2} x2={cx + boxW / 2} y1={B.y1} y2={y0} h2={boxH}><TrueColorMaterial map={null} color="#a89b89" /></Box>
      <Box x1={cx - boxW / 2} x2={cx + boxW / 2} y1={B.y1} y2={y0 + 0.01} h1={boxH} h2={boxH + 0.02}><TrueColorMaterial color={OAK} /></Box>
      <Box x1={cx - 0.12} x2={cx + 0.12} y1={y0} y2={y0 + 0.012} h1={0.92} h2={1.08}><TrueColorMaterial color={BLACK} /></Box>
      <mesh geometry={bowl.body} position={[cx, 0.39, y0 + 0.012]} rotation={[Math.PI / 2, 0, 0]} scale={[0.94, 0.94, 1]} castShadow receiveShadow>{white}</mesh>
      <mesh geometry={bowl.lid} position={[cx, 0.43, y0 + 0.012]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>{white}</mesh>
    </group>
  )
}

function Vanity() {
  const V = F.vanity, y1 = B.y2 - V.d, cx = (V.x1 + V.x2) / 2, cy = y1 + V.d / 2
  const oak = <TrueColorMaterial color={OAK} />, black = <TrueColorMaterial color={BLACK} />
  return (
    <group>
      <Box x1={V.x1} x2={V.x2} y1={y1 + 0.018} y2={B.y2} h1={V.h - 0.50} h2={V.h - 0.02}><TrueColorMaterial color="#6d5232" /></Box>
      {[0, 1].map(i => (
        <Box key={i} x1={V.x1} x2={V.x2} y1={y1} y2={y1 + 0.018} h1={V.h - 0.50 + i * 0.245} h2={V.h - 0.50 + i * 0.245 + 0.225}>{oak}</Box>
      ))}
      <Box x1={V.x1 - 0.005} x2={V.x2 + 0.005} y1={y1 - 0.005} y2={B.y2} h1={V.h - 0.02} h2={V.h}>{oak}</Box>
      {/* basin on the counter */}
      <mesh position={[cx, V.h + 0.06, cy]} castShadow receiveShadow>
        <cylinderGeometry args={[0.20, 0.16, 0.12, 40, 1, true]} />
        <TrueColorMaterial color={WHITE} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[cx, V.h + 0.02, cy]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.168, 40]} /><TrueColorMaterial color={WHITE} roughness={0.35} />
      </mesh>
      {/* wall tap */}
      <Box x1={cx - 0.012} x2={cx + 0.012} y1={B.y2 - 0.20} y2={B.y2} h1={V.h + 0.24} h2={V.h + 0.262}>{black}</Box>
      <Box x1={cx + 0.09} x2={cx + 0.13} y1={B.y2 - 0.05} y2={B.y2} h1={V.h + 0.23} h2={V.h + 0.27}>{black}</Box>
      {/* round mirror */}
      <mesh position={[cx, F.mirror.h, B.y2 - 0.012]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[F.mirror.d / 2 + 0.012, F.mirror.d / 2 + 0.012, 0.024, 56]} />{black}
      </mesh>
    </group>
  )
}

// Everything in plan coords; render inside Cabin3D's centered group.
export default function Bathroom({ tile, opacity, onPick, night }) {
  const { vanity: V, mirror: M } = F
  return (
    <group>
      <Shell tile={tile} opacity={opacity} onPick={onPick} />
      <Door />
      <BathSkirting tile={tile} />
      <Mirror r={M.d / 2} night={night} tile={tile} position={[(V.x1 + V.x2) / 2, M.h, B.y2 - 0.0255]} rotation={[0, Math.PI, 0]} />
      <Merged>
        <Shower />
        <Toilet />
        <Vanity />
      </Merged>
    </group>
  )
}
