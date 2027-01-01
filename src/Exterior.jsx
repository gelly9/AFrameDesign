import { useMemo } from 'react'
import * as THREE from 'three'
import {
  W_BOTTOM, H_LEFT, WALL_THICK, WALL_HEIGHT, STUD_HEIGHT, STEP_Y, BATH, BEAMS, ENTRANCE,
  ROOF_PITCH_DEG, UP_FLOOR, UP_CEILING, UPSTAIRS as U, HOUSE as H, SITE, PLACE,
  CLADDING as C, ROOFING, TERRACE_DOOR, RIGHT_WINDOW, TOP_WINDOW, BATH_WINDOW as BW, W_TOP,
} from './cabinData.js'
import { TrueColorMaterial, WhitePaint, LAMPLESS, SPOTLESS } from './materials'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { claddingTexture, beaverTailTexture } from './floorTiles'
import { useTerrain } from './Terrain'
import Merged from './Merged'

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

const TILES = ROOFING.tile.color, TIMBER = '#6f4a30', BLACK = '#17191b', CONCRETE = '#8b8c89'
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
// overlapping rows of tiles (or plain sheet with standing seams) on top.
function RoofSlab({ hi, lo, t, y1, y2, sheet = false }) {
  const { wood, tiles } = useMemo(() => {
    const dx = lo[0] - hi[0], dh = lo[1] - hi[1], len = Math.hypot(dx, dh)
    const ux = dx / len, uh = dh / len
    let nx = -uh, nh = ux
    if (nh < 0) { nx = -nx; nh = -nh }                            // outward (up)
    const at = (d, n) => [hi[0] + ux * d + nx * n, hi[1] + uh * d + nh * n]
    const wood = [at(0, -0.06), at(len, -0.06), at(len, -t), at(0, -t)]
    const pull = (points, a, b) => new THREE.ExtrudeGeometry(shape(points), { depth: b - a, bevelEnabled: false }).translate(0, 0, a)
    if (sheet) {
      const { w, seam } = ROOFING.sheet, a = y1 - 0.02, b = y2 + 0.02
      const n = Math.round((b - a) / w), step = (b - a - 0.02) / n
      const band = (n1, n2) => [at(0, n1), at(len + 0.02, n1), at(len + 0.02, n2), at(0, n2)]
      return { wood, tiles: mergeGeometries([
        pull(band(-0.06, -0.02), a, b),
        ...Array.from({ length: n + 1 }, (_, i) => pull(band(-0.02, -0.02 + seam), a + i * step, a + i * step + 0.02)),
      ]) }
    }
    const c = ROOFING.tile.course, top = [at(0, -0.06)]
    for (let d = 0; d < len - 1e-6; d += c) {                     // the last row may be cut
      const e = Math.min(d + c, len)
      top.push(at(d, -0.03), at(e, -0.03 + 0.03 * (e - d) / c))
    }
    const tiles = pull([...top, at(len, -0.06)], y1 - 0.02, y2 + 0.02)
    const p = tiles.attributes.position, uv = tiles.attributes.uv
    for (let i = 0; i < p.count; i++)                             // meters along the house, rows down the slope
      uv.setXY(i, p.getZ(i), -((p.getX(i) - hi[0]) * ux + (p.getY(i) - hi[1]) * uh) / c)
    return { wood, tiles }
  }, [])
  return (
    <>
      <Prism points={wood} y1={y1} y2={y2}><TrueColorMaterial color={TIMBER} fill={0.2} side={THREE.DoubleSide} {...SPOTLESS} /></Prism>
      <mesh geometry={tiles} castShadow receiveShadow>
        {sheet
          ? <TrueColorMaterial color={ROOFING.sheet.color} fill={0.3} roughness={0.95} {...SPOTLESS} />
          : <TrueColorMaterial map={beaverTailTexture(ROOFING.tile)} fill={0.35} roughness={0.9} {...SPOTLESS} />}
      </mesh>
    </>
  )
}

// A rafter under one slope, 10cm deep, from the ridge to the floor line.
function rafter(side) {
  const h = TOP - IN, end = h / TAN - 0.12, deep = 0.10 / COS
  return [[MID, h], [MID + side * end, h - end * TAN], [MID + side * end, h - end * TAN - 0.06], [MID + side * (end - 0.08), h - end * TAN - 0.06], [MID, h - deep]]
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
      <RoofSlab hi={join} lo={[far, leanTop(far)]} t={L.t} y1={BATH.y2 - 0.15} y2={Y2} sheet />
      <Prism points={[[MID - 0.24, TOP + 0.05 - 0.24 * TAN], [MID, TOP + 0.05], [MID + 0.24, TOP + 0.05 - 0.24 * TAN]]} y1={Y1 - 0.02} y2={Y2 + 0.02}>
        <TrueColorMaterial color={TILES} fill={0.25} roughness={0.95} {...SPOTLESS} />
      </Prism>
      <mesh position={[MID, TOP + 0.03, (Y1 + Y2) / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.11, Y2 - Y1 + 0.06, 20]} /><TrueColorMaterial color={TILES} fill={0.25} {...SPOTLESS} />
      </mesh>
      {/* rafters showing under both overhangs: one at the wall, one by the beam ends */}
      {[BACK - 0.12, BACK - 0.55, FRONT + 0.04, FRONT + 0.47].flatMap(y => [-1, 1].map(side => (
        <Prism key={`${y}${side}`} points={rafter(side)} y1={y} y2={y + 0.08}><TrueColorMaterial color={TIMBER} fill={0.2} side={THREE.DoubleSide} {...SPOTLESS} /></Prism>
      )))}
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
  const black = <TrueColorMaterial color={BLACK} fill={0.2} roughness={0.6} side={THREE.DoubleSide} {...SPOTLESS} />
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
      {/* beam ends carrying the roof edge, front and back: ridge, upper floor, foot */}
      {[[FRONT, Y2 - 0.20], [Y1 + 0.20, BACK]].map(([y1, y2]) => [
        [MID, 0.15, 5.80, 6.02],
        ...BEAMS.map(b => [b.x, b.width, STUD_HEIGHT, STUD_HEIGHT + b.height]),
        [0.05, 0.16, -0.02, 0.16], [W_BOTTOM - 0.05, 0.16, -0.02, 0.16],
      ].map(([x, w, h1, h2]) => (
        <Box key={`${y1}${x}`} x1={x - w / 2} x2={x + w / 2} y1={y1} y2={y2} h1={h1} h2={h2}><TrueColorMaterial color={TIMBER} fill={0.2} {...SPOTLESS} /></Box>
      )))}
    </>
  )
}

// WPC panels over the outside walls, cut around the openings. The sloped edges end
// inside the roof slab.
function Cladding({ color }) {
  const panels = useMemo(() => {
    const T = C.thick, b = C.bottom, xr = W_BOTTOM + WALL_THICK
    const roof = d => (FOOT - d) * TAN - 0.25                      // at distance d from the center
    const dBand = (TOP - IN - UP_FLOOR) / TAN + 0.1, hBand = ENTRANCE.height   // black band: ends, underside
    const edge = [[dBand, hBand], [dBand, roof(dBand)], [FOOT - 0.2, roof(FOOT - 0.2)], [FOOT - 0.2, b]]
    const hTop = UP_FLOOR - 0.02, dTop = FOOT - (hTop + 0.25) / TAN   // at the back the panels reach the upstairs frame
    const back = [[dTop, hTop], ...edge.slice(2)]
    const left = edge.map(([d, h]) => [MID - d, h])
    const gl = ENTRANCE.fromLeft, gr = gl + ENTRANCE.width
    const make = (points, ...holes) => {
      const s = shape(points)
      for (const [x1, x2, h1, h2] of holes)
        s.holes.push(new THREE.Path([[x1, h1], [x2, h1], [x2, h2], [x1, h2]].map(p => new THREE.Vector2(...p))))
      return new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false })
    }
    const d1 = STEP_Y + TERRACE_DOOR.fromTop, d2 = d1 + TERRACE_DOOR.width
    const w2 = H_LEFT - RIGHT_WINDOW.fromBottom, t2 = W_TOP - TOP_WINDOW.fromRight
    const x0 = MID + dBand, top = leanUnder(xr) + 0.03
    const side = make([[BATH.y2 - T, b], [d1, b], [d1, TERRACE_DOOR.height], [d2, TERRACE_DOOR.height], [d2, b], [FRONT + T, b], [FRONT + T, top], [BATH.y2 - T, top]],
      [w2 - RIGHT_WINDOW.width, w2, RIGHT_WINDOW.sillHeight, RIGHT_WINDOW.sillHeight + RIGHT_WINDOW.height])
    side.rotateY(-Math.PI / 2)                                    // profile runs along the plan's y
    side.translate(xr + T, 0, 0)
    return [
      [make([[gl, b], [gl, hBand], ...left]), FRONT],
      [make([[gr, b], [xr, b], [xr, top], [U.x2, leanUnder(U.x2) + 0.03], [U.x2, roof(U.x2 - MID) + 0.15],
        [x0, roof(dBand) + 0.15], [x0, hBand], [gr, hBand]]), FRONT],
      [make([...back.map(([d, h]) => [MID - d, h]), ...back.map(([d, h]) => [MID + d, h]).reverse()],
        [t2 - TOP_WINDOW.width, t2, TOP_WINDOW.sillHeight, TOP_WINDOW.sillHeight + TOP_WINDOW.height],
        [BW.cx - BW.width / 2, BW.cx + BW.width / 2, BW.sillHeight, BW.sillHeight + BW.height]), BACK - T],
      // the kitchen's end wall, above the bathroom roof
      [make([[xr, roof(xr - MID) + 0.15], [xr, top], [U.x2, leanUnder(U.x2) + 0.03], [U.x2, roof(U.x2 - MID) + 0.15]]), BATH.y2 - T],
      [side, 0],
    ]
  }, [])
  return panels.map(([geo, y], i) => (
    <mesh key={i} geometry={geo} position={[0, 0, y]} castShadow receiveShadow>
      <TrueColorMaterial attach="material-0" map={claddingTexture(color, C)} fill={0.25} roughness={0.9} {...SPOTLESS} />
      <TrueColorMaterial attach="material-1" color={color} fill={0.2} roughness={0.9} {...SPOTLESS} />{/* cut edges */}
    </mesh>
  ))
}

// Concrete slab lying on flat ground, and the terrace.
function Site() {
  const { slabTop: T, slabT, terraceX2: X2 } = SITE
  const y1 = BACK - 0.05, y2 = FRONT + 0.15
  const post = { x1: X2 - 0.30, x2: X2 - 0.15 }
  return (
    <>
      {/* the slab: under the house, and the terrace beside the kitchen only */}
      <Box x1={BACK - 0.02} x2={W_BOTTOM + WALL_THICK} y1={y1} y2={y2} h1={T - slabT} h2={T}><TrueColorMaterial color={CONCRETE} fill={0.25} {...SPOTLESS} /></Box>
      <Box x1={W_BOTTOM + WALL_THICK} x2={X2} y1={BATH.y2 - 0.02} y2={y2} h1={T - slabT} h2={T}><TrueColorMaterial color={CONCRETE} fill={0.25} {...SPOTLESS} /></Box>
      {/* terrace: edge beam on two posts */}
      <Box {...post} y1={STEP_Y} y2={Y2 - 0.12} h1={leanUnder(X2) - 0.20} h2={leanUnder(X2) + 0.02}><TrueColorMaterial color={TIMBER} fill={0.2} {...SPOTLESS} /></Box>
      {[STEP_Y + 0.15, FRONT - 0.15].map(y => (
        <Box key={y} {...post} y1={y - 0.075} y2={y + 0.075} h1={T} h2={leanUnder(X2) - 0.20}><TrueColorMaterial color={TIMBER} fill={0.2} {...SPOTLESS} /></Box>
      ))}
    </>
  )
}

// The house from outside, in plan coords; render inside Cabin3D's centered group.
export default function Exterior({ cladding }) {
  // the shell stops clicks, so nothing indoors reacts through a wall or the roof
  return <group onClick={e => e.stopPropagation()}><Roofs /><Facades /><Cladding color={cladding} /><Site /></group>
}

// A flat wall `t` thick from an outline in the x–height (or, with `side`, y–height) plane,
// standing at plan y (or x) = `at`, with rectangular holes [from, to, low, high].
function Lining({ points, holes = [], at, t = 0.03, side = false, children }) {
  const geo = useMemo(() => {
    const s = shape(points)
    for (const [a, b, h1, h2] of holes) s.holes.push(new THREE.Path([[a, h1], [b, h1], [b, h2], [a, h2]].map(p => new THREE.Vector2(...p))))
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false })
    return side ? g.rotateY(-Math.PI / 2).translate(at + t, 0, 0) : g.translate(0, 0, at)
  }, [])
  return <mesh geometry={geo}>{children}</mesh>
}

// The inside of the twin house: bare floors, walls and ceilings, nothing in it.
function EmptyRooms({ doors, windows }) {
  const white = <TrueColorMaterial color="#c9c7c2" fill={0.3} roughness={1} side={THREE.DoubleSide} {...LAMPLESS} />
  const screed = <TrueColorMaterial color="#8f8b84" fill={0.25} roughness={1} {...LAMPLESS} />
  const top = UP_FLOOR + UP_CEILING, d = h => U.width / 2 - (h - UP_FLOOR) / TAN   // center line → slope lining at height h
  const slope = (s, h1) => [[MID + s * d(h1), h1], [MID + s * d(top), top], [MID + s * (d(top) + 0.05), top], [MID + s * (d(h1) + 0.05), h1]]
  const gl = ENTRANCE.fromLeft, gr = gl + ENTRANCE.width, wh = WALL_HEIGHT
  return (
    <>
      <Box x1={-0.15} x2={W_BOTTOM} y1={0} y2={FRONT} h1={-0.1} h2={0}>{screed}</Box>
      <Box x1={U.x1} x2={U.x2} y1={BACK + 0.1} y2={FRONT - 0.1} h1={UP_FLOOR - 0.03} h2={UP_FLOOR}>{screed}</Box>
      <Box x1={U.x1 - 0.1} x2={U.x2 + 0.1} y1={BACK + 0.1} y2={FRONT - 0.1} h1={wh} h2={UP_FLOOR - 0.03}>{white}</Box>
      <Box x1={U.x2} x2={W_BOTTOM} y1={BATH.y2} y2={FRONT - 0.1} h1={wh} h2={wh + 0.05}>{white}</Box>
      <Prism points={slope(-1, 0)} y1={BACK + 0.1} y2={FRONT - 0.1}>{white}</Prism>
      <Prism points={slope(1, 0)} y1={BACK + 0.1} y2={BATH.y2}>{white}</Prism>
      <Prism points={slope(1, UP_FLOOR - 0.1)} y1={BATH.y2} y2={FRONT - 0.1}>{white}</Prism>
      <Box x1={MID - d(top)} x2={MID + d(top)} y1={BACK + 0.1} y2={FRONT - 0.1} h1={top} h2={top + 0.03}>{white}</Box>
      {/* back, front beside the glazing, and the kitchen's side */}
      <Lining at={-0.03} points={[[MID - d(0), 0], [MID + d(0), 0], [MID + d(wh), wh], [MID - d(wh), wh]]} holes={windows}>{white}</Lining>
      <Lining at={H_LEFT} points={[[MID - d(0), 0], [gl, 0], [gl, wh], [MID - d(wh), wh]]}>{white}</Lining>
      <Lining at={H_LEFT} points={[[gr, 0], [W_BOTTOM, 0], [W_BOTTOM, wh], [gr, wh]]}>{white}</Lining>
      <Lining side at={W_BOTTOM} points={[[STEP_Y, 0], [H_LEFT, 0], [H_LEFT, wh], [STEP_Y, wh]]} holes={doors}>{white}</Lining>
      {/* bathroom walls */}
      <Box x1={W_TOP} x2={W_BOTTOM + WALL_THICK} y1={BATH.y2} y2={STEP_Y} h1={0} h2={wh}>{white}</Box>
      <Box x1={W_TOP} x2={BATH.x1} y1={0} y2={BATH.y2} h1={0} h2={wh}>{white}</Box>
    </>
  )
}

// The same house again, up the slope behind this one: the shell with clear glass and empty
// rooms, and a deeper base for the hillside.
export function Twin({ cladding }) {
  const terrain = useTerrain()
  if (!terrain) return null
  const { cx, cy, turnDeg } = PLACE.twin
  const y0 = terrain.at(cx - MID, cy - H_LEFT / 2) - SITE.ground
  const pane = <meshStandardMaterial color="#a9bcc6" transparent opacity={0.16} roughness={0.08} metalness={0.2} depthWrite={false} />
  const frame = <TrueColorMaterial color={BLACK} fill={0.2} roughness={0.6} side={THREE.DoubleSide} {...LAMPLESS} />
  const xr = W_BOTTOM + WALL_THICK, ceil = UP_FLOOR + UP_CEILING, half = h => U.width / 2 - h / TAN
  const gable = [[U.x1, UP_FLOOR], [U.x2, UP_FLOOR], [MID + U.ceilingW / 2, ceil], [MID - U.ceilingW / 2, ceil]]
  const gl = ENTRANCE.fromLeft, d1 = STEP_Y + TERRACE_DOOR.fromTop, w2 = H_LEFT - RIGHT_WINDOW.fromBottom, t2 = W_TOP - TOP_WINDOW.fromRight
  const hole = (a, b, w, low = w.sillHeight) => [a, b, low, low + w.height]
  const windows = [hole(t2 - TOP_WINDOW.width, t2, TOP_WINDOW), hole(BW.cx - BW.width / 2, BW.cx + BW.width / 2, BW)]
  const doors = [hole(d1, d1 + TERRACE_DOOR.width, TERRACE_DOOR, 0.01), hole(w2 - RIGHT_WINDOW.width, w2, RIGHT_WINDOW)]
  // frame bars around a hole [a, b, low, high], as deep as the wall
  const ring = ([a, b, lo, hi], f = 0.06) => [[a, a + f, lo, hi], [b - f, b, lo, hi], [a, b, lo, lo + f], [a, b, hi - f, hi]]
  return (
    <group position={[cx, y0, cy]} rotation={[0, -turnDeg * Math.PI / 180, 0]}>
      <group position={[-MID, 0, -H_LEFT / 2]}>
        <Merged rev={cladding}>
          <Roofs /><Facades /><Cladding color={cladding} /><Site />
          {[FRONT - 0.09, BACK + 0.05].map(y => (
            <group key={y}>
              <Prism points={gable} y1={y} y2={y + 0.04}>{pane}</Prism>
              {U.glazing.bars.map(h => (
                <Box key={h} x1={MID - half(h)} x2={MID + half(h)} y1={y - 0.03} y2={y + 0.07} h1={UP_FLOOR + h - 0.07} h2={UP_FLOOR + h + 0.07}>{frame}</Box>
              ))}
              <Box x1={MID - 0.12} x2={MID + 0.12} y1={y - 0.03} y2={y + 0.07} h1={UP_FLOOR} h2={ceil}>{frame}</Box>
            </group>
          ))}
          <Box x1={gl} x2={gl + ENTRANCE.width} y1={FRONT - 0.10} y2={FRONT - 0.06} h1={0} h2={ENTRANCE.height}>{pane}</Box>
          {[0, 1, 3, 4].map(i => gl + i * ENTRANCE.width / 4).map(x => (
            <Box key={x} x1={x - 0.04} x2={x + 0.04} y1={FRONT - 0.10} y2={FRONT} h1={0} h2={ENTRANCE.height}>{frame}</Box>
          ))}
          {windows.map(w => (
            <group key={w[0]}>
              {ring(w).map(([a, b, lo, hi], i) => <Box key={i} x1={a} x2={b} y1={BACK} y2={0} h1={lo} h2={hi}>{frame}</Box>)}
              <Box x1={w[0]} x2={w[1]} y1={BACK + 0.05} y2={BACK + 0.07} h1={w[2]} h2={w[3]}>{pane}</Box>
            </group>
          ))}
          {doors.map(w => (
            <group key={w[0]}>
              {ring(w).map(([a, b, lo, hi], i) => <Box key={i} x1={W_BOTTOM} x2={xr} y1={a} y2={b} h1={lo} h2={hi}>{frame}</Box>)}
              <Box x1={xr - 0.07} x2={xr - 0.05} y1={w[0]} y2={w[1]} h1={w[2]} h2={w[3]}>{pane}</Box>
            </group>
          ))}
          <EmptyRooms doors={doors} windows={windows} />
          <Box x1={BACK} x2={xr} y1={BACK} y2={FRONT} h1={-1.6} h2={-0.12}><TrueColorMaterial color={CONCRETE} fill={0.25} {...LAMPLESS} /></Box>
        </Merged>
      </group>
    </group>
  )
}
