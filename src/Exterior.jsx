import { useMemo } from 'react'
import * as THREE from 'three'
import {
  W_BOTTOM, H_LEFT, WALL_THICK, WALL_HEIGHT, STUD_HEIGHT, STEP_Y, BATH, BEAMS, ENTRANCE,
  ROOF_PITCH_DEG, UP_FLOOR, UP_CEILING, UPSTAIRS as U, HOUSE as H, SITE,
} from './cabinData.js'
import { TrueColorMaterial, WhitePaint } from './materials'

const TAN = Math.tan(ROOF_PITCH_DEG * Math.PI / 180), COS = Math.cos(ROOF_PITCH_DEG * Math.PI / 180)
const MID = W_BOTTOM / 2, FOOT = MID + H.eave                     // center line → eave
const TOP = FOOT * TAN                                            // outer ridge height
const IN = H.roofT / COS                                          // roof thickness, measured vertically
const FRONT = H_LEFT + WALL_THICK, BACK = -WALL_THICK
const Y1 = BACK - H.overBack, Y2 = FRONT + H.overFront
const L = H.leanTo, LTAN = Math.tan(L.pitchDeg * Math.PI / 180)
const leanUnder = x => L.under - (x - (W_BOTTOM + WALL_THICK)) * LTAN   // underside of the terrace roof
const leanTop = x => leanUnder(x) + L.t
// distance from the center line where the terrace roof meets the main slope
const JOIN = (TOP - leanTop(MID)) / (TAN - LTAN)

const TILES = '#34383c', TIMBER = '#6f4a30', BLACK = '#17191b', CONCRETE = '#8b8c89', BLOCK = '#777a79'
const shape = p => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)))

// A profile in the x–height plane, pulled from y1 to y2 along the house.
function Prism({ points, y1, y2, children }) {
  const geo = useMemo(() => new THREE.ExtrudeGeometry(shape(points), { depth: y2 - y1, bevelEnabled: false }), [])
  return <mesh geometry={geo} position={[0, 0, y1]} castShadow receiveShadow>{children}</mesh>
}
function Box({ x1, x2, y1, y2, h1, h2, children }) {
  return (
    <mesh position={[(x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2]} castShadow receiveShadow>
      <boxGeometry args={[x2 - x1, h2 - h1, y2 - y1]} />{children}
    </mesh>
  )
}

// Roof slab from the upper to the lower point of its OUTER line: timber below,
// overlapping courses of dark tiles on top.
function RoofSlab({ hi, lo, t, y1, y2 }) {
  const { wood, tiles } = useMemo(() => {
    const dx = lo[0] - hi[0], dh = lo[1] - hi[1], len = Math.hypot(dx, dh)
    const ux = dx / len, uh = dh / len
    let nx = -uh, nh = ux
    if (nh < 0) { nx = -nx; nh = -nh }                            // outward (up)
    const at = (d, n) => [hi[0] + ux * d + nx * n, hi[1] + uh * d + nh * n]
    const rows = Math.round(len / H.course), c = len / rows, up = [at(0, -0.06)]
    for (let i = 0; i < rows; i++) up.push(at(i * c, -0.03), at((i + 1) * c, 0))
    return { wood: [at(0, -0.06), at(len, -0.06), at(len, -t), at(0, -t)], tiles: [...up, at(len, -0.06)] }
  }, [])
  return (
    <>
      <Prism points={wood} y1={y1} y2={y2}><TrueColorMaterial color={TIMBER} fill={0.2} side={THREE.DoubleSide} /></Prism>
      <Prism points={tiles} y1={y1 - 0.02} y2={y2 + 0.02}><TrueColorMaterial color={TILES} fill={0.25} roughness={0.95} /></Prism>
    </>
  )
}

function Roofs() {
  const ridge = [MID, TOP], left = [MID - FOOT, 0], right = [MID + FOOT, 0]
  const join = [MID + JOIN, TOP - JOIN * TAN]
  const tuck = [MID + JOIN + 0.30, TOP - (JOIN + 0.30) * TAN]     // main slope runs on under the terrace roof
  const split = BATH.y2 + 0.12                                    // over the step wall
  const far = SITE.terraceX2 + L.over
  return (
    <>
      <RoofSlab hi={ridge} lo={left} t={H.roofT} y1={Y1} y2={Y2} />
      {/* right slope: to the ground over the bathroom and in front of the facade,
          cut short in between, where the terrace roof takes over */}
      <RoofSlab hi={ridge} lo={right} t={H.roofT} y1={Y1} y2={split} />
      <RoofSlab hi={ridge} lo={tuck} t={H.roofT} y1={split} y2={FRONT} />
      <RoofSlab hi={ridge} lo={right} t={H.roofT} y1={FRONT} y2={Y2} />
      <RoofSlab hi={join} lo={[far, leanTop(far)]} t={L.t} y1={split} y2={Y2} />
      <Prism points={[[MID - 0.24, TOP + 0.05 - 0.24 * TAN], [MID, TOP + 0.05], [MID + 0.24, TOP + 0.05 - 0.24 * TAN]]} y1={Y1 - 0.02} y2={Y2 + 0.02}>
        <TrueColorMaterial color={TILES} fill={0.25} roughness={0.95} />
      </Prism>
      <mesh position={[MID, TOP + 0.03, (Y1 + Y2) / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.11, Y2 - Y1 + 0.06, 20]} /><TrueColorMaterial color={TILES} fill={0.25} />
      </mesh>
    </>
  )
}

// What closes the front and back between the rooms and the roof.
function Facades() {
  const under = d => TOP - IN - d * TAN                           // roof underside at distance d from the center
  const dOut = (TOP - IN - UP_FLOOR) / TAN
  const ceil = UP_FLOOR + UP_CEILING
  const trim = [                                                  // around the upstairs glazing
    [MID - dOut, UP_FLOOR], [MID, under(0)], [MID + dOut, UP_FLOOR], [U.x2, UP_FLOOR],
    [MID + U.ceilingW / 2, ceil], [MID - U.ceilingW / 2, ceil], [U.x1, UP_FLOOR],
  ]
  const bandX = [MID - dOut - 0.1, MID + dOut + 0.1], bandH = ENTRANCE.height
  const xr = W_BOTTOM + WALL_THICK
  const upper = [[U.x2, WALL_HEIGHT], [xr, WALL_HEIGHT], [xr, leanUnder(xr) + 0.03], [U.x2, leanUnder(U.x2) + 0.03]]
  const black = <TrueColorMaterial color={BLACK} fill={0.2} roughness={0.6} side={THREE.DoubleSide} />
  const white = <WhitePaint side={THREE.DoubleSide} />
  const P = ENTRANCE.post / 2, cx = ENTRANCE.fromLeft + ENTRANCE.width / 2
  return (
    <>
      <Prism points={trim} y1={FRONT - 0.10} y2={FRONT}>{black}</Prism>
      <Prism points={trim} y1={BACK} y2={BACK + 0.10}>{black}</Prism>
      <Box x1={bandX[0]} x2={bandX[1]} y1={FRONT - 0.04} y2={FRONT + 0.02} h1={bandH} h2={UP_FLOOR + 0.05}>{black}</Box>
      <Box x1={bandX[0]} x2={bandX[1]} y1={BACK - 0.02} y2={BACK + 0.04} h1={WALL_HEIGHT - 0.1} h2={UP_FLOOR + 0.05}>{black}</Box>
      {/* the post in the middle runs the whole height, over both glazings */}
      <Box x1={cx - P} x2={cx + P} y1={FRONT - 0.03} y2={FRONT + 0.04} h1={0} h2={under(0) - 0.15}>{black}</Box>
      {/* kitchen side: straight wall up to the terrace roof */}
      <Prism points={upper} y1={H_LEFT} y2={FRONT}>{white}</Prism>
      <Prism points={upper} y1={BATH.y2} y2={STEP_Y}>{white}</Prism>
      <Box x1={W_BOTTOM} x2={xr} y1={BATH.y2} y2={FRONT} h1={WALL_HEIGHT} h2={leanUnder(xr) + 0.03}>{white}</Box>
      {/* beam ends carrying the roof edge */}
      {BEAMS.map(b => (
        <Box key={b.id} x1={b.x - b.width / 2} x2={b.x + b.width / 2} y1={FRONT} y2={Y2 - 0.12} h1={STUD_HEIGHT} h2={STUD_HEIGHT + b.height}>
          <TrueColorMaterial color="#c08a4e" fill={0.2} />
        </Box>
      ))}
      {[0.05, W_BOTTOM - 0.05].map(x => (
        <Box key={x} x1={x - 0.08} x2={x + 0.08} y1={FRONT} y2={Y2 - 0.12} h1={-0.02} h2={0.16}><TrueColorMaterial color={TIMBER} fill={0.2} /></Box>
      ))}
    </>
  )
}

// Concrete slab on block pillars, the terrace, and the sloping ground.
function Site() {
  const { slabTop: T, slabT, terraceX2: X2, groundFront: GF, groundBack: GB, pillar: W } = SITE
  const y1 = BACK - 0.05, y2 = FRONT + 0.15, under = T - slabT
  const ground = useMemo(() => {
    const R = 45
    const g = new THREE.ExtrudeGeometry(shape([[-R, GB], [y1 - 0.5, GB], [y2 - 0.6, GF], [R, GF], [R, GF - 1], [-R, GF - 1]]),
      { depth: 2 * R, bevelEnabled: false })
    g.rotateY(-Math.PI / 2)                                       // profile runs along the plan's y
    g.translate(R + MID, 0, 0)
    return g
  }, [])
  const gy = y => y <= y1 - 0.5 ? GB : Math.max(GF, GB + (GF - GB) * (y - y1 + 0.5) / (y2 - 0.1 - y1))
  const block = <TrueColorMaterial color={BLOCK} fill={0.2} />
  const xs = [W / 2 - WALL_THICK, MID, W_BOTTOM, X2 - W / 2]
  const post = { x1: X2 - 0.30, x2: X2 - 0.15 }
  return (
    <>
      <mesh geometry={ground} receiveShadow><TrueColorMaterial color="#6f7f4d" fill={0.25} roughness={1} /></mesh>
      <Box x1={BACK - 0.02} x2={X2} y1={y1} y2={y2} h1={under} h2={T}><TrueColorMaterial color={CONCRETE} fill={0.25} /></Box>
      {xs.map(x => (
        <Box key={x} x1={x - W / 2} x2={x + W / 2} y1={y2 - 0.05 - W} y2={y2 - 0.05} h1={GF - 0.3} h2={under}>{block}</Box>
      ))}
      <Box x1={BACK} x2={X2} y1={H_LEFT / 2 - 0.1} y2={H_LEFT / 2 + 0.1} h1={gy(H_LEFT / 2) - 0.3} h2={under}>{block}</Box>
      {/* terrace: edge beam on two posts */}
      <Box {...post} y1={STEP_Y} y2={Y2 - 0.12} h1={leanUnder(X2) - 0.20} h2={leanUnder(X2) + 0.02}><TrueColorMaterial color={TIMBER} fill={0.2} /></Box>
      {[STEP_Y + 0.15, FRONT - 0.15].map(y => (
        <Box key={y} {...post} y1={y - 0.075} y2={y + 0.075} h1={T} h2={leanUnder(X2) - 0.20}><TrueColorMaterial color={TIMBER} fill={0.2} /></Box>
      ))}
    </>
  )
}

// The house from outside, in plan coords; render inside Cabin3D's centered group.
export default function Exterior() {
  return <group><Roofs /><Facades /><Site /></group>
}
